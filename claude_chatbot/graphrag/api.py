from __future__ import annotations

import os
import uuid
from datetime import datetime
from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException

from cache import cache, generate_principal_cache_key, invalidate_tenant_cache
from auth import require_auth_user
from .chunking import chunk_text
from .embeddings_jina import get_jina_client_from_env
from .extraction import extract_entities_and_relationships
from .models import (
    ApproveProposalRequest,
    IngestTextRequest,
    IngestProposal,
    RejectProposalRequest,
    RetrievalRequest,
    RetrievalResult,
    TextChunk,
)
from .networkx_store import NetworkXGraphStore
from .neo4j_store import Neo4jGraphStore
from .retrieval import get_vector_retriever_from_env

router = APIRouter(prefix="/api/graphrag", tags=["graphrag"])

_PROPOSALS: Dict[str, IngestProposal] = {}

_GRAPH_STORE = None


def _get_graph_store():
    global _GRAPH_STORE
    if _GRAPH_STORE is not None:
        return _GRAPH_STORE
    uri = os.getenv("NEO4J_URI")
    username = os.getenv("NEO4J_USERNAME")
    password = os.getenv("NEO4J_PASSWORD")
    if uri and username and password:
        _GRAPH_STORE = Neo4jGraphStore(uri=uri, username=username, password=password)
        return _GRAPH_STORE
    _GRAPH_STORE = NetworkXGraphStore()
    return _GRAPH_STORE


@router.get("/health")
async def health(_: Dict = Depends(require_auth_user)):
    return {"ok": True, "timestamp": datetime.utcnow().isoformat()}


@router.post("/query", response_model=RetrievalResult)
async def query(req: RetrievalRequest, user: Dict = Depends(require_auth_user)):
    ttl = int(os.getenv("GRAPHRAG_QUERY_CACHE_TTL_SECONDS") or "300")
    cache_key = generate_principal_cache_key(
        user,
        "graphrag:query",
        {
            "query": req.query,
            "mode": req.mode,
            "top_k": req.top_k,
            "platform": req.platform,
        },
    )

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    trace: Dict[str, object] = {"mode": req.mode, "top_k": req.top_k}

    retriever = get_vector_retriever_from_env()
    vector_chunks: list[TextChunk] = []
    if req.mode in ("vector", "hybrid") and retriever is not None:
        raw = retriever.retrieve(req.query, top_k=req.top_k)
        vector_chunks = [
            TextChunk(
                id=str((c.get("metadata") or {}).get("chunk_id") or ""),
                text=str(c.get("text") or ""),
                source=str((c.get("metadata") or {}).get("source") or "unknown"),
                page=(c.get("metadata") or {}).get("page"),
                score=float(c.get("score") or 0.0),
            )
            for c in raw
        ]
        trace["vector_used"] = True
    else:
        trace["vector_used"] = False

    graph = _get_graph_store()
    entities = []
    paths = []
    if req.mode in ("graph", "hybrid"):
        # If we have vector chunks, expand to mentioned entities directly in Neo4j via MENTIONS
        if isinstance(graph, Neo4jGraphStore) and vector_chunks:
            ids = [c.id for c in vector_chunks if c.id]
            cypher = """
            UNWIND $chunk_ids AS cid
            MATCH (c:Chunk {id: cid})-[:MENTIONS]->(e:Entity)
            RETURN DISTINCT e
            LIMIT $limit
            """
            with graph._driver.session() as s:  # noqa: SLF001
                res = s.run(cypher, chunk_ids=ids, limit=req.top_k)
                entities = [graph._row_to_entity(r["e"]) for r in res]  # noqa: SLF001
        else:
            entities = graph.search_entities(req.query, limit=req.top_k)

        trace["graph_entities"] = len(entities)
        if len(entities) >= 2:
            paths = graph.paths_between(entities[0].id, entities[1].id, max_hops=3, limit=3)
            trace["graph_paths"] = len(paths)

    fused_parts = []
    if vector_chunks:
        fused_parts.append("\n\n".join([c.text for c in vector_chunks[: req.top_k]]))
    if entities:
        fused_parts.append("\n".join([f"[ENTITY] {e.type}: {e.name}" for e in entities[: req.top_k]]))

    fused_context = "\n\n".join([p for p in fused_parts if p]).strip()

    result = RetrievalResult(
        query=req.query,
        mode=req.mode,
        vector_chunks=vector_chunks,
        entities=entities,
        paths=paths,
        fused_context=fused_context,
        trace=trace,
    )

    cache.set(cache_key, result.model_dump(mode="json"), ttl)
    return result


@router.post("/ingest/text", response_model=IngestProposal)
async def ingest_text(req: IngestTextRequest, user: Dict = Depends(require_auth_user)):
    proposal_id = uuid.uuid4().hex

    # 1) Chunk + embed
    jina = get_jina_client_from_env()
    if jina is None:
        raise HTTPException(status_code=400, detail="JINA_API_KEY not configured")

    parts = chunk_text(req.text)
    embeddings = jina.embed_passages(parts) if parts else []

    chunks: list[TextChunk] = []
    for i, text in enumerate(parts):
        cid = f"chunk_{proposal_id}_{i}"
        emb = embeddings[i] if i < len(embeddings) else None
        chunks.append(TextChunk(id=cid, text=text, source=req.source, page=None, embedding=emb))

    # 2) Extract entities/relationships with Claude
    extraction = extract_entities_and_relationships(req.text, source=req.source)

    proposal = IngestProposal(
        proposal_id=proposal_id,
        entities=extraction.entities,
        relationships=extraction.relationships,
        chunks=chunks,
        confidence=extraction.confidence,
        created_at=datetime.utcnow(),
        source=req.source,
        status="pending",
    )

    _PROPOSALS[proposal_id] = proposal
    return proposal


@router.post("/proposals/{proposal_id}/approve")
async def approve_proposal(proposal_id: str, _: ApproveProposalRequest, user: Dict = Depends(require_auth_user)):
    p = _PROPOSALS.get(proposal_id)
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    graph = _get_graph_store()
    if not isinstance(graph, Neo4jGraphStore):
        raise HTTPException(status_code=400, detail="Neo4j not configured")

    # Upsert entities/relationships
    graph.upsert_entities(p.entities)
    graph.upsert_relationships(p.relationships)

    # Upsert chunks + link mentions
    cypher_chunks = """
    UNWIND $rows AS row
    MERGE (c:Chunk {id: row.id})
    SET c.text = row.text,
        c.source = row.source,
        c.page = row.page,
        c.embedding = row.embedding
    RETURN count(c) AS updated
    """
    cypher_mentions = """
    UNWIND $chunk_ids AS cid
    MATCH (c:Chunk {id: cid})
    UNWIND $entity_ids AS eid
    MATCH (e:Entity {id: eid})
    MERGE (c)-[:MENTIONS]->(e)
    RETURN count(*) AS linked
    """

    chunk_rows = [
        {
            "id": ch.id,
            "text": ch.text,
            "source": ch.source,
            "page": ch.page,
            "embedding": ch.embedding,
        }
        for ch in (p.chunks or [])
        if ch.embedding is not None
    ]

    with graph._driver.session() as s:  # noqa: SLF001
        if chunk_rows:
            s.run(cypher_chunks, rows=chunk_rows)
            s.run(
                cypher_mentions,
                chunk_ids=[r["id"] for r in chunk_rows],
                entity_ids=[e.id for e in p.entities],
            )

    invalidate_tenant_cache(user, "graphrag:query")
    invalidate_tenant_cache(user, "worldmodel:state")

    p.status = "approved"
    _PROPOSALS[proposal_id] = p
    return {"success": True, "proposal": p}


@router.post("/proposals/{proposal_id}/reject")
async def reject_proposal(proposal_id: str, _: RejectProposalRequest, __: Dict = Depends(require_auth_user)):
    p = _PROPOSALS.get(proposal_id)
    if not p:
        raise HTTPException(status_code=404, detail="Proposal not found")
    p.status = "rejected"
    _PROPOSALS[proposal_id] = p
    return {"success": True, "proposal": p}
