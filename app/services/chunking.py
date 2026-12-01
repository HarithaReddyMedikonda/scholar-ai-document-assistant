from dataclasses import dataclass


@dataclass(frozen=True)
class TextChunk:
    text: str
    page_number: int


def split_pages_into_chunks(
    pages: list[str], chunk_size: int, chunk_overlap: int
) -> list[TextChunk]:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than zero.")
    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError("chunk_overlap must be non-negative and smaller than chunk_size.")

    chunks: list[TextChunk] = []
    step = chunk_size - chunk_overlap
    for page_number, page_text in enumerate(pages, start=1):
        text = " ".join(page_text.split())
        start = 0
        while start < len(text):
            excerpt = text[start : start + chunk_size].strip()
            if excerpt:
                chunks.append(TextChunk(text=excerpt, page_number=page_number))
            if start + chunk_size >= len(text):
                break
            start += step
    return chunks
