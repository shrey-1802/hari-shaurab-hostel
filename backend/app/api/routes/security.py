"""
Admin-only Security Monitoring & Audit Log API.
STRICT RBAC: Every endpoint requires `require_main_leader`.
Wing leaders and anonymous users receive HTTP 403 / 401.
"""
import csv
import io
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AuditAction, AuditSeverity
from app.db.session import get_db
from app.middleware.auth import CurrentUser, require_main_leader
from app.models.login_attempt import LoginAttempt
from app.models.refresh_token import RefreshToken
from app.repositories.audit_log_repository import AuditLogRepository
from app.services.audit_service import AuditService

router = APIRouter(prefix="/security", tags=["Security & Audit Logs"])


def _serialize_log(log) -> dict:
    return {
        "id": str(log.id),
        "actor_id": str(log.actor_id) if log.actor_id else None,
        "actor_email": log.actor_email,
        "action": log.action,
        "module": log.module,
        "entity_type": log.entity_type,
        "entity_id": str(log.entity_id) if log.entity_id else None,
        "old_data": log.old_data,
        "new_data": log.new_data,
        "description": log.description,
        "status": log.status,
        "severity": log.severity,
        "request_id": log.request_id,
        "ip_address": str(log.ip_address) if log.ip_address else None,
        "user_agent": log.user_agent,
        "created_at": log.created_at.isoformat() if log.created_at else None,
    }


@router.get("/overview")
async def security_overview(
    current_user: CurrentUser = Depends(require_main_leader),
    db: AsyncSession = Depends(get_db),
):
    """Summary KPIs for the Main Leader Security Admin Panel."""
    audit_repo = AuditLogRepository(db)
    summary = await audit_repo.get_summary_counts()

    active_sessions = (
        await db.execute(
            select(func.count()).select_from(RefreshToken).where(RefreshToken.is_revoked == False)
        )
    ).scalar() or 0

    recent_failures = (
        await db.execute(
            select(func.count()).select_from(LoginAttempt).where(LoginAttempt.success == False)
        )
    ).scalar() or 0

    return {
        **summary,
        "active_sessions": active_sessions,
        "total_failed_attempts": recent_failures,
    }


@router.get("/audit-logs")
async def list_audit_logs(
    search: Optional[str] = Query(None, max_length=100),
    action: Optional[str] = Query(None, max_length=80),
    module: Optional[str] = Query(None, max_length=80),
    severity: Optional[str] = Query(None, max_length=20),
    status: Optional[str] = Query(None, max_length=30),
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    current_user: CurrentUser = Depends(require_main_leader),
    db: AsyncSession = Depends(get_db),
):
    """Paginated, filterable audit logs (Main Leader only)."""
    repo = AuditLogRepository(db)
    logs, total = await repo.search(
        search=search,
        action=action,
        module=module,
        severity=severity,
        status=status,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )
    return {
        "logs": [_serialize_log(l) for l in logs],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/audit-logs/export")
async def export_audit_logs_csv(
    action: Optional[str] = Query(None, max_length=80),
    severity: Optional[str] = Query(None, max_length=20),
    current_user: CurrentUser = Depends(require_main_leader),
    db: AsyncSession = Depends(get_db),
):
    """Export filtered audit logs as CSV and log the export itself (Main Leader only)."""
    repo = AuditLogRepository(db)
    logs, _ = await repo.search(action=action, severity=severity, page=1, page_size=200)

    audit_service = AuditService(db)
    await audit_service.log(
        user_id=current_user.id,
        action=AuditAction.AUDIT_EXPORT,
        module="security",
        entity_type="audit_logs",
        severity=AuditSeverity.MEDIUM,
        description=f"Exported {len(logs)} audit log entries to CSV",
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Timestamp (UTC)", "Action", "Module", "Severity", "Status",
        "Actor Email", "Entity Type", "IP Address", "Request ID", "Description",
    ])
    for l in logs:
        writer.writerow([
            l.created_at.isoformat() if l.created_at else "",
            l.action,
            l.module or "",
            l.severity or "",
            l.status or "",
            l.actor_email or "",
            l.entity_type or "",
            str(l.ip_address) if l.ip_address else "",
            l.request_id or "",
            (l.description or "").replace("\n", " ").replace("\r", " "),
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=security-audit-logs.csv"},
    )


@router.get("/sessions")
async def list_active_sessions(
    current_user: CurrentUser = Depends(require_main_leader),
    db: AsyncSession = Depends(get_db),
):
    """List active refresh-token sessions (metadata only — never returns token hashes)."""
    res = await db.execute(
        select(RefreshToken)
        .where(RefreshToken.is_revoked == False)
        .order_by(RefreshToken.created_at.desc())
        .limit(100)
    )
    rows = res.scalars().all()
    return {
        "sessions": [
            {
                "id": str(r.id),
                "user_id": str(r.user_id),
                "family_id": r.family_id,
                "ip_address": r.ip_address,
                "user_agent": r.user_agent,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "expires_at": r.expires_at.isoformat() if r.expires_at else None,
            }
            for r in rows
        ],
        "total": len(rows),
    }


@router.get("/login-attempts")
async def list_login_attempts(
    limit: int = Query(50, ge=1, le=200),
    current_user: CurrentUser = Depends(require_main_leader),
    db: AsyncSession = Depends(get_db),
):
    """Recent authentication attempts for brute-force monitoring (Main Leader only)."""
    res = await db.execute(
        select(LoginAttempt).order_by(LoginAttempt.created_at.desc()).limit(limit)
    )
    rows = res.scalars().all()
    return {
        "attempts": [
            {
                "id": str(r.id),
                "email": r.email,
                "success": r.success,
                "failure_reason": r.failure_reason,
                "ip_address": r.ip_address,
                "user_agent": r.user_agent,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
        "total": len(rows),
    }
