"""Safe file validation and text extraction for PDF, DOCX, and TXT documents."""

import codecs
import io
import re
import zipfile

import docx
from docx.document import Document as DocxDocument
from docx.section import _Header
from docx.table import Table, _Cell
from fastapi import HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from pypdf import PdfReader
from pypdf.errors import DependencyError, FileNotDecryptedError

from app.core.config import get_settings
from app.core.security import sanitize_text

# A small archive can unpack to gigabytes, which would take the whole API down.
MAX_UNPACKED_DOCX_BYTES = 40 * 1024 * 1024
ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


def normalize_extracted_text(raw: str) -> str:
    """Normalize line endings and collapse excessive blank lines without losing structure."""
    # Lone surrogates from a broken PDF font map cannot be sent back as JSON.
    raw = raw.encode("utf-8", errors="ignore").decode("utf-8")
    text = sanitize_text(raw, max_length=120_000)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def decode_text(content: bytes) -> str:
    """Decode a TXT upload, including the UTF-16 and Windows-1252 files Notepad writes."""
    if content.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        return content.decode("utf-16", errors="replace")
    try:
        return content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return content.decode("cp1252", errors="replace")


def _docx_lines(container: DocxDocument | _Cell | _Header) -> list[str]:
    """Collect text in reading order. Many resumes are laid out in tables, some of them nested."""
    lines: list[str] = []
    for block in container.iter_inner_content():
        if not isinstance(block, Table):
            if block.text.strip():
                lines.append(block.text)
            continue
        seen = set()
        for row in block.rows:
            cells = []
            for cell in row.cells:
                # A merged cell is listed again for every column and row it spans.
                if cell._tc not in seen:
                    seen.add(cell._tc)
                    cells.append(_docx_lines(cell))
            cells = [cell for cell in cells if cell]
            if all(len(cell) == 1 for cell in cells):
                lines.extend([" | ".join(cell[0].strip() for cell in cells)] if cells else [])
            else:
                lines.extend(line for cell in cells for line in cell)
    return lines


def _docx_text(document: DocxDocument) -> str:
    # Contact details often sit in the page header.
    header = _docx_lines(document.sections[0].header) if document.sections else []
    return "\n".join([*header, *_docx_lines(document)])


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
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_size_mb} MB.",
        )

    # Parsing is slow, pure CPU work. On the event loop it would hold up everyone else's requests.
    return await run_in_threadpool(_extract, ext, content)


def _extract(ext: str, content: bytes) -> tuple[str, str]:
    """Return `(source_type, normalized_text)` for a file whose size and extension were checked."""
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
        except (FileNotDecryptedError, DependencyError) as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This PDF is locked. Save a copy without a password and upload that.",
            ) from exc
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
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            unpacked = sum(entry.file_size for entry in archive.infolist())
        if unpacked > MAX_UNPACKED_DOCX_BYTES:
            raise HTTPException(
                status_code=413,
                detail="This DOCX holds too much content. Paste the text instead.",
            )
        try:
            document = docx.Document(io.BytesIO(content))
            text = normalize_extracted_text(_docx_text(document))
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
    text = normalize_extracted_text(decode_text(content))
    if not text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Text file contains no readable content.",
        )
    return "txt", text
