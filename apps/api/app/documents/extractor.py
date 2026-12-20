"""Safe file validation and text extraction for PDF, DOCX, and TXT documents."""

import io
import re
import zipfile

import docx
from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader

from app.core.config import get_settings
from app.core.security import sanitize_text

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


def normalize_extracted_text(raw: str) -> str:
    """Normalize line endings and collapse excessive blank lines without losing structure."""
    text = sanitize_text(raw, max_length=120_000)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


async def extract_text_from_upload(file: UploadFile) -> tuple[str, str]:
    """Validate and extract normalized text from an uploaded PDF, DOCX, or TXT file.

    Returns `(source_type, normalized_text)`.
    """
    settings = get_settings()
    filename = (file.filename or "").strip()
    lower = filename.lower()
    ext = next((e for e in ALLOWED_EXTENSIONS if lower.endswith(e)), None)
    if ext is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Allowed formats: PDF, DOCX, and TXT.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
        )

    if ext == ".pdf":
        if not content.lstrip().startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid PDF header.",
            )
        try:
            reader = PdfReader(io.BytesIO(content))
            pages = [page.extract_text() or "" for page in reader.pages]
            text = normalize_extracted_text("\n\n".join(pages))
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not extract text from PDF: {exc}",
            ) from exc
        if not text:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="PDF contains no extractable text (scanned image PDFs are not supported).",
            )
        return "pdf", text

    if ext == ".docx":
        if not zipfile.is_zipfile(io.BytesIO(content)):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid DOCX archive.",
            )
        try:
            document = docx.Document(io.BytesIO(content))
            parts: list[str] = [p.text for p in document.paragraphs if p.text.strip()]
            for table in document.tables:
                for row in table.rows:
                    cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    if cells:
                        parts.append(" | ".join(cells))
            text = normalize_extracted_text("\n".join(parts))
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not extract text from DOCX: {exc}",
            ) from exc
        if not text:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="DOCX document contains no extractable text.",
            )
        return "docx", text

    # .txt
    try:
        decoded = content.decode("utf-8")
    except UnicodeDecodeError:
        decoded = content.decode("latin-1", errors="replace")
    text = normalize_extracted_text(decoded)
    if not text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Text file contains no readable content.",
        )
    return "txt", text
