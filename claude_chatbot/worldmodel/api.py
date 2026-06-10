from __future__ import annotations

import os
import uuid
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException

from cache import cache, generate_principal_cache_key
from auth import require_auth_user
from graphrag.embeddings_jina import get_jina_client_from_env
from neo4j import GraphDatabase

from .engine import build_metric, monte_carlo_cost_projection
from .models import SimulationRequest, SimulationResponse, SimulationResult, WorldState, WorldStateEdge, WorldStateEntity, WorldStateRequest

router = APIRouter(prefix="/api/worldmodel", tags=["worldmodel"])


def _neo4j_driver():
    uri = os.getenv("NEO4J_URI")
    username = os.getenv("NEO4J_USERNAME")
    password = os.getenv("NEO4J_PASSWORD")
    if not uri or not username or not password:
        return None
    return GraphDatabase.driver(uri, auth=(username, password))


@router.get("/health")
async def health(_: Dict = Depends(require_auth_user)):
    return {"ok": True}


@router.post("/state", response_model=WorldState)
async def state(req: WorldStateRequest, user: Dict = Depends(require_auth_user)):
    ttl = int(os.getenv("WORLDMODEL_STATE_CACHE_TTL_SECONDS") or "300")
    cache_key = generate_principal_cache_key(
        user,
        "worldmodel:state",
        {
            "query": req.query,
            "max_entities": req.max_entities,
            "platform": req.platform,
        },
    )

    cached = cache.get(cache_key)
    if cached is not None:
        return cached

    jina = get_jina_client_from_env()
    if jina is None:
        raise HTTPException(status_code=400, detail="JINA_API_KEY not configured")

    drv = _neo4j_driver()
    if drv is None:
        raise HTTPException(status_code=400, detail="Neo4j not configured")

    embedding = jina.embed_query(req.query)

    cypher = """
    CALL db.index.vector.queryNodes('chunk_embedding', 10, $embedding)
    YIELD node AS chunk, score
    WITH chunk
    OPTIONAL MATCH (chunk)-[:MENTIONS]->(e:Entity)
    WITH collect(DISTINCT e)[0..$max_entities] AS entities
    UNWIND entities AS e
    OPTIONAL MATCH (e)-[r]->(e2:Entity)
    WHERE e2 IS NOT NULL
    RETURN collect(DISTINCT e) AS entities,
           collect(DISTINCT {type:type(r), from_id:e.id, to_id:e2.id, props:properties(r)}) AS rels
    """

    with drv.session() as s:
        rec = s.run(cypher, embedding=embedding, max_entities=req.max_entities).single()
        if not rec:
            result = WorldState(query=req.query, entities=[], edges=[], notes=["No matches"])
            cache.set(cache_key, result.model_dump(mode="json"), ttl)
            return result

        entities = []
        for n in rec["entities"] or []:
            props = dict(n)
            entities.append(
                WorldStateEntity(
                    id=str(props.get("id")),
                    type=str(props.get("type") or "Entity"),
                    name=str(props.get("name") or props.get("id")),
                    properties={k: v for k, v in props.items() if k not in {"id", "type", "name"}},
                )
            )

        edges = []
        for r in rec["rels"] or []:
            if not r:
                continue
            edges.append(
                WorldStateEdge(
                    type=str(r.get("type") or "RELATED"),
                    from_id=str(r.get("from_id") or ""),
                    to_id=str(r.get("to_id") or ""),
                    properties=dict(r.get("props") or {}),
                )
            )

        result = WorldState(query=req.query, entities=entities, edges=edges, notes=[])
        cache.set(cache_key, result.model_dump(mode="json"), ttl)
        return result


@router.post("/simulate", response_model=SimulationResponse)
async def simulate(req: SimulationRequest, _: Dict = Depends(require_auth_user)):
    # This is the beginning of the World Model. We will extend it with more presales metrics
    # (win probability, risk, compliance blockers, migration effort) as the graph becomes richer.
    request_id = uuid.uuid4().hex

    # Defaults can be overridden per scenario
    base_monthly_cost = 5000.0
    growth_mu = 0.03
    growth_sigma = 0.15

    results = []
    for scenario in req.scenarios:
        assumptions = scenario.assumptions or {}
        bmc = float(assumptions.get("base_monthly_cost", base_monthly_cost))
        mu = float(assumptions.get("growth_mu", growth_mu))
        sigma = float(assumptions.get("growth_sigma", growth_sigma))

        samples = monte_carlo_cost_projection(
            runs=req.runs,
            horizon_days=req.horizon_days,
            base_monthly_cost=bmc,
            growth_mu=mu,
            growth_sigma=sigma,
        )

        metric = build_metric("monthly_cost_at_horizon", "USD/month", samples)
        narrative = (
            f"Scenario '{scenario.name}' projected monthly cost at {req.horizon_days} days. "
            f"P50={metric.p50:.2f} {metric.unit} (P10={metric.p10:.2f}, P90={metric.p90:.2f}). "
            f"Assumptions: base_monthly_cost={bmc}, growth_mu={mu}, growth_sigma={sigma}."
        )
        results.append(SimulationResult(scenario=scenario.name, metrics=[metric], narrative=narrative))

    return SimulationResponse(
        request_id=request_id,
        query=req.query,
        results=results,
        trace={"runs": req.runs, "horizon_days": req.horizon_days},
    )
