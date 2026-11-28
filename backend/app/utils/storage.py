import os
import uuid
from pathlib import Path
from urllib.parse import urlparse
from fastapi import HTTPException, UploadFile, status

from app.config import settings

ALLOWED_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov"}
ALLOWED_DOC_EXTENSIONS = {".pdf", ".doc", ".docx", ".ppt", ".pptx"}
ALLOWED_CHAT_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | ALLOWED_DOC_EXTENSIONS
ALLOWED_POST_EXTENSIONS = ALLOWED_IMAGE_EXTENSIONS | ALLOWED_VIDEO_EXTENSIONS | ALLOWED_DOC_EXTENSIONS

ALLOWED_IMAGE_MIMES = {
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
}
ALLOWED_VIDEO_MIMES = {
    "video/mp4",
    "video/webm",
    "video/quicktime",
}
ALLOWED_DOC_MIMES = {
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/octet-stream",  # fallback when browser sends generic mime for valid extension
}

ALLOWED_CHAT_MIMES = ALLOWED_IMAGE_MIMES | ALLOWED_DOC_MIMES
ALLOWED_POST_MIMES = ALLOWED_IMAGE_MIMES | ALLOWED_VIDEO_MIMES | ALLOWED_DOC_MIMES


def classify_media_kind(ext: str) -> str:
    ext = ext.lower()
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        return "image"
    if ext in ALLOWED_VIDEO_EXTENSIONS:
        return "video"
    return "document"


def validate_external_url(raw_url: str) -> str:
    url = raw_url.strip()
    parsed = urlparse(url)
    if parsed.scheme.lower() not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid URL '{url}'. Only http:// and https:// links are allowed.",
        )
    return url


async def save_upload_file(
    upload: UploadFile,
    subdir: str,
    images_only: bool = False,
    allow_video: bool = False,
) -> tuple[str, str, int]:
    """
    Validate extension, mime type, and max size, then save outside web root.
    - images_only=True: images only, max MAX_UPLOAD_SIZE_MB (25 MB)
    - allow_video=False (chat): images + documents, max MAX_UPLOAD_SIZE_MB (25 MB)
    - allow_video=True (posts): images + documents (25 MB) + videos (MAX_VIDEO_SIZE_MB, default 100 MB)
    Returns (relative_storage_path, content_type, file_size).
    """
    filename = upload.filename or "file"
    ext = Path(filename).suffix.lower()

    if images_only:
        allowed_exts = ALLOWED_IMAGE_EXTENSIONS
        allowed_mimes = ALLOWED_IMAGE_MIMES
    elif allow_video:
        allowed_exts = ALLOWED_POST_EXTENSIONS
        allowed_mimes = ALLOWED_POST_MIMES
    else:
        allowed_exts = ALLOWED_CHAT_EXTENSIONS
        allowed_mimes = ALLOWED_CHAT_MIMES

    if ext not in allowed_exts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(allowed_exts))}",
        )

    content_type = (upload.content_type or "application/octet-stream").lower()
    if content_type not in allowed_mimes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported MIME type '{content_type}'.",
        )

    is_video = ext in ALLOWED_VIDEO_EXTENSIONS
    max_bytes = settings.max_video_bytes if is_video else settings.max_upload_bytes
    max_mb = settings.MAX_VIDEO_SIZE_MB if is_video else settings.MAX_UPLOAD_SIZE_MB

    content = await upload.read()
    size = len(content)
    if size == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if size > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File '{filename}' exceeds maximum size of {max_mb} MB.",
        )

    target_dir = settings.storage_path / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{ext}"
    rel_path = f"{subdir}/{stored_name}"
    abs_path = settings.storage_path / rel_path
    abs_path.write_bytes(content)
    return rel_path, content_type, size


def delete_stored_file(rel_path: str | None) -> None:
    if not rel_path:
        return
    try:
        abs_path = (settings.storage_path / rel_path).resolve()
        if str(abs_path).startswith(str(settings.storage_path.resolve())) and abs_path.is_file():
            os.remove(abs_path)
    except OSError:
        pass


def resolve_stored_file(rel_path: str) -> Path:
    abs_path = (settings.storage_path / rel_path).resolve()
    if not str(abs_path).startswith(str(settings.storage_path.resolve())) or not abs_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    return abs_path
