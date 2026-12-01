from io import BytesIO

import pytest
from pypdf import PdfWriter

from app.services.errors import DocumentError
from app.services.pdf_ingestion import extract_pdf_pages


def blank_pdf_bytes() -> bytes:
    writer = PdfWriter()
    writer.add_blank_page(width=72, height=72)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def test_pdf_without_extractable_text_is_rejected() -> None:
    with pytest.raises(DocumentError, match="No extractable text"):
        extract_pdf_pages(blank_pdf_bytes())


def test_malformed_pdf_is_rejected() -> None:
    with pytest.raises(DocumentError, match="unreadable or malformed"):
        extract_pdf_pages(b"%PDF-not-a-real-pdf")
