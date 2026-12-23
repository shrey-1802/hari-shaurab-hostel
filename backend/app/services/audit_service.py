"""
Centralized backend audit logging service.
- Automatically redacts secrets/passwords/tokens from old_data & new_data.
- Sanitizes text fields to prevent log injection.
- Writes structured security events both to PostgreSQL `audit_logs` and dedicated `logs/security.log`.
"""
from uuid import UUID
from typing import Any, Optional
import contextvars
import json
from loguru import logger
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.audit_log import AuditLog
from app.core.enums import AuditAction, AuditSeverity
from app.core.security import redact_sensitive_fields, sanitize_for_log
from app.repositories.audit_log_repository import AuditLogRepository

# Context variable populated by RequestIDMiddleware so every audit entry shares the HTTP request ID.
request_id_ctx: contextvars.ContextVar[Optional[str]] = contextvars.ContextVar("request_id", default=None)


class AuditService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repo = AuditLogRepository(db)

    async def log(
        self,
        user_id: Optional[UUID],
        action: AuditAction | str,
        description: Optional[str] = None,
        ip_address: Optional[str] = None,
        user_agent: Optional[str] = None,
        actor_email: Optional[str] = None,
        module: Optional[str] = None,
        entity_type: str = "system",
        entity_id: Optional[UUID] = None,
        old_data: Any = None,
        new_data: Any = None,
        status: str = "SUCCESS",
        severity: AuditSeverity | str = AuditSeverity.INFO,
        request_id: Optional[str] = None,
    ) -> AuditLog:
        """Create a sanitized, tamper-resistant audit log record."""
        action_val = action.value if hasattr(action, "value") else str(action)
        severity_val = severity.value if hasattr(severity, "value") else str(severity)
        corr_id = request_id or request_id_ctx.get()

        clean_desc = sanitize_for_log(description, max_length=1000) if description else None
        clean_ua = sanitize_for_log(user_agent, max_length=500) if user_agent else None
        clean_ip = sanitize_for_log(ip_address, max_length=64) if ip_address else None
        clean_email = sanitize_for_log(actor_email, max_length=255) if actor_email else None
        safe_old = redact_sensitive_fields(old_data) if old_data is not None else None
        safe_new = redact_sensitive_fields(new_data) if new_data is not None else None

        # Always emit structured security event to dedicated file logger (zero secrets).
        logger.bind(security=True).info(
            json.dumps(
                {
                    "request_id": corr_id,
                    "actor_id": str(user_id) if user_id else None,
                    "actor_email": clean_email,
                    "action": action_val,
                    "module": module or entity_type,
                    "entity_type": entity_type,
                    "entity_id": str(entity_id) if entity_id else None,
                    "status": status,
                    "severity": severity_val,
                    "ip_address": clean_ip,
                    "description": clean_desc,
                },
                default=str,
            )
        )

        # Normalize IP for PostgreSQL INET column compatibility.
        valid_ip = clean_ip if clean_ip and ("." in clean_ip or ":" in clean_ip) else None

        audit_log = AuditLog(
            actor_id=user_id,
            actor_email=clean_email,
            action=action_val[:80],
            module=sanitize_for_log(module or entity_type, max_length=80),
            entity_type=sanitize_for_log(entity_type or "system", max_length=100),
            entity_id=entity_id,
            old_data=safe_old,
            new_data=safe_new,
            description=clean_desc,
            status=sanitize_for_log(status, max_length=30),
            severity=sanitize_for_log(severity_val, max_length=20),
            request_id=corr_id,
            ip_address=valid_ip,
            user_agent=clean_ua,
        )
        return await self.repo.create(audit_log)
