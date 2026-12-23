"""
Security utilities:
- Password hashing & verification (bcrypt via passlib)
- Password strength policy enforcement
- Short-lived JWT access tokens (with iss, aud, jti, iat, exp)
- Refresh token generation & SHA-256 hashing (never store raw refresh tokens in DB)
- Audit log sanitization & secret redaction (prevent credential leaks & log injection)
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
import hashlib
import re
import secrets
import uuid

from fastapi import HTTPException, status
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings

# bcrypt is used with cost factor managed by passlib; existing hashes remain compatible.
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Keys whose values must ALWAYS be redacted before writing to audit logs or app logs.
SENSITIVE_KEY_PATTERNS = re.compile(
    r"(password|passwd|pwd|secret|token|authorization|cookie|api[_-]?key|p256dh|auth[_-]?key|otp|credit[_-]?card|ssn)",
    re.IGNORECASE,
)

# Control characters that can be abused for CRLF log injection.
_CONTROL_CHARS_RE = re.compile(r"[\r\n\t\x00-\x1f\x7f]+")


def hash_password(password: str) -> str:
    """Hash a plain-text password with bcrypt."""
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plain-text password against its bcrypt hash."""
    if not plain_password or not hashed_password:
        return False
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception:
        return False


def validate_password_strength(password: str) -> Optional[str]:
    """
    Enforce a baseline strong password policy.
    Returns an error message if weak, or None if valid.
    """
    if not password or len(password) < 8:
        return "Password must be at least 8 characters long."
    if len(password) > 128:
        return "Password must not exceed 128 characters."
    if not re.search(r"[A-Z]", password):
        return "Password must include at least one uppercase letter."
    if not re.search(r"[a-z]", password):
        return "Password must include at least one lowercase letter."
    if not re.search(r"\d", password):
        return "Password must include at least one number."
    if not re.search(r"[^A-Za-z0-9]", password):
        return "Password must include at least one special character."
    return None


def hash_token(raw_token: str) -> str:
    """
    Return the SHA-256 hex digest of a refresh/reset token.
    WHY: Storing only hashed tokens ensures a database read leak cannot be
    replayed to hijack active sessions.
    """
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_opaque_token(nbytes: int = 48) -> str:
    """Generate a cryptographically secure random URL-safe token."""
    return secrets.token_urlsafe(nbytes)


def create_access_token(
    subject: str,
    role: str,
    floor_number: Optional[int] = None,
    room_start: Optional[str] = None,
    room_end: Optional[str] = None,
    expires_delta: Optional[timedelta] = None,
) -> str:
    """
    Create a short-lived signed JWT access token including:
    - iss / aud claims to prevent cross-service token confusion
    - jti unique identifier for tracing / revocation
    - floor & room scope derived strictly from the server-side DB record
    """
    now = datetime.now(timezone.utc)
    if expires_delta is None:
        expires_delta = timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)

    expire = now + expires_delta
    payload = {
        "sub": subject,
        "role": role,
        "floor": floor_number,
        "room_start": room_start,
        "room_end": room_end,
        "type": "access",
        "jti": str(uuid.uuid4()),
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(
    subject: str,
    family_id: Optional[str] = None,
) -> tuple[str, str, str, datetime]:
    """
    Create a signed JWT refresh token belonging to a token family (for rotation & reuse detection).
    Returns: (raw_token, jti, family_id, expires_at_utc)
    """
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    jti = str(uuid.uuid4())
    fam_id = family_id or str(uuid.uuid4())

    payload = {
        "sub": subject,
        "type": "refresh",
        "jti": jti,
        "fam": fam_id,
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
        "iat": now,
        "exp": expires_at,
    }
    raw_token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return raw_token, jti, fam_id, expires_at


def decode_token(token: str) -> dict:
    """
    Decode and strictly validate a JWT token's signature, expiry, issuer, and audience.
    Never exposes raw JWT failure internals to callers.
    """
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            audience=settings.JWT_AUDIENCE,
            issuer=settings.JWT_ISSUER,
        )
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


def decode_refresh_token(token: str) -> dict:
    """Decode and validate a refresh token, returning its full verified payload."""
    payload = decode_token(token)
    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )
    if not payload.get("sub") or not payload.get("jti"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )
    return payload


def sanitize_for_log(value: Optional[str], max_length: int = 500) -> str:
    """
    Strip CRLF and ASCII control characters from strings before logging
    to prevent log forging / log injection attacks.
    """
    if value is None:
        return ""
    cleaned = _CONTROL_CHARS_RE.sub(" ", str(value)).strip()
    return cleaned[:max_length]


def redact_sensitive_fields(data: Any, depth: int = 0) -> Any:
    """
    Recursively redact passwords, tokens, API keys, OTPs, and auth headers
    from dicts/lists before persisting them to audit_logs (old_data / new_data).
    """
    if depth > 6 or data is None:
        return None if depth > 6 else data

    if isinstance(data, dict):
        sanitized = {}
        for k, v in data.items():
            key_str = str(k)
            if SENSITIVE_KEY_PATTERNS.search(key_str):
                sanitized[key_str] = "[REDACTED]"
            else:
                sanitized[key_str] = redact_sensitive_fields(v, depth + 1)
        return sanitized

    if isinstance(data, list):
        return [redact_sensitive_fields(item, depth + 1) for item in data[:100]]

    if isinstance(data, str):
        return sanitize_for_log(data, max_length=1000)

    if isinstance(data, (int, float, bool)):
        return data

    return sanitize_for_log(str(data), max_length=500)
