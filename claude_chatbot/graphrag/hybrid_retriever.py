"""Hybrid (dense + sparse) retriever with RRF fusion (WS2.2).

Composes a dense vector retriever (anything exposing ``retrieve(query, top_k)``
returning the standard ``{text, score, metadata}`` dicts) with a
:class:`~graphrag.bm25_index.BM25Index`, fusing their results via Reciprocal
Rank Fusion. It returns the same result-dict shape as ``Neo4jVectorRetriever``,
so it is a drop-in replacement once the BM25 index is built from the corpus.

Gated by ``RETRIEVAL_HYBRID`` (default off): until it is enabled *and* a
corpus-backed BM25 index is wired into ``get_vector_retriever_from_env`` (a
stack-dependent step), the live retrieval path stays dense-only — no behaviour
change.
"""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional

from .bm25_index import BM25Index
from .fusion import DEFAULT_RRF_K, fuse_results


def retrieval_hybrid_enabled() -> bool:
    return (os.getenv("RETRIEVAL_HYBRID") or "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }


class HybridRetriever:
    """Dense + BM25 retrieval fused with RRF."""

    def __init__(
        self,
        dense: Any,
        bm25: Optional[BM25Index],
        *,
        rrf_k: int = DEFAULT_RRF_K,
        reranker: Any = None,
    ):
        self._dense = dense
        self._bm25 = bm25
        self._rrf_k = rrf_k
        self._reranker = reranker

    def retrieve(self, query: str, top_k: int = 6) -> List[Dict[str, Any]]:
        # Pull a WIDE candidate set (wider when a reranker will trim it down),
        # fuse the arms, then optionally rerank to the final top_k.
        candidate_k = (
            max(top_k * 8, 30) if self._reranker is not None else max(top_k * 3, top_k)
        )

        dense_results: List[Dict[str, Any]] = []
        if self._dense is not None:
            try:
                dense_results = self._dense.retrieve(query, top_k=candidate_k) or []
            except Exception:  # noqa: BLE001 - one arm failing must not kill retrieval
                dense_results = []

        sparse_results = (
            self._bm25.search(query, top_k=candidate_k) if self._bm25 else []
        )

        if dense_results and sparse_results:
            candidates = fuse_results(
                [dense_results, sparse_results], top_k=candidate_k, k=self._rrf_k
            )
        else:
            candidates = dense_results or sparse_results

        if self._reranker is not None and candidates:
            return self._reranker.rerank(query, candidates, top_k=top_k)
        return candidates[:top_k]

    def close(self) -> None:
        close = getattr(self._dense, "close", None)
        if callable(close):
            close()
