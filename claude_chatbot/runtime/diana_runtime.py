"""DianaRuntime — the single unified agent entrypoint (WS1.1).

Per the convergence spec, Diana's two architectures (the legacy
``CloudArchitectureAgent`` loop and the multi-agent Coordinator) collapse into
ONE runtime. This is the substrate for that: a single ``run()`` entrypoint
built on the raw Anthropic **Messages API**, reusing ``agent.py``'s
battle-tested tool loop. (We deliberately do **not** use the Claude Agent SDK,
which spawns the Node Claude Code CLI as a subprocess per run — a poor fit for
this concurrent FastAPI backend and the slim image.)

Rollout discipline (spec hard constraint): everything is gated behind
``DIANA_UNIFIED_RUNTIME``. Migrate one endpoint at a time and prove parity on
the eval set before retiring a legacy path.

Phase 1 increment: ``run()`` is a **parity-preserving delegate** over the
shared ``CloudArchitectureAgent`` — flag-on and flag-off exercise the identical
loop. Later workstreams move skill discovery (WS1.2), the unified tool registry
(WS1.4) and subagent fan-out into this class, and add streaming.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

_TRUE = {"1", "true", "yes", "on"}


def unified_runtime_enabled() -> bool:
    """True when the unified runtime should serve flag-gated endpoints."""
    return (os.getenv("DIANA_UNIFIED_RUNTIME") or "").strip().lower() in _TRUE


@dataclass
class RuntimeContext:
    """Per-turn context handed to the runtime."""

    session_id: Optional[str] = None
    history: List[Dict[str, Any]] = field(default_factory=list)
    force_web_search: bool = False
    cloud_provider: Optional[str] = None
    tenant_id: Optional[str] = None
    user_email: Optional[str] = None


@dataclass
class RuntimeResult:
    """Uniform result mirroring ``CloudArchitectureAgent.process_message``."""

    text: str
    used_web_search: bool = False
    steps: List[Dict[str, Any]] = field(default_factory=list)
    token_usage: Dict[str, Any] = field(default_factory=dict)
    # WS1.2 integration: the skill(s) this turn maps to (skill discovery
    # replacing the coordinator routing call). Informational for now — the
    # unified loop will use the matched skill's allowed-tools in WS1.4.
    skills: List[str] = field(default_factory=list)

    def as_legacy_tuple(self):
        """Return the legacy ``(text, used_web_search, steps, token_usage)`` tuple."""
        return self.text, self.used_web_search, self.steps, self.token_usage


class DianaRuntime:
    """One agent loop to rule them all (built incrementally)."""

    def __init__(self, agent: Any = None, skill_registry: Any = None):
        # ``agent`` is injected (the shared CloudArchitectureAgent singleton).
        # Tests pass a fake; production wires the singleton in core/runtime.py.
        self._agent = agent
        self._skill_registry = skill_registry

    @property
    def agent(self) -> Any:
        if self._agent is None:
            # Lazy fallback so the runtime is usable even if constructed bare.
            from core.runtime import agent as shared_agent

            self._agent = shared_agent
        return self._agent

    @property
    def skill_registry(self) -> Any:
        if self._skill_registry is None:
            from skills.loader import registry as default_skill_registry

            self._skill_registry = default_skill_registry
        return self._skill_registry

    def discover_skills(self, message: str) -> List[str]:
        """Skill(s) this turn maps to (skill discovery replacing routing)."""
        try:
            return self.skill_registry.discover(message)
        except Exception:  # noqa: BLE001 - discovery must never break a turn
            return []

    async def run(
        self,
        message: str,
        context: Optional[RuntimeContext] = None,
        *,
        stream: bool = False,
    ) -> RuntimeResult:
        """Execute one Diana turn.

        Currently delegates to the battle-tested ``process_message`` loop so
        flag-on output is identical to legacy (parity by construction).
        """
        ctx = context or RuntimeContext()
        if stream:
            raise NotImplementedError(
                "DianaRuntime streaming lands in a later workstream; call with stream=False."
            )
        text, used_web_search, steps, token_usage = await self.agent.process_message(
            message=message,
            chat_history=ctx.history,
            force_web_search=ctx.force_web_search,
            session_id=ctx.session_id,
            cloud_provider=ctx.cloud_provider,
        )
        return RuntimeResult(
            text=text,
            used_web_search=bool(used_web_search),
            steps=steps or [],
            token_usage=token_usage or {},
            skills=self.discover_skills(message),
        )
