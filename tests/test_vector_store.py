import pytest

from app.services.chunking import TextChunk
from app.services.vector_store import VectorStore


def test_search_returns_most_similar_chunks_first() -> None:
    chunks = [
        TextChunk("research methods", 1),
        TextChunk("climate results", 2),
    ]
    store = VectorStore.from_embeddings(chunks, [[1, 0], [0, 1]])

    results = store.search([0.9, 0.1], top_k=2)

    assert results[0].chunk == chunks[0]
    assert results[0].score > results[1].score


def test_mismatched_embedding_count_is_rejected() -> None:
    with pytest.raises(ValueError, match="exactly one embedding"):
        VectorStore.from_embeddings([TextChunk("only chunk", 1)], [])
