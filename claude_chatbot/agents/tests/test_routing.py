"""Routing tests — exercise the heuristic router (no LLM key)."""

import pytest

from agents.coordinator import Coordinator


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "message,expected",
    [
        ("Why is our GKE pod CPU spiking?", {"sre"}),
        ("What did we spend on BigQuery last month?", {"finops"}),
        ("Is the load balancer dropping TLS sessions?", {"network"}),
        ("Are there any over-privileged IAM bindings?", {"security"}),
        ("How do I evidence SOC 2 CC6.1?", {"compliance"}),
        ("How do I bootstrap a new service from the golden path?", {"platform_eng"}),
        (
            "Design a multi-region architecture for our checkout flow",
            {"solutions_architect"},
        ),
    ],
)
async def test_heuristic_router_picks_right_domain(message, expected):
    c = Coordinator()
    decision = await c._route(message, history=[])
    assert expected.issubset(
        set(decision.specialists)
    ), f"{message!r} -> {decision.specialists}, wanted ≥ {expected}"


@pytest.mark.asyncio
async def test_heuristic_router_empty_message_returns_empty():
    c = Coordinator()
    decision = await c._route("Hello there friend", history=[])
    assert decision.specialists == []


@pytest.mark.asyncio
async def test_heuristic_router_cross_domain_question_picks_multiple():
    c = Coordinator()
    decision = await c._route(
        "Our load balancer is dropping connections and it's making our cloud bill spike",
        history=[],
    )
    sids = set(decision.specialists)
    # Should hit at least two domains.
    assert len(sids & {"finops", "network", "sre"}) >= 2
