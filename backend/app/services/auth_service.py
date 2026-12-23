"""
Hardened Authentication Service:
- Verifies passwords against bcrypt hashes (no weak fallbacks)
- Supports Supabase Auth (`auth.users`) verification when `public.users` is absent
- Brute-force protection & temporary account lockout
- Short-lived JWT access tokens (with iss, aud, jti)
- Hashed refresh-token rotation + token-family reuse detection
- Logout & logout-from-all-devices session revocation
- Never leaks reset tokens in API responses
- Writes full audit trail for every auth event
"""
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

import httpx
from sqlalchemy import select, func, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.enums import AuditAction, AuditSeverity, UserRole
from app.core.exceptions import AuthenticationError, BadRequestError
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.login_attempt import LoginAttempt
from app.models.refresh_token import RefreshToken
from app.repositories.user_repository import UserRepository
from app.services.audit_service import AuditService


class AuthService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.user_repo = UserRepository(db)
        self.audit_service = AuditService(db)

    async def _is_account_locked(self, email: str) -> bool:
        """Check if recent failed attempts exceed lockout threshold within the lockout window."""
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=settings.ACCOUNT_LOCKOUT_MINUTES)
        res = await self.db.execute(
            select(func.count())
            .select_from(LoginAttempt)
            .where(
                LoginAttempt.email == email.lower().strip(),
                LoginAttempt.success == False,
                LoginAttempt.created_at >= cutoff,
            )
        )
        return (res.scalar() or 0) >= settings.MAX_FAILED_LOGIN_ATTEMPTS

    async def _record_login_attempt(
        self,
        email: str,
        success: bool,
        ip_address: Optional[str],
        user_agent: Optional[str],
        failure_reason: Optional[str] = None,
    ) -> None:
        self.db.add(
            LoginAttempt(
                email=email.lower().strip(),
                ip_address=ip_address,
                user_agent=(user_agent or "")[:500] or None,
                success=success,
                failure_reason=failure_reason,
            )
        )
        await self.db.flush()

    async def _authenticate_via_supabase(self, email: str, password: str) -> Optional[dict]:
        """
        Authenticate directly against Supabase Auth (`auth.users`) using the real password,
        then fetch authoritative role/floor/room scope from `public.profiles`.
        WHY: Live deployments use Supabase `auth.users` + `public.profiles` rather than `public.users`.
        """
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                auth_res = await client.post(
                    f"{settings.SUPABASE_URL}/auth/v1/token?grant_type=password",
                    headers={
                        "apikey": settings.SUPABASE_ANON_KEY,
                        "Content-Type": "application/json",
                    },
                    json={"email": email, "password": password},
                )
                if auth_res.status_code != 200:
                    return None

                auth_payload = auth_res.json()
                supa_user = auth_payload.get("user") or {}
                supa_id = supa_user.get("id")
                if not supa_id:
                    return None

                # Load authoritative role & scope strictly from database `public.profiles`
                from sqlalchemy import text
                prof_res = await self.db.execute(
                    text(
                        "SELECT id, email, full_name, role, floor_number, assigned_floor, "
                        "room_start, room_end, is_active FROM public.profiles WHERE id = :uid LIMIT 1"
                    ),
                    {"uid": supa_id},
                )
                row = prof_res.fetchone()
                if not row:
                    return None

                m = dict(row._mapping)
                if not m.get("is_active", True):
                    raise AuthenticationError("Account is deactivated")

                floor_val = m.get("floor_number") if m.get("floor_number") is not None else m.get("assigned_floor")
                role_str = str(m.get("role") or "WING_LEADER").upper()
                return {
                    "id": str(m["id"]),
                    "email": m["email"],
                    "full_name": m["full_name"],
                    "role": role_str,
                    "floor_number": floor_val,
                    "assigned_floor": floor_val,
                    "room_start": m.get("room_start"),
                    "room_end": m.get("room_end"),
                    "is_active": bool(m.get("is_active", True)),
                }
        except AuthenticationError:
            raise
        except Exception:
            return None

    async def _issue_token_pair(
        self,
        user_info: dict,
        ip_address: Optional[str],
        user_agent: Optional[str],
        family_id: Optional[str] = None,
    ) -> tuple[str, str]:
        """Issue short-lived access token + rotated hashed refresh token stored in DB."""
        access_token = create_access_token(
            subject=user_info["id"],
            role=user_info["role"],
            floor_number=user_info.get("floor_number"),
            room_start=user_info.get("room_start"),
            room_end=user_info.get("room_end"),
        )
        raw_refresh, jti, fam_id, expires_at = create_refresh_token(
            subject=user_info["id"],
            family_id=family_id,
        )
        self.db.add(
            RefreshToken(
                user_id=UUID(user_info["id"]),
                family_id=fam_id,
                token_hash=hash_token(raw_refresh),
                jti=jti,
                ip_address=ip_address,
                user_agent=(user_agent or "")[:500] or None,
                expires_at=expires_at,
            )
        )
        await self.db.flush()
        return access_token, raw_refresh

    async def login(
        self,
        email: str,
        password: str,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> dict:
        """Authenticate a user with lockout protection, rotation tokens, and audit logging."""
        normalized_email = (email or "").strip().lower()

        if await self._is_account_locked(normalized_email):
            await self.audit_service.log(
                user_id=None,
                actor_email=normalized_email,
                action=AuditAction.ACCOUNT_LOCKED,
                module="auth",
                entity_type="user",
                status="BLOCKED",
                severity=AuditSeverity.HIGH,
                description=f"Login blocked due to temporary account lockout ({settings.ACCOUNT_LOCKOUT_MINUTES}m)",
                ip_address=ip_address,
                user_agent=user_agent,
            )
            raise AuthenticationError(
                f"Too many failed login attempts. Account temporarily locked for {settings.ACCOUNT_LOCKOUT_MINUTES} minutes."
            )

        user_info: Optional[dict] = None

        # 1. Authenticate against Supabase Auth + public.profiles (live DB)
        user_info = await self._authenticate_via_supabase(normalized_email, password)

        # 2. Fallback to local `public.users` table only if present.
        # Use a savepoint (begin_nested) so a missing `public.users` table in Supabase-only
        # deployments doesn't abort the PostgreSQL transaction and break login_attempts logging.
        if not user_info:
            try:
                async with self.db.begin_nested():
                    user = await self.user_repo.get_by_email(normalized_email)
                if user and verify_password(password, user.hashed_password):
                    if not user.is_active:
                        raise AuthenticationError("Account is deactivated")
                    user_info = {
                        "id": str(user.id),
                        "email": user.email,
                        "full_name": user.full_name,
                        "role": user.role.value,
                        "floor_number": user.floor_number,
                        "assigned_floor": user.floor_number,
                        "room_start": user.room_start,
                        "room_end": user.room_end,
                    }
            except AuthenticationError:
                raise
            except Exception:
                # `public.users` table does not exist in Supabase-only deployments; savepoint rolled back cleanly
                user_info = None

        if not user_info:
            await self._record_login_attempt(normalized_email, False, ip_address, user_agent, "invalid_credentials")
            await self.audit_service.log(
                user_id=None,
                actor_email=normalized_email,
                action=AuditAction.LOGIN_FAILED,
                module="auth",
                entity_type="user",
                status="FAILED",
                severity=AuditSeverity.MEDIUM,
                description="Failed login attempt (invalid credentials)",
                ip_address=ip_address,
                user_agent=user_agent,
            )
            # Generic message prevents account enumeration
            raise AuthenticationError("Invalid email or password")

        await self._record_login_attempt(normalized_email, True, ip_address, user_agent)
        access_token, refresh_token = await self._issue_token_pair(user_info, ip_address, user_agent)

        await self.audit_service.log(
            user_id=UUID(user_info["id"]),
            actor_email=user_info["email"],
            action=AuditAction.LOGIN,
            module="auth",
            entity_type="user",
            entity_id=UUID(user_info["id"]),
            status="SUCCESS",
            severity=AuditSeverity.INFO,
            description=f"User {user_info['email']} logged in ({user_info['role']})",
            ip_address=ip_address,
            user_agent=user_agent,
        )

        return {
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            "user": user_info,
        }

    async def refresh(
        self,
        refresh_token_str: str,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> dict:
        """
        Rotate refresh token securely.
        WHY: If a previously revoked token is replayed (token reuse), the ENTIRE token family
        is revoked immediately to contain session hijacking.
        """
        payload = decode_refresh_token(refresh_token_str)
        user_id = payload["sub"]
        token_digest = hash_token(refresh_token_str)

        res = await self.db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_digest)
        )
        stored = res.scalar_one_or_none()

        if not stored:
            raise AuthenticationError("Invalid refresh token")

        if stored.is_revoked:
            # Reuse detected! Revoke the entire family immediately.
            await self.db.execute(
                update(RefreshToken)
                .where(RefreshToken.family_id == stored.family_id)
                .values(is_revoked=True, revoked_reason="token_reuse_detected")
            )
            await self.audit_service.log(
                user_id=UUID(user_id),
                action=AuditAction.TOKEN_REUSE_DETECTED,
                module="auth",
                entity_type="refresh_token",
                status="BLOCKED",
                severity=AuditSeverity.CRITICAL,
                description=f"Refresh token reuse detected — revoked token family {stored.family_id}",
                ip_address=ip_address,
                user_agent=user_agent,
            )
            raise AuthenticationError("Session invalidated due to suspicious token reuse. Please sign in again.")

        if stored.expires_at < datetime.now(timezone.utc):
            stored.is_revoked = True
            stored.revoked_reason = "expired"
            await self.db.flush()
            raise AuthenticationError("Refresh token expired. Please sign in again.")

        # Fetch authoritative user role/scope from DB (never trust old claims blindly)
        from sqlalchemy import text
        prof_res = await self.db.execute(
            text(
                "SELECT id, email, full_name, role, floor_number, assigned_floor, "
                "room_start, room_end, is_active FROM public.profiles WHERE id = :uid LIMIT 1"
            ),
            {"uid": user_id},
        )
        row = prof_res.fetchone()
        if not row or not row._mapping.get("is_active", True):
            raise AuthenticationError("Account is inactive or not found")

        m = dict(row._mapping)
        floor_val = m.get("floor_number") if m.get("floor_number") is not None else m.get("assigned_floor")
        user_info = {
            "id": str(m["id"]),
            "email": m["email"],
            "full_name": m["full_name"],
            "role": str(m["role"]).upper(),
            "floor_number": floor_val,
            "assigned_floor": floor_val,
            "room_start": m.get("room_start"),
            "room_end": m.get("room_end"),
        }

        access_token, new_refresh = await self._issue_token_pair(
            user_info, ip_address, user_agent, family_id=stored.family_id
        )

        # Mark old token as revoked/rotated
        stored.is_revoked = True
        stored.revoked_reason = "rotated"
        await self.db.flush()

        await self.audit_service.log(
            user_id=UUID(user_id),
            actor_email=user_info["email"],
            action=AuditAction.TOKEN_REFRESH,
            module="auth",
            entity_type="refresh_token",
            status="SUCCESS",
            severity=AuditSeverity.INFO,
            description="Refresh token rotated successfully",
            ip_address=ip_address,
            user_agent=user_agent,
        )

        return {
            "access_token": access_token,
            "refresh_token": new_refresh,
            "token_type": "bearer",
            "expires_in": settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        }

    async def logout(
        self,
        user_id: UUID,
        refresh_token_str: Optional[str] = None,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> dict:
        """Revoke the provided refresh token (if any) and record logout in audit_logs."""
        if refresh_token_str:
            digest = hash_token(refresh_token_str)
            await self.db.execute(
                update(RefreshToken)
                .where(RefreshToken.token_hash == digest, RefreshToken.user_id == user_id)
                .values(is_revoked=True, revoked_reason="logout")
            )

        await self.audit_service.log(
            user_id=user_id,
            action=AuditAction.LOGOUT,
            module="auth",
            entity_type="user",
            entity_id=user_id,
            status="SUCCESS",
            severity=AuditSeverity.INFO,
            description="User logged out",
            ip_address=ip_address,
            user_agent=user_agent,
        )
        return {"message": "Logged out successfully"}

    async def logout_all(
        self,
        user_id: UUID,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> dict:
        """Revoke ALL active refresh tokens for this user across every device."""
        res = await self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user_id, RefreshToken.is_revoked == False)
            .values(is_revoked=True, revoked_reason="logout_all")
        )
        revoked = res.rowcount or 0
        await self.audit_service.log(
            user_id=user_id,
            action=AuditAction.LOGOUT_ALL,
            module="auth",
            entity_type="user",
            entity_id=user_id,
            status="SUCCESS",
            severity=AuditSeverity.MEDIUM,
            description=f"User revoked all active sessions ({revoked} tokens)",
            ip_address=ip_address,
            user_agent=user_agent,
        )
        return {"message": f"Signed out from all devices ({revoked} active sessions revoked)."}

    async def forgot_password(
        self,
        email: str,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> dict:
        """
        Trigger password reset securely via Supabase Auth email flow without
        enumerating accounts or returning any reset token in the HTTP response.
        """
        normalized_email = (email or "").strip().lower()
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.post(
                    f"{settings.SUPABASE_URL}/auth/v1/recover",
                    headers={
                        "apikey": settings.SUPABASE_ANON_KEY,
                        "Content-Type": "application/json",
                    },
                    json={"email": normalized_email},
                )
        except Exception:
            pass

        await self.audit_service.log(
            user_id=None,
            actor_email=normalized_email,
            action=AuditAction.PASSWORD_RESET_REQUEST,
            module="auth",
            entity_type="user",
            status="SUCCESS",
            severity=AuditSeverity.INFO,
            description="Password reset email requested",
            ip_address=ip_address,
            user_agent=user_agent,
        )

        # Generic response prevents account enumeration AND never returns reset_token.
        return {
            "message": "If an account exists with this email, a password reset link has been sent."
        }
