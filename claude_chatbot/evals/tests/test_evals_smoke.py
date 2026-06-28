"""Smoke + unit tests for the eval harness (WS0.4).

These run fully offline (the heuristic router, no API key) and guarantee the
gate itself can't silently break.
"""

from __future__ import annotations

import pytest

from evals import metrics
from evals.runners import (
    run_judge_suite,
    run_retrieval_suite,
    run_routing_suite,
    run_terraform_suite,
)
from evals.schema import (
    ScoreCard,
    load_judge_cases,
    load_routing_cases,
    load_terraform_cases,
)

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


# --- judge suite (opt-in, offline-safe) ------------------------------------


def test_judge_suite_skips_when_no_cases():
    assert run_judge_suite([]).skipped is True


def test_judge_suite_is_opt_in(monkeypatch):
    # Even with golden cases, the judge stays skipped unless explicitly armed —
    # this keeps the default CI run free, deterministic, and offline.
    monkeypatch.delenv("EVAL_RUN_JUDGE", raising=False)
    cases = load_judge_cases()
    assert len(cases) >= 5, "golden judge set should be non-trivial"
    suite = run_judge_suite(cases)
    assert suite.skipped is True
    assert "opt-in" in suite.skip_reason


def test_judge_suite_skips_without_key(monkeypatch):
    # Armed but no API key -> skipped (never raises, never calls the network).
    monkeypatch.setenv("EVAL_RUN_JUDGE", "1")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    suite = run_judge_suite(load_judge_cases())
    assert suite.skipped is True


def test_judge_dataset_is_well_formed():
    for c in load_judge_cases():
        assert c.id and c.question and c.answer and c.rubric


def test_judge_suite_scores_when_armed(monkeypatch):
    # Exercise the armed scoring path with a stubbed judge — no network call,
    # fully deterministic — so the metric math is covered offline.
    import evals.judge as judge_mod

    monkeypatch.setenv("EVAL_RUN_JUDGE", "1")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(judge_mod, "judge_available", lambda: True)
    monkeypatch.setattr(judge_mod, "judge_answer", lambda q, a, r: 0.9)

    suite = run_judge_suite(load_judge_cases())
    assert not suite.skipped
    assert suite.metrics["n"] >= 5
    assert suite.metrics["quality"] == pytest.approx(0.9)
    assert suite.metrics["pass_rate"] == 1.0
    assert suite.metrics["failure_rate"] == 0.0
    assert all(c.passed for c in suite.cases)


def test_judge_suite_counts_transport_failures(monkeypatch):
    # A judge that returns None (transport error) must degrade gracefully:
    # the case fails and failure_rate reflects it — never raises.
    import evals.judge as judge_mod

    monkeypatch.setenv("EVAL_RUN_JUDGE", "1")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(judge_mod, "judge_available", lambda: True)
    monkeypatch.setattr(judge_mod, "judge_answer", lambda q, a, r: None)

    suite = run_judge_suite(load_judge_cases())
    assert not suite.skipped
    assert suite.metrics["failure_rate"] == 1.0
    assert suite.metrics["pass_rate"] == 0.0


def test_scorecard_flattens_metrics():
    card = ScoreCard(suites=[])
    assert card.flat_metrics() == {}


# --- terraform suite (Epic G / I1 — offline, deterministic) ----------------


def test_terraform_suite_skips_without_cases():
    suite = run_terraform_suite([])
    assert suite.skipped is True


def test_terraform_dataset_is_well_formed():
    cases = load_terraform_cases()
    assert len(cases) >= 6, "golden terraform set should be non-trivial"
    for c in cases:
        assert c.id and c.services and c.expected_resources
        assert c.provider in {"gcp", "aws", "azure"}


def test_terraform_suite_scores_valid_and_covers_resources():
    # Exercises the real G1 generator + G2 validator over every golden World
    # Model fixture — all must render to structurally valid HCL containing the
    # expected resource types, fully offline and deterministic.
    suite = run_terraform_suite(load_terraform_cases())
    assert not suite.skipped
    assert suite.metrics["n"] >= 6
    assert suite.metrics["valid_rate"] == 1.0, suite.to_dict()
    assert suite.metrics["resource_coverage"] == 1.0, suite.to_dict()
    assert suite.metrics["pass_rate"] == 1.0, suite.to_dict()
    assert suite.metrics["failure_rate"] == 0.0
    assert all(c.passed for c in suite.cases)


def test_terraform_suite_handles_discovery_suffix_and_unmapped_stub():
    by_id = {c.id: c for c in run_terraform_suite(load_terraform_cases()).cases}
    # discovery key convention (no explicit serviceKey) resolves by suffix-strip
    assert by_id["gcp-discovery-suffix"].passed
    # an unmapped key still yields valid HCL (the mapped resource is covered)
    assert by_id["gcp-unmapped-stub"].passed
