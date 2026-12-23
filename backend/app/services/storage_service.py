"""
Hardened file upload service for profile images:
- Allowlist of safe image extensions (.jpg, .jpeg, .png, .webp)
- Validates declared MIME type AND inspects real file magic bytes (never trusts browser headers)
- Enforces max file size limit
- Generates randomized server-side UUID filenames (prevents path traversal & overwrite)
- Never leaks internal storage exception details to callers
"""
import os
import re
import uuid
from fastapi import UploadFile
from loguru import logger

from app.core.config import settings
from app.core.exceptions import StorageError, ValidationError
from app.db.supabase_client import get_supabase_client

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}

# Magic-byte signatures for supported image formats.
def _detect_image_type(content: bytes) -> str | None:
    if len(content) < 12:
        return None
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    return None


def _safe_id(value: str) -> str:
    """Restrict storage folder prefix to safe path characters to prevent path traversal."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", str(value or ""))
    if not cleaned:
        raise ValidationError("Invalid student identifier for upload.")
    return cleaned[:64]


class StorageService:
    """Handles validated profile image uploads to Supabase Storage."""

    BUCKET = settings.SUPABASE_STORAGE_BUCKET
    MAX_SIZE = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024  # bytes

    async def upload_profile_image(self, file: UploadFile, student_id: str) -> dict:
        # 1. Validate extension against allowlist
        raw_name = os.path.basename(file.filename or "photo.jpg")
        ext = raw_name.rsplit(".", 1)[-1].lower() if "." in raw_name else ""
        if ext not in ALLOWED_EXTENSIONS:
            raise ValidationError("Unsupported file extension. Allowed: jpg, jpeg, png, webp.")

        # 2. Validate declared content type
        if file.content_type not in settings.allowed_image_types_list:
            raise ValidationError("Invalid image content type.")

        # 3. Read and enforce size limit
        content = await file.read(self.MAX_SIZE + 1)
        if len(content) == 0:
            raise ValidationError("Uploaded file is empty.")
        if len(content) > self.MAX_SIZE:
            raise ValidationError(f"File size exceeds maximum of {settings.MAX_UPLOAD_SIZE_MB}MB.")

        # 4. Validate real file signature (magic bytes) to block spoofed executables/SVGs/HTML
        detected_mime = _detect_image_type(content)
        if not detected_mime:
            raise ValidationError("File content does not match a valid JPEG, PNG, or WEBP image.")

        # 5. Generate randomized server-side path (no user-controlled filename)
        canonical_ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[detected_mime]
        filename = f"{_safe_id(student_id)}/{uuid.uuid4().hex}.{canonical_ext}"

        try:
            client = get_supabase_client()
            client.storage.from_(self.BUCKET).upload(
                path=filename,
                file=content,
                file_options={"content-type": detected_mime},
            )
            public_url = client.storage.from_(self.BUCKET).get_public_url(filename)
            return {"url": public_url, "path": filename}
        except Exception as e:
            logger.error(f"Storage upload failure [type={type(e).__name__}]")
            raise StorageError("Failed to upload profile image. Please try again.")

    async def delete_profile_image(self, path: str) -> bool:
        if not path or ".." in path or path.startswith("/"):
            return False
        try:
            client = get_supabase_client()
            client.storage.from_(self.BUCKET).remove([path])
            return True
        except Exception as e:
            logger.error(f"Storage delete failure [type={type(e).__name__}]")
            return False
