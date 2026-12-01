import pytest

from app.services.chunking import split_pages_into_chunks


def test_chunks_overlap_and_keep_original_page_numbers() -> None:
    chunks = split_pages_into_chunks(["abcdefghij", "klmnop"], chunk_size=6, chunk_overlap=2)

    assert [chunk.text for chunk in chunks] == ["abcdef", "efghij", "klmnop"]
    assert [chunk.page_number for chunk in chunks] == [1, 1, 2]


def test_blank_pages_do_not_create_chunks() -> None:
    assert split_pages_into_chunks(["  \n", "paper text"], 10, 2)[0].page_number == 2


@pytest.mark.parametrize(
    ("chunk_size", "overlap"),
    [(0, 0), (5, -1), (5, 5)],
)
def test_invalid_chunk_settings_are_rejected(chunk_size: int, overlap: int) -> None:
    with pytest.raises(ValueError):
        split_pages_into_chunks(["text"], chunk_size, overlap)
