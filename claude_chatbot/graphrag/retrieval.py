from __future__ import annotations

import os
from typing import Optional

from .embeddings_jina import get_jina_client_from_env
from .qdrant_store import QdrantVectorRetriever, get_qdrant_client_from_env

# Backwards-compatible alias: call sites historically imported the retriever
# class from this module. The implementation now lives in ``qdrant_store`` and
# is backed by Qdrant (Neo4j vector index removed).
VectorRetriever = QdrantVectorRetriever

_RETRIEVER: Optional[QdrantVectorRetriever] = None


def get_vector_retriever_from_env() -> Optional[QdrantVectorRetriever]:
    """Return a Qdrant-backed retriever when QDRANT_URL + JINA_API_KEY are set.

    Returns ``None`` (RAG disabled) if either Qdrant or Jina is unconfigured,
    mirroring the previous best-effort behaviour so callers degrade gracefully.
    """
    global _RETRIEVER
    if _RETRIEVER is not None:
        return _RETRIEVER

    client = get_qdrant_client_from_env()
    if client is None:
        return None

    jina = get_jina_client_from_env()
    if jina is None:
        return None

    try:
        dim = int(getattr(jina, "dimensions", 2048))
    except Exception:
        dim = 2048

    collection = (os.getenv("QDRANT_COLLECTION") or "chunk_embedding").strip()
    try:
        _RETRIEVER = QdrantVectorRetriever(
            client=client, collection=collection, embedding_dim=dim
        )
    except Exception:
        _RETRIEVER = None
    return _RETRIEVER
