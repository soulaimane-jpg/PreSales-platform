"""Solutions Architect specialist — thin adapter over Diana's existing agent.

Diana's existing tool loop (in ``agent.py``) is intentionally **not**
rewritten — it powers the Designer canvas, RFP analysis, voice and the
Chrome extension byte-identically.  This adapter just wraps it so the
multi-agent Coordinator can dispatch to it like any other specialist.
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
        self._diana_agent = None
        self._diana_init_error: Optional[str] = None

    # ------------------------------------------------------------------

    def _get_diana(self):
        if self._diana_agent is not None or self._diana_init_error is not None:
            return self._diana_agent
        try:
            from agent import CloudArchitectureAgent
        except Exception as exc:  # pragma: no cover - import-time defensive
            self._diana_init_error = f"failed to import CloudArchitectureAgent: {exc}"
            logger.exception("Diana import failed")
            return None
        try:
            self._diana_agent = CloudArchitectureAgent()
        except Exception as exc:
            self._diana_init_error = f"failed to instantiate Diana: {exc}"
            logger.exception("Diana instantiation failed")
        return self._diana_agent

    # ------------------------------------------------------------------

    async def run(self, context: SpecialistContext) -> SpecialistResponse:
        started = time.perf_counter()
        await context.emit(
            "specialist.started",
            {"run_id": context.run_id, "specialist_id": self.id, "title": self.title},
        )

        diana = self._get_diana()
        if diana is None:
            return SpecialistResponse(
                specialist_id=self.id,
                text=f"_({self.title} unavailable — {self._diana_init_error})_",
                status="error",
                started_at=started,
                completed_at=time.perf_counter(),
                error=self._diana_init_error,
            )

        history: List[Dict[str, Any]] = []
        for h in context.history[-12:]:
            role = h.get("role")
            content = h.get("content")
            if role in {"user", "assistant"} and isinstance(content, str):
                history.append({"role": role, "content": content})

        try:
            # process_message → (final_text, used_web_search, steps, token_usage)
            result = await diana.process_message(
                context.message,
                chat_history=history,
                force_web_search=False,
                session_id=context.metadata.get("session_id"),
                cloud_provider=context.metadata.get("cloud_provider"),
            )
        except Exception as exc:
            logger.exception("Diana process_message failed")
            return SpecialistResponse(
                specialist_id=self.id,
                text=f"_(Solutions Architect failed: {exc})_",
                status="error",
                started_at=started,
                completed_at=time.perf_counter(),
                error=str(exc),
            )

        final_text, used_web_search, steps, token_usage = (
            result
            if isinstance(result, tuple) and len(result) == 4
            else (str(result), False, [], {})
        )

        tools_used: List[Dict[str, Any]] = []
        for step in steps or []:
            if isinstance(step, dict) and step.get("type") == "tool_use":
                tools_used.append(
                    {
                        "tool": step.get("name") or "diana.tool",
                        "input": step.get("input") or {},
                        "status": "ok",
                        "latency_ms": int(step.get("latency_ms") or 0),
                        "mock": False,
                    }
                )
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
                "input": int((token_usage or {}).get("input_tokens", 0) or 0),
                "output": int((token_usage or {}).get("output_tokens", 0) or 0),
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
