"""Solutions Architect specialist — Design routed through the unified runtime.

WS1.3 / B4: this no longer bridges to ``CloudArchitectureAgent.process_message``
(the legacy second brain). Design work is now served by the single
:class:`runtime.diana_runtime.DianaRuntime` — its native Messages-API loop owns
canvas actions, RFP analysis, architecture-state read/write and cloud-provider
awareness. This class remains only as the **coordinator-compat shim** so the
multi-agent Coordinator can still dispatch design turns; it carries no
``from agent import CloudArchitectureAgent`` import. The ``solutions_architect``
id is kept stable for routing/eval parity.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional, Sequence

from ..base import Specialist, SpecialistContext, SpecialistResponse, Tool

logger = logging.getLogger("agents.specialists.solutions_architect")


class SolutionsArchitectSpecialist(Specialist):
    id = "solutions_architect"
    title = "Diana — Solutions Architect"
    description = "Design and reason about target-state cloud architectures."
    capabilities = (
        "architecture",
        "design",
        "diagram",
        "blueprint",
        "migration",
        "well-architected",
        "review",
        "what-if",
        "designer",
        "canvas",
    )
    category = "design"

    def __init__(
        self,
        tools: Optional[Sequence[Tool]] = None,
        settings: Optional[Any] = None,
    ):
        super().__init__(tools=tools, settings=settings)
        self._runtime = None
        self._runtime_init_error: Optional[str] = None

    # ------------------------------------------------------------------

    def _get_runtime(self):
        """Lazily resolve the shared unified DianaRuntime (no legacy bridge)."""
        if self._runtime is not None or self._runtime_init_error is not None:
            return self._runtime
        try:
            from core.runtime import diana_runtime

            self._runtime = diana_runtime
        except Exception as exc:  # pragma: no cover - import-time defensive
            self._runtime_init_error = f"failed to resolve DianaRuntime: {exc}"
            logger.exception("DianaRuntime resolution failed")
        return self._runtime

    # ------------------------------------------------------------------

    async def run(self, context: SpecialistContext) -> SpecialistResponse:
        started = time.perf_counter()
        await context.emit(
            "specialist.started",
            {"run_id": context.run_id, "specialist_id": self.id, "title": self.title},
        )

        runtime = self._get_runtime()
        if runtime is None:
            return SpecialistResponse(
                specialist_id=self.id,
                text=f"_({self.title} unavailable — {self._runtime_init_error})_",
                status="error",
                started_at=started,
                completed_at=time.perf_counter(),
                error=self._runtime_init_error,
            )

        history: List[Dict[str, Any]] = []
        for h in context.history[-12:]:
            role = h.get("role")
            content = h.get("content")
            if role in {"user", "assistant"} and isinstance(content, str):
                history.append({"role": role, "content": content})

        from runtime.diana_runtime import RuntimeContext

        try:
            result = await runtime.run(
                context.message,
                RuntimeContext(
                    session_id=context.metadata.get("session_id"),
                    history=history,
                    force_web_search=False,
                    cloud_provider=context.metadata.get("cloud_provider"),
                    tenant_id=context.tenant_id,
                    user_email=context.user_email,
                ),
            )
        except Exception as exc:
            logger.exception("DianaRuntime.run failed")
            return SpecialistResponse(
                specialist_id=self.id,
                text=f"_(Solutions Architect failed: {exc})_",
                status="error",
                started_at=started,
                completed_at=time.perf_counter(),
                error=str(exc),
            )

        final_text = result.text
        used_web_search = bool(result.used_web_search)
        token_usage = result.token_usage or {}

        tools_used: List[Dict[str, Any]] = []
        if used_web_search:
            tools_used.append(
                {
                    "tool": "perplexity_search",
                    "input": {},
                    "status": "ok",
                    "latency_ms": 0,
                    "mock": False,
                }
            )

        for t in tools_used:
            await context.emit(
                "specialist.tool",
                {
                    "run_id": context.run_id,
                    "specialist_id": self.id,
                    "tool": t["tool"],
                    "input": t["input"],
                    "status": t["status"],
                    "latency_ms": t["latency_ms"],
                    "mock": t["mock"],
                },
            )

        completed = time.perf_counter()
        await context.emit(
            "specialist.delta",
            {"run_id": context.run_id, "specialist_id": self.id, "text": final_text},
        )
        response = SpecialistResponse(
            specialist_id=self.id,
            text=final_text or "_(Diana produced no response.)_",
            status="complete" if final_text else "error",
            tools_used=tools_used,
            tokens={
                "input": int((token_usage or {}).get("input", 0) or 0),
                "output": int((token_usage or {}).get("output", 0) or 0),
            },
            started_at=started,
            completed_at=completed,
        )
        await context.emit(
            "specialist.complete",
            {
                "run_id": context.run_id,
                "specialist_id": self.id,
                "text": response.text,
                "tokens": response.tokens,
                "tools_used": tools_used,
                "duration_ms": response.duration_ms,
            },
        )
        return response
