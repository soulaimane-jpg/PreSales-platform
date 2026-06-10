from __future__ import annotations

import math
import random
from dataclasses import dataclass
from typing import Dict, List, Tuple

from neo4j import GraphDatabase

from .models import SimulationMetric, SimulationResult, WorldState, WorldStateEdge, WorldStateEntity


@dataclass
class Neo4jConn:
    uri: str
    username: str
    password: str


class WorldModelEngine:
    """Neo4j-backed world model geared for presales / solution-architect decision support.

    This engine intentionally focuses on:
    - scenario comparison
    - uncertainty quantification (Monte Carlo)
    - explicit assumptions

    It does NOT claim true causal identification; it produces explainable projections.
    """

    def __init__(self, conn: Neo4jConn):
        self._driver = GraphDatabase.driver(conn.uri, auth=(conn.username, conn.password))

    def close(self) -> None:
        self._driver.close()

    def build_state(self, query: str, max_entities: int = 25) -> WorldState:
        """Build a state snapshot by combining vector retrieval (Chunk) + nearby graph neighborhood."""
        # 1) Get top chunk matches (vector index), then expand to nearby entities via MENTIONS edges if present.
        cypher = """
        // Vector search over Chunk nodes
        CALL db.index.vector.queryNodes('chunk_embedding', 10, $embedding)
        YIELD node AS chunk, score
        WITH chunk, score
        OPTIONAL MATCH (chunk)-[:MENTIONS]->(e:Entity)
        WITH collect(DISTINCT e)[0..$max_entities] AS entities
        UNWIND entities AS e
        OPTIONAL MATCH (e)-[r]->(e2:Entity)
        WITH collect(DISTINCT e) AS es, collect(DISTINCT {type:type(r), from_id:e.id, to_id:e2.id, props:properties(r)}) AS rels
        RETURN es AS entities, rels AS rels
        """

        # We pass embedding from the caller (computed outside).
        # For now, we keep this pure and let API layer compute embedding.
        raise NotImplementedError("Embedding must be supplied by API layer")


def summarize_samples(samples: List[float]) -> Tuple[float, float, float]:
    if not samples:
        return 0.0, 0.0, 0.0
    xs = sorted(samples)
    def pct(p: float) -> float:
        idx = int((len(xs) - 1) * p)
        return float(xs[idx])
    return pct(0.1), pct(0.5), pct(0.9)


def monte_carlo_cost_projection(
    runs: int,
    horizon_days: int,
    base_monthly_cost: float,
    growth_mu: float,
    growth_sigma: float,
) -> List[float]:
    """Simple log-normal growth model to simulate cost at horizon."""
    horizon_months = max(1.0, horizon_days / 30.0)
    out: List[float] = []
    for _ in range(runs):
        # lognormal multiplier per month
        monthly_multiplier = math.exp(random.gauss(growth_mu, growth_sigma))
        cost = base_monthly_cost * (monthly_multiplier ** horizon_months)
        out.append(float(cost))
    return out


def build_metric(name: str, unit: str, samples: List[float]) -> SimulationMetric:
    p10, p50, p90 = summarize_samples(samples)
    return SimulationMetric(name=name, unit=unit, samples=samples, p10=p10, p50=p50, p90=p90)
