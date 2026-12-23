"""Uploads that candidates really send: Notepad files, table layouts, and locked PDFs."""

import io
import zipfile

import docx
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter

from app.main import app

client = TestClient(app)


def _upload(name: str, content: bytes) -> tuple[int, dict]:
    response = client.post(
        "/api/v1/analysis/extract-document", files={"file": (name, io.BytesIO(content))}
    )
    return response.status_code, response.json()


@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig", "utf-16", "cp1252"])
def test_text_files_are_read_in_every_encoding_notepad_offers(encoding: str) -> None:
    text = "Résumé – Asha Rao\nBackend Engineer"
    code, body = _upload("resume.txt", text.encode(encoding))
    assert code == 200
    assert body["text"] == text


def test_docx_keeps_page_header_nested_tables_and_reading_order() -> None:
    document = docx.Document()
    document.sections[0].header.paragraphs[0].text = "asha@example.com"
    document.add_paragraph("Asha Rao")
    table = document.add_table(rows=1, cols=2)
    table.cell(0, 0).text = "Database"
    table.cell(0, 1).text = "PostgreSQL"
    outer = document.add_table(rows=1, cols=1)
    outer.cell(0, 0).add_table(rows=1, cols=1).cell(0, 0).text = "Built Event Relay"
    document.add_paragraph("References on request")
    buffer = io.BytesIO()
    document.save(buffer)

    code, body = _upload("resume.docx", buffer.getvalue())
    assert code == 200
    assert body["text"].splitlines() == [
        "asha@example.com",
        "Asha Rao",
        "Database | PostgreSQL",
        "Built Event Relay",
        "References on request",
    ]


def test_locked_pdf_says_what_to_do() -> None:
    writer = PdfWriter()
    writer.add_blank_page(200, 200)
    writer.encrypt("secret", algorithm="RC4-128")
    buffer = io.BytesIO()
    writer.write(buffer)

    code, body = _upload("resume.pdf", buffer.getvalue())
    assert code == 400
    assert "without a password" in body["detail"]


def test_docx_that_unpacks_to_a_huge_size_is_refused() -> None:
    buffer = io.BytesIO()
    docx.Document().save(buffer)
    with zipfile.ZipFile(buffer, "a", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("word/extra.xml", b"A" * (41 * 1024 * 1024))
    assert len(buffer.getvalue()) < 1024 * 1024

    code, body = _upload("resume.docx", buffer.getvalue())
    assert code == 413
    assert "too much content" in body["detail"]
