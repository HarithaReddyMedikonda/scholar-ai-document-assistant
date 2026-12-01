from io import BytesIO

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from app.services.errors import DocumentError


def extract_pdf_pages(pdf_bytes: bytes) -> list[str]:
    try:
        reader = PdfReader(BytesIO(pdf_bytes), strict=False)
        if reader.is_encrypted:
            raise DocumentError(
                "This PDF is encrypted. Upload an unencrypted PDF instead."
            )
        pages = [page.extract_text() or "" for page in reader.pages]
    except DocumentError:
        raise
    except (PdfReadError, ValueError, OSError) as error:
        raise DocumentError("The uploaded PDF is unreadable or malformed.") from error
    except Exception as error:
        raise DocumentError("Text could not be extracted from the uploaded PDF.") from error

    if not pages or not any(text.strip() for text in pages):
        raise DocumentError(
            "No extractable text was found. Scanned PDFs need OCR before upload."
        )
    return pages
