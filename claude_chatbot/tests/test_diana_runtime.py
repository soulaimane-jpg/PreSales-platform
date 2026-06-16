"""WS1.1 — DianaRuntime seam tests (offline; uses a fake agent)."""

from __future__ import annotations

import pytest

from runtime.diana_runtime import (
    DianaRuntime,
    RuntimeContext,
    RuntimeResult,
    unified_runtime_enabled,
)


class _FakeAgent:
    """Stand-in for CloudArchitectureAgent.process_message (no LLM)."""

    def __init__(self):
        self.calls = []

    async def process_message(
        self,
        message=None,
        chat_history=None,
        force_web_search=False,
        session_id=None,
        cloud_provider=None,
    ):
        self.calls.append(
            {
                "message": message,
                "chat_history": chat_history,
                "force_web_search": force_web_search,
                "session_id": session_id,
                "cloud_provider": cloud_provider,
            }
        )
        return ("answer", True, [{"type": "tool"}], {"input": 10, "output": 5})


def test_flag_defaults_off_and_parses(monkeypatch):
    monkeypatch.delenv("DIANA_UNIFIED_RUNTIME", raising=False)
    assert unified_runtime_enabled() is False
    for truthy in ("1", "true", "YES", "on"):
        monkeypatch.setenv("DIANA_UNIFIED_RUNTIME", truthy)
        assert unified_runtime_enabled() is True
    monkeypatch.setenv("DIANA_UNIFIED_RUNTIME", "off")
    assert unified_runtime_enabled() is False


@pytest.mark.asyncio
async def test_run_delegates_and_maps_result():
    fake = _FakeAgent()
    runtime = DianaRuntime(agent=fake)
    result = await runtime.run(
        "hello",
        RuntimeContext(
            session_id="s1",
            history=[{"role": "user", "content": "hi"}],
            force_web_search=True,
            cloud_provider="gcp",
        ),
    )
    assert isinstance(result, RuntimeResult)
    assert result.text == "answer"
    assert result.used_web_search is True
    assert result.steps == [{"type": "tool"}]
    assert result.token_usage == {"input": 10, "output": 5}
    assert result.as_legacy_tuple() == (
        "answer",
        True,
        [{"type": "tool"}],
        {"input": 10, "output": 5},
    )

    call = fake.calls[0]
    assert call["message"] == "hello"
    assert call["session_id"] == "s1"
    assert call["force_web_search"] is True
    assert call["cloud_provider"] == "gcp"


@pytest.mark.asyncio
async def test_streaming_not_yet_supported():
    runtime = DianaRuntime(agent=_FakeAgent())
    with pytest.raises(NotImplementedError):
        await runtime.run("hi", stream=True)


@pytest.mark.asyncio
async def test_runtime_is_skill_aware():
    # Uses the real (offline) SkillRegistry; the answer still comes from the
    # delegated loop (parity preserved), with the matched skill recorded.
    runtime = DianaRuntime(agent=_FakeAgent())
    result = await runtime.run("Why is our GKE pod CPU spiking?")
    assert "sre" in result.skills
    assert result.text == "answer"
    # out-of-scope → no skill recorded
    result2 = await runtime.run("hello there")
    assert result2.skills == []
