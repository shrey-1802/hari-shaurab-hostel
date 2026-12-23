"""
Hashed refresh-token store supporting:
- Refresh-token rotation (each use replaces the active token)
- Token-family reuse detection (replaying a rotated/revoked token revokes the entire family)
- Device/session listing and "logout from all devices"
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Index
from sqlalchemy.dialects.postgresql import UUID
from app.db.session import Base


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    family_id = Column(String(64), index=True, nullable=False)
    token_hash = Column(String(64), unique=True, index=True, nullable=False)  # SHA-256 hex digest ONLY
    jti = Column(String(64), unique=True, index=True, nullable=False)
    replaced_by_jti = Column(String(64), nullable=True)
    is_revoked = Column(Boolean, default=False, nullable=False)
    revoked_reason = Column(String(120), nullable=True)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(String(500), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    __table_args__ = (
        Index("idx_refresh_tokens_user_active", "user_id", "is_revoked"),
    )
