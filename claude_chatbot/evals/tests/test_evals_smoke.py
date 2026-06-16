"""Smoke + unit tests for the eval harness (WS0.4).

These run fully offline (the heuristic router, no API key) and guarantee the
gate itself can't silently break.
"""

from __future__ import annotations

import pytest

from evals import metrics
from evals.runners import run_retrieval_suite, run_routing_suite
from evals.schema import ScoreCard, load_routing_cases

# --- metric unit tests -----------------------------------------------------


def test_set_scores_perfect_and_empty():
    assert metrics.set_scores(["a"], ["a"]) == {
        "precision": 1.0,
        "recall": 1.0,
        "f1": 1.0,
    }
    assert metrics.set_scores([], []) == {"precision": 1.0, "recall": 1.0, "f1": 1.0}


def test_routing_passed_subset_and_out_of_scope():
    assert metrics.routing_passed(["finops"], ["finops", "sre"], "subset") is True
    assert metrics.routing_passed(["finops"], ["sre"], "subset") is False
    # exact mode is strict
    assert metrics.routing_passed(["finops"], ["finops", "sre"], "exact") is False
    # out-of-scope: empty expected requires empty prediction
    assert metrics.routing_passed([], [], "subset") is True
    assert metrics.routing_passed([], ["finops"], "subset") is False


def test_recall_at_k():
    assert metrics.recall_at_k(["x", "y"], ["x", "z", "y"], 2) == 0.5
    assert metrics.recall_at_k(["x", "y"], ["x", "z", "y"], 3) == 1.0
    assert metrics.recall_at_k([], ["anything"], 1) == 1.0


# --- routing suite (offline, deterministic heuristic router) ---------------


@pytest.mark.asyncio
async def test_routing_suite_runs_and_scores_well():
    cases = load_routing_cases()
    assert len(cases) >= 10, "golden routing set should be non-trivial"

    suite = await run_routing_suite(cases)
    assert not suite.skipped
    assert suite.metrics["n"] == float(len(cases))
    # heuristic router is deterministic; it should pass the strong majority of
    # the curated canonical cases.
    assert suite.metrics["accuracy"] >= 0.8, suite.to_dict()

    # The two canonical single-domain anchors must always route correctly.
    by_id = {c.id: c for c in suite.cases}
    assert by_id["sre-cpu"].passed
    assert by_id["finops-spend"].passed
    # Out-of-scope must yield no specialists.
    assert by_id["oos-joke"].passed


def test_retrieval_suite_skips_without_corpus():
    # No active golden cases yet -> the suite reports skipped, never errors.
    suite = run_retrieval_suite([])
    assert suite.skipped is True


def test_scorecard_flattens_metrics():
    card = ScoreCard(suites=[])
    assert card.flat_metrics() == {}
