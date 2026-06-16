"""End-to-end coordinator tests (no LLM key, all offline)."""

import pytest

from agents.coordinator import Coordinator
from agents.streaming import (
    EVENT_ROUTE_DECISION,
    EVENT_RUN_COMPLETE,
    EVENT_SYNTHESIS_COMPLETE,
    StreamBus,
)


@pytest.mark.asyncio
async def test_full_run_offline_streams_expected_events():
    c = Coordinator()
    bus = StreamBus()
    seen: list[str] = []

    async def consume():
        async for chunk in bus.stream():
            for line in chunk.splitlines():
                if line.startswith("event: "):
                    seen.append(line[len("event: ") :].strip())

    import asyncio

    consumer = asyncio.create_task(consume())
    run = await c.run_streaming(
        bus,
        message="Why is our cloud SQL costing so much and is latency rising?",
        tenant_id="t-1",
        user_email="user@example.com",
    )
    await consumer

    assert run.status == "complete"
    assert EVENT_ROUTE_DECISION in seen
    assert EVENT_RUN_COMPLETE in seen
    # With multiple specialists, synthesis.complete must be emitted.
    if len(run.specialist_responses) >= 2:
        assert EVENT_SYNTHESIS_COMPLETE in seen


@pytest.mark.asyncio
async def test_forced_solutions_architect_route_skips_router():
    c = Coordinator()
    run = await c.run(
        "Anything",
        tenant_id="t-1",
        force_specialists=["solutions_architect"],
    )
    assert run.decision.forced is True
    assert run.decision.specialists == ["solutions_architect"]


@pytest.mark.asyncio
async def test_out_of_scope_returns_clarification_text():
    c = Coordinator()
    run = await c.run("Tell me a joke", tenant_id="t-1")
    # Heuristic router returns no specialists → coordinator emits a polite
    # "I'm not sure which area this falls under" answer.
    assert run.decision.specialists == []
    assert (
        "not sure" in run.synthesized_text.lower()
        or "could you tell me" in run.synthesized_text.lower()
    )
