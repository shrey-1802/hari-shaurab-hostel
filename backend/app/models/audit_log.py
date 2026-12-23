"""
Database-backed Audit Log model aligned with live Supabase `public.audit_logs`.
- Append-only by policy (ordinary users cannot modify or delete audit entries).
- Stores redacted old_data / new_data diffs, request correlation ID, status, and severity.
- Never stores passwords, tokens, API keys, or OTPs.
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Text, Index
from sqlalchemy.dialects.postgresql import UUID, JSONB, INET
from app.db.session import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    actor_email = Column(String(255), nullable=True, index=True)
    action = Column(String(80), nullable=False, index=True)
    module = Column(String(80), nullable=True, index=True)
    entity_type = Column(String(100), nullable=False, default="system")
    entity_id = Column(UUID(as_uuid=True), nullable=True)
    old_data = Column(JSONB, nullable=True)
    new_data = Column(JSONB, nullable=True)
    description = Column(Text, nullable=True)
    status = Column(String(30), nullable=True, default="SUCCESS")
    severity = Column(String(20), nullable=True, default="INFO", index=True)
    request_id = Column(String(64), nullable=True, index=True)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True)

    __table_args__ = (
        Index("idx_audit_logs_created_severity", "created_at", "severity"),
    )

    def __repr__(self):
        return f"<AuditLog actor={self.actor_id} action={self.action} severity={self.severity} at={self.created_at}>"
