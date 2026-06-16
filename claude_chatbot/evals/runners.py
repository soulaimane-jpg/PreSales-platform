"""Suite runners — turn golden cases into :class:`SuiteResult` scorecards."""

from __future__ import annotations

import logging
import os
from typing import Any, List

from . import metrics
from .schema import CaseResult, RetrievalCase, RoutingCase, SuiteResult

logger = logging.getLogger("evals.runners")


# ---------------------------------------------------------------------------
# Routing — does the coordinator pick the right specialist(s)?
# ---------------------------------------------------------------------------


async def run_routing_suite(cases: List[RoutingCase]) -> SuiteResult:
    """Score routing accuracy.

    Deterministic by default: uses the heuristic keyword router so the
    baseline is free and reproducible in CI.  Set ``EVAL_ROUTING_USE_LLM=1``
    (with an API key present) to exercise the production LLM router instead.
    """
    if not cases:
        return SuiteResult(
            name="routing", skipped=True, skip_reason="no routing golden cases"
        )

    from agents.coordinator import Coordinator

    coordinator = Coordinator()
    catalog = coordinator.registry.catalog()
    use_llm = os.getenv("EVAL_ROUTING_USE_LLM") == "1" and bool(
        os.getenv("ANTHROPIC_API_KEY")
    )

    results: List[CaseResult] = []
    set_pairs: List[dict] = []
    for case in cases:
        if use_llm:
            decision = await coordinator._route(case.query, history=[])
        else:
            decision = coordinator._heuristic_route(case.query, catalog)
        predicted = list(decision.specialists)
        passed = metrics.routing_passed(case.expected, predicted, case.mode)
        set_pairs.append(metrics.set_scores(case.expected, predicted))
        results.append(
            CaseResult(
                id=case.id,
                query=case.query,
                expected=case.expected,
                predicted=predicted,
                passed=passed,
                detail=f"mode={case.mode} confidence={decision.confidence:.2f}",
            )
        )

    micro = metrics.aggregate_micro(set_pairs)
    return SuiteResult(
        name="routing",
        metrics={
            "accuracy": metrics.mean(1.0 if r.passed else 0.0 for r in results),
            "precision": micro["precision"],
            "recall": micro["recall"],
            "f1": micro["f1"],
            "n": float(len(results)),
            "router": 1.0 if use_llm else 0.0,  # 1=LLM, 0=heuristic
        },
        cases=results,
    )


# ---------------------------------------------------------------------------
# Skill discovery — does the skill registry pick the right skill(s)?
# (WS1.2 — replaces the coordinator routing call; deterministic trigger match.)
# ---------------------------------------------------------------------------


def run_skill_discovery_suite(cases: List[RoutingCase]) -> SuiteResult:
    """Score the SKILL.md registry's discovery against the golden routing set."""
    if not cases:
        return SuiteResult(
            name="skill_discovery", skipped=True, skip_reason="no routing golden cases"
        )
    try:
        from skills.loader import SkillRegistry

        registry = SkillRegistry()
    except Exception as exc:  # noqa: BLE001
        return SuiteResult(
            name="skill_discovery",
            skipped=True,
            skip_reason=f"skill registry unavailable: {exc}",
        )

    results: List[CaseResult] = []
    set_pairs: List[dict] = []
    for case in cases:
        predicted = registry.discover(case.query)
        passed = metrics.routing_passed(case.expected, predicted, case.mode)
        set_pairs.append(metrics.set_scores(case.expected, predicted))
        results.append(
            CaseResult(
                case.id,
                case.query,
                case.expected,
                predicted,
                passed,
                detail="skill discovery",
            )
        )
    micro = metrics.aggregate_micro(set_pairs)
    return SuiteResult(
        name="skill_discovery",
        metrics={
            "accuracy": metrics.mean(1.0 if r.passed else 0.0 for r in results),
            "precision": micro["precision"],
            "recall": micro["recall"],
            "f1": micro["f1"],
            "n": float(len(results)),
        },
        cases=results,
    )


# ---------------------------------------------------------------------------
# Retrieval — recall@k / failure-rate over a golden query set.
# ---------------------------------------------------------------------------


def _chunk_id(chunk: Any) -> str:
    """Best-effort stable id across possible retriever return shapes."""
    for attr in ("id", "chunk_id", "source", "source_id", "uri"):
        v = getattr(chunk, attr, None)
        if v:
            return str(v)
    if isinstance(chunk, dict):
        for key in ("id", "chunk_id", "source", "source_id", "uri"):
            if chunk.get(key):
                return str(chunk[key])
    return str(chunk)[:120]


def run_retrieval_suite(cases: List[RetrievalCase]) -> SuiteResult:
    """Score retrieval recall@k.  Skipped when no cases or no live retriever."""
    if not cases:
        return SuiteResult(
            name="retrieval", skipped=True, skip_reason="no retrieval golden cases"
        )

    try:
        from graphrag.retrieval import get_vector_retriever_from_env

        retriever = get_vector_retriever_from_env()
    except Exception as exc:  # noqa: BLE001
        return SuiteResult(
            name="retrieval",
            skipped=True,
            skip_reason=f"retriever import failed: {exc}",
        )

    if retriever is None:
        return SuiteResult(
            name="retrieval",
            skipped=True,
            skip_reason="no GraphRAG retriever configured",
        )

    results: List[CaseResult] = []
    recalls: List[float] = []
    failures = 0
    for case in cases:
        try:
            chunks = retriever.retrieve(case.query, top_k=case.k)
            ranked = [_chunk_id(c) for c in chunks]
        except Exception as exc:  # noqa: BLE001
            failures += 1
            results.append(
                CaseResult(
                    case.id,
                    case.query,
                    case.relevant,
                    [],
                    False,
                    detail=f"retrieve error: {exc}",
                )
            )
            continue
        recall = metrics.recall_at_k(case.relevant, ranked, case.k)
        recalls.append(recall)
        passed = recall >= 1.0
        if not passed:
            failures += 1
        results.append(
            CaseResult(
                case.id,
                case.query,
                case.relevant,
                ranked[: case.k],
                passed,
                detail=f"recall@{case.k}={recall:.2f}",
            )
        )

    n = len(cases)
    return SuiteResult(
        name="retrieval",
        metrics={
            "recall_at_k": metrics.mean(recalls),
            "failure_rate": (failures / n) if n else 0.0,
            "n": float(n),
        },
        cases=results,
    )
