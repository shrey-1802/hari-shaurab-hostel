from uuid import UUID
from datetime import datetime
from typing import Optional, List, Tuple
from sqlalchemy import select, func, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.audit_log import AuditLog


class AuditLogRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, audit_log: AuditLog) -> AuditLog:
        self.db.add(audit_log)
        await self.db.flush()
        return audit_log

    async def get_for_user(self, user_id: UUID, limit: int = 50) -> List[AuditLog]:
        result = await self.db.execute(
            select(AuditLog)
            .where(AuditLog.actor_id == user_id)
            .order_by(AuditLog.created_at.desc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def get_recent(self, limit: int = 100) -> List[AuditLog]:
        result = await self.db.execute(
            select(AuditLog)
            .order_by(AuditLog.created_at.desc())
            .limit(limit)
        )
        return list(result.scalars().all())

    async def search(
        self,
        search: Optional[str] = None,
        action: Optional[str] = None,
        module: Optional[str] = None,
        severity: Optional[str] = None,
        status: Optional[str] = None,
        date_from: Optional[datetime] = None,
        date_to: Optional[datetime] = None,
        page: int = 1,
        page_size: int = 25,
    ) -> Tuple[List[AuditLog], int]:
        """Parameterized search/filter query with safe pagination."""
        conditions = []

        if search:
            term = f"%{search.strip()}%"
            conditions.append(
                or_(
                    AuditLog.actor_email.ilike(term),
                    AuditLog.description.ilike(term),
                    AuditLog.entity_type.ilike(term),
                    AuditLog.action.ilike(term),
                    AuditLog.request_id.ilike(term),
                )
            )
        if action:
            conditions.append(AuditLog.action == action.strip().upper())
        if module:
            conditions.append(AuditLog.module.ilike(f"%{module.strip()}%"))
        if severity:
            conditions.append(AuditLog.severity == severity.strip().upper())
        if status:
            conditions.append(AuditLog.status == status.strip().upper())
        if date_from:
            conditions.append(AuditLog.created_at >= date_from)
        if date_to:
            conditions.append(AuditLog.created_at <= date_to)

        where_clause = and_(*conditions) if conditions else None

        count_stmt = select(func.count()).select_from(AuditLog)
        query_stmt = select(AuditLog)
        if where_clause is not None:
            count_stmt = count_stmt.where(where_clause)
            query_stmt = query_stmt.where(where_clause)

        total_res = await self.db.execute(count_stmt)
        total = total_res.scalar() or 0

        offset = (max(1, page) - 1) * page_size
        query_stmt = (
            query_stmt.order_by(AuditLog.created_at.desc())
            .offset(offset)
            .limit(min(max(1, page_size), 200))
        )
        res = await self.db.execute(query_stmt)
        return list(res.scalars().all()), total

    async def get_summary_counts(self) -> dict:
        """Compute security dashboard KPI counts from audit_logs."""
        total = (await self.db.execute(select(func.count()).select_from(AuditLog))).scalar() or 0
        success_logins = (
            await self.db.execute(
                select(func.count()).select_from(AuditLog).where(AuditLog.action == "LOGIN", AuditLog.status == "SUCCESS")
            )
        ).scalar() or 0
        failed_logins = (
            await self.db.execute(
                select(func.count()).select_from(AuditLog).where(AuditLog.action.in_(["LOGIN_FAILED", "ACCOUNT_LOCKED"]))
            )
        ).scalar() or 0
        suspicious = (
            await self.db.execute(
                select(func.count()).select_from(AuditLog).where(AuditLog.severity.in_(["HIGH", "CRITICAL"]))
            )
        ).scalar() or 0
        return {
            "total_activities": total,
            "successful_logins": success_logins,
            "failed_logins": failed_logins,
            "suspicious_activities": suspicious,
        }
