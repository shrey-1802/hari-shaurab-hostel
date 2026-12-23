# Security Architecture & Hardening Guide

> **Note on stack:** This repository uses **React 18 + Vite** (`frontend/`) and **FastAPI + SQLAlchemy + Supabase PostgreSQL** (`backend/`).

## 1. Authentication & Session Security

- **No offline auth bypass:** Removed the insecure `inputPassword.length >= 6` fallback and open client-side role selection (`MAIN_LEADER`) from `authService.js` and `LandingPage.jsx`.
- **Real credential verification:** Leaders authenticate via FastAPI (`POST /api/v1/auth/login`) backed by Supabase Auth (`auth.users`) + authoritative role/room scoping from `public.profiles` (or local `public.users` bcrypt hashes when present).
- **Brute-force protection:** Failed login attempts are tracked in `public.login_attempts`. Accounts are temporarily locked for `ACCOUNT_LOCKOUT_MINUTES` (default `15`) after `MAX_FAILED_LOGIN_ATTEMPTS` (default `5`).
- **Generic auth responses:** Both login and password-reset endpoints return generic messages to prevent account enumeration.
- **No reset token leakage:** `POST /api/v1/auth/forgot-password` triggers Supabase Auth recovery email and never returns tokens in HTTP responses.
- **Password strength policy:** Enforced in `app/core/security.py` and `ResetPasswordRequest` / `ChangePasswordRequest` schemas (minimum 8 chars, upper, lower, digit, special character).

## 2. JWT & Refresh-Token Rotation

- **Access tokens (`create_access_token`):** Signed HS256 JWTs with `sub`, `role`, `floor`, `room_start`, `room_end`, `type: "access"`, `jti`, `iss`, `aud`, `iat`, and short `exp` (`ACCESS_TOKEN_EXPIRE_MINUTES = 30`).
- **Refresh tokens (`public.refresh_tokens`):**
  - Stored strictly as **SHA-256 hex digests** (`token_hash`) — never raw tokens.
  - Delivered in an `HttpOnly`, `SameSite=Lax`, path-restricted (`/api/v1/auth`) cookie (`Secure=true` in production via `COOKIE_SECURE=true`).
  - **Rotation & reuse detection:** Each refresh revokes the old token and issues a new one in the same `family_id`. Replaying a revoked token triggers `TOKEN_REUSE_DETECTED` (`CRITICAL`) and revokes the entire token family.
  - **Logout all devices:** `POST /api/v1/auth/logout-all` revokes every active refresh token for the user.

## 3. Centralized Audit Logging (`public.audit_logs`)

- **Backend-only & append-only:** Enabled RLS policies `audit_no_update` and `audit_no_delete` denying UPDATE/DELETE via public/authenticated roles.
- **Fields:** `id`, `actor_id`, `actor_email`, `action`, `module`, `entity_type`, `entity_id`, `old_data`, `new_data`, `description`, `status`, `severity`, `request_id`, `ip_address`, `user_agent`, `created_at` (UTC).
- **Sanitization:** `redact_sensitive_fields()` redacts passwords, tokens, API keys, OTPs, and auth headers; `sanitize_for_log()` strips CRLF and ASCII control characters to prevent log injection.
- **Separate file logs:** Application events write to `logs/app.log` (30-day retention); structured security events write to `logs/security.log` (90-day retention).
- **Admin Security Dashboard:** Available at `/security` (protected by `RoleRoute` on frontend and `require_main_leader` on backend endpoints `/api/v1/security/*`).

## 4. HTTP Security Headers & API Hardening

- **Backend (`app/middleware/security.py`):**
  - `RequestIDMiddleware` (`X-Request-ID` correlation across logs and responses)
  - `SecurityHeadersMiddleware` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, API `Content-Security-Policy`, `Strict-Transport-Security` in production, `Cache-Control: no-store` on `/api/`)
  - `RequestSizeLimitMiddleware` (`10 MB` cap, returns `413`)
- **Frontend (`vercel.json`, `frontend/vercel.json`):** Enforces `CSP`, `HSTS`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **CORS:** Restricted to explicit origins (`ALLOWED_ORIGINS`), methods, and headers (no `*` wildcards).
- **Production docs:** `/docs`, `/redoc`, and `/openapi.json` are disabled when `ENVIRONMENT=production`.
- **Global error handler:** Returns sanitized error messages + `request_id` without stack traces or DB internals.

## 5. File Upload Security (`app/services/storage_service.py`)

- Extension allowlist (`.jpg`, `.jpeg`, `.png`, `.webp`)
- Declared MIME check **plus** magic-byte file signature inspection (blocks spoofed SVGs, HTML, executables)
- Max file size enforcement (`MAX_UPLOAD_SIZE_MB`)
- Randomized server-side UUID filenames and safe folder prefix sanitization (prevents path traversal)

## 6. Database Migrations & Staged RLS Lockdown

1. **Already applied (non-destructive):** `backend/sql/migration_security_hardening_and_audit.sql`
   - Extended `public.audit_logs` + append-only RLS + indexes
   - Created `public.refresh_tokens` (RLS locked to backend/service role)
   - Created `public.login_attempts` (RLS locked to backend/service role)
2. **Staged (manual cutover required):** `backend/sql/migration_lockdown_rls_policies.sql`
   - **Important:** Run this script only *after* the deployed frontend exclusively uses authenticated backend/Supabase JWTs so public `Allow public ...` policies can be safely dropped without breaking live access.

## 7. Required Manual Actions & Deployment Checklist

- [ ] **Rotate `JWT_SECRET_KEY`** in production (`backend/.env` / Render env vars) to a 32+ byte random secret (`openssl rand -hex 32`).
- [ ] **Rotate exposed Supabase keys** if any `.env` files or hardcoded anon keys were previously committed in git history; remove fallback secrets from frontend source once env vars are confirmed.
- [ ] **Set `ENVIRONMENT=production`**, `DEBUG=false`, and **`COOKIE_SECURE=true`** in Render production environment variables.
- [ ] **Restrict `ALLOWED_ORIGINS`** to exact production domains (e.g., `https://hari-shaurab-hostel.vercel.app`).
- [ ] **Upgrade vulnerable npm packages** during a planned maintenance window (note: `vite` and `react-router-dom` fixes flagged by `npm audit` are semver-major upgrades — test thoroughly before deploying).
- [ ] **Run `backend/sql/migration_lockdown_rls_policies.sql`** after confirming backend JWT cutover in production.
- [ ] **Enable Supabase PITR / automated daily backups** and restrict PostgreSQL network access where supported.

## 8. Incident Response Runbook

1. **Identify:** Filter `/security` Audit Logs by `HIGH` / `CRITICAL` severity, `TOKEN_REUSE_DETECTED`, `ACCOUNT_LOCKED`, or `request_id`.
2. **Contain:** Have affected leaders trigger **Logout All Devices** (`POST /api/v1/auth/logout-all`) and deactivate compromised accounts (`is_active = false` in `public.profiles`).
3. **Rotate:** Rotate `JWT_SECRET_KEY` (invalidates all access tokens immediately) and Supabase service role / DB passwords if credential leakage is suspected.
4. **Recover & Review:** Export CSV report via `/security` (`AUDIT_EXPORT`), inspect `logs/security.log`, verify data integrity in `public.students`, and document root cause and remediation.
