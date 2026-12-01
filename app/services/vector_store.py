from dataclasses import dataclass

import faiss
import numpy as np
from numpy.typing import NDArray

from app.services.chunking import TextChunk


@dataclass(frozen=True)
class SearchResult:
    chunk: TextChunk
    score: float


@dataclass(frozen=True)
class IndexedDocument:
    filename: str
    page_count: int
    vector_store: "VectorStore"
    owner_id: str


class VectorStore:
    def __init__(self, index: faiss.Index, chunks: list[TextChunk]) -> None:
        self._index = index
        self._chunks = chunks

    @classmethod
    def from_embeddings(
        cls, chunks: list[TextChunk], embeddings: list[list[float]]
    ) -> "VectorStore":
        if not chunks or len(chunks) != len(embeddings):
            raise ValueError("Each non-empty chunk must have exactly one embedding.")
        vectors = np.asarray(embeddings, dtype=np.float32)
        if vectors.ndim != 2 or vectors.shape[0] != len(chunks):
            raise ValueError("Embeddings must be a two-dimensional, aligned matrix.")
        if not np.isfinite(vectors).all():
            raise ValueError("Embeddings contain non-finite values.")
        norms = np.linalg.norm(vectors, axis=1)
        if np.any(norms == 0):
            raise ValueError("Embeddings must not be zero vectors.")
        faiss.normalize_L2(vectors)
        index = faiss.IndexFlatIP(vectors.shape[1])
        index.add(vectors)
        return cls(index, chunks)

    def search(self, embedding: list[float], top_k: int) -> list[SearchResult]:
        query: NDArray[np.float32] = np.asarray([embedding], dtype=np.float32)
        if query.shape[1] != self._index.d:
            raise ValueError("Question embedding dimension does not match the index.")
        if not np.isfinite(query).all() or np.linalg.norm(query) == 0:
            raise ValueError("Question embedding must be finite and non-zero.")
        faiss.normalize_L2(query)
        scores, indices = self._index.search(query, min(top_k, len(self._chunks)))
        return [
            SearchResult(chunk=self._chunks[int(index)], score=float(score))
            for score, index in zip(scores[0], indices[0], strict=True)
            if index >= 0
        ]
