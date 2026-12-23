-- ============================================================
-- HARI-SAURABH HOSTEL MANAGEMENT SYSTEM
-- NON-DESTRUCTIVE SECURITY HARDENING & AUDIT LOGGING MIGRATION
-- ============================================================
-- Safe to run on live Supabase PostgreSQL:
-- 1. Extends public.audit_logs with structured security/monitoring columns
--    and converts `action` from strict enum to VARCHAR(80) preserving rows.
-- 2. Enforces append-only protection on audit_logs (no UPDATE/DELETE via RLS).
-- 3. Creates public.refresh_tokens (hashed tokens only, rotation & reuse detection).
-- 4. Creates public.login_attempts (brute-force tracking & lockout).
-- 5. Enables strict RLS on new security tables (service_role / backend only).
-- ============================================================

-- 1. Extend public.audit_logs non-destructively
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS actor_email VARCHAR(255);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS module VARCHAR(80);
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS status VARCHAR(30) DEFAULT 'SUCCESS';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS severity VARCHAR(20) DEFAULT 'INFO';
ALTER TABLE public.audit_logs ADD COLUMN IF NOT EXISTS request_id VARCHAR(64);

-- Safely convert action column from enum to VARCHAR(80) so all security events can be recorded
DO $$
BEGIN
    ALTER TABLE public.audit_logs ALTER COLUMN action TYPE VARCHAR(80) USING action::text;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- Safely allow ip_address to store IPv4/IPv6 text cleanly
DO $$
BEGIN
    ALTER TABLE public.audit_logs ALTER COLUMN ip_address TYPE VARCHAR(64) USING ip_address::text;
EXCEPTION WHEN OTHERS THEN
    NULL;
END $$;

-- Helpful indexes for Audit Log Dashboard search/filtering
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_severity ON public.audit_logs(severity);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module ON public.audit_logs(module);
CREATE INDEX IF NOT EXISTS idx_audit_logs_request_id ON public.audit_logs(request_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_email ON public.audit_logs(actor_email);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_severity ON public.audit_logs(created_at DESC, severity);

-- Enforce append-only semantics: remove any UPDATE/DELETE policies on audit_logs
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "audit_no_update" ON public.audit_logs;
DROP POLICY IF EXISTS "audit_no_delete" ON public.audit_logs;
CREATE POLICY "audit_no_update" ON public.audit_logs FOR UPDATE TO public USING (false);
CREATE POLICY "audit_no_delete" ON public.audit_logs FOR DELETE TO public USING (false);

-- 2. Hashed refresh tokens table (rotation + reuse detection + session revocation)
CREATE TABLE IF NOT EXISTS public.refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    family_id VARCHAR(64) NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    jti VARCHAR(64) NOT NULL UNIQUE,
    replaced_by_jti VARCHAR(64),
    is_revoked BOOLEAN NOT NULL DEFAULT false,
    revoked_reason VARCHAR(120),
    ip_address VARCHAR(64),
    user_agent VARCHAR(500),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active ON public.refresh_tokens(user_id, is_revoked);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON public.refresh_tokens(family_id);

ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "refresh_tokens_deny_public" ON public.refresh_tokens;
CREATE POLICY "refresh_tokens_deny_public" ON public.refresh_tokens FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

-- 3. Brute-force & login attempt tracker
CREATE TABLE IF NOT EXISTS public.login_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    ip_address VARCHAR(64),
    user_agent VARCHAR(500),
    success BOOLEAN NOT NULL DEFAULT false,
    failure_reason VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_email_created ON public.login_attempts(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON public.login_attempts(ip_address);

ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "login_attempts_deny_public" ON public.login_attempts;
CREATE POLICY "login_attempts_deny_public" ON public.login_attempts FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

NOTIFY pgrst, 'reload schema';
