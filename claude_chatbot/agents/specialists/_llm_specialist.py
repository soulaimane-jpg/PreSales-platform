"""Generic LLM-driven specialist with a Claude tool-use loop.

This module factors out everything every specialist needs:

* loads the prompt from ``agents/prompts/{id}.md`` (falls back to a
  built-in default if the file is missing — so the package keeps
  working even if a prompt file hasn't shipped yet);
* converts the specialist's :class:`Tool` instances into the
  Anthropic ``tools=...`` schema;
* runs the bounded tool-use loop (``AGENTS_MAX_SPECIALIST_ITERATIONS``,
  ``AGENTS_MAX_TOOL_CALLS``);
* emits the streaming events from the architecture diagram in §1 of the
  plan (``specialist.started`` / ``specialist.tool`` /
  ``specialist.delta`` / ``specialist.complete``);
* returns a :class:`SpecialistResponse`.

Subclasses only declare ``id``, ``title``, ``description``,
``capabilities`` and the prompt filename; the body of :meth:`run` is
identical for everyone.
"""

from __future__ import annotations

import json
import logging
import os
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from ..base import Specialist, SpecialistContext, SpecialistResponse, Tool

logger = logging.getLogger("agents.specialists.llm")

_PROMPTS_DIR = Path(__file__).resolve().parent.parent / "prompts"

_DEFAULT_PROMPT = """You are a domain specialist in a multi-agent system that helps DevOps and
platform teams operate a multi-cloud environment.  You always:

* Stay strictly within your domain.  Decline or hand off if asked
  something outside your scope.
* Use the tools provided to gather evidence before giving advice.  Cite
  the tool outputs that informed your answer.
* Suggest changes — never execute them automatically.  Any
  remediation should be proposed as a PR, ticket or playbook step.
* End with a short ``## Recommendation`` and ``## Confidence`` (low /
  medium / high) section.
"""


def _load_prompt(specialist_id: str) -> str:
    path = _PROMPTS_DIR / f"{specialist_id}.md"
    if path.exists():
        try:
            return path.read_text(encoding="utf-8")
        except Exception:  # pragma: no cover
            logger.exception("Failed to read prompt for %s", specialist_id)
    return _DEFAULT_PROMPT


class LLMSpecialist(Specialist):
    """Base class for all LLM-driven specialists."""

    prompt_filename: Optional[str] = None  # defaults to ``{id}.md``

    # ------------------------------------------------------------------

    def _prompt(self) -> str:
        return _load_prompt(self.prompt_filename or self.id)

    def _anthropic_tools(self) -> List[Dict[str, Any]]:
        out: List[Dict[str, Any]] = []
        for t in self.tools:
            out.append(
                {
                    "name": t.name.replace(".", "_"),
                    "description": t.description,
                    "input_schema": t.input_schema
                    or {"type": "object", "properties": {}},
                }
            )
        return out

    def _tool_for_anthropic_name(self, anthropic_name: str) -> Optional[Tool]:
        # Anthropic tool names disallow dots, so we encoded ``gcp.billing``
        # as ``gcp_billing``.  Try direct + dotted fallback.
        direct = self._tool_index.get(anthropic_name)
        if direct:
            return direct
        dotted = (
            anthropic_name.replace("_", ".", 1)
            if "_" in anthropic_name
            else anthropic_name
        )
        return self._tool_index.get(dotted)

    # ------------------------------------------------------------------

    async def run(self, context: SpecialistContext) -> SpecialistResponse:
        from anthropic import AsyncAnthropic

        started = time.perf_counter()
        await context.emit(
            "specialist.started",
            {"run_id": context.run_id, "specialist_id": self.id, "title": self.title},
        )

        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            return SpecialistResponse(
                specialist_id=self.id,
                text=f"_({self.title} unavailable — ANTHROPIC_API_KEY not configured.)_",
                status="error",
                started_at=started,
                completed_at=time.perf_counter(),
                error="ANTHROPIC_API_KEY missing",
            )

        client = AsyncAnthropic(api_key=api_key)
        tools_spec = self._anthropic_tools()

        # ----- assemble messages -----
        messages: List[Dict[str, Any]] = []
        for h in context.history[-10:]:
            role = h.get("role")
            content = h.get("content")
            if role in {"user", "assistant"} and isinstance(content, str):
                messages.append({"role": role, "content": content})
        messages.append({"role": "user", "content": context.message})

        system_prompt = (
            self._prompt().strip()
            + "\n\n---\n"
            + f"Your specialist id: `{self.id}`.\n"
            + f"User tenant: `{context.tenant_id or 'unknown'}`.\n"
            + f"Available tools: {', '.join(t.name for t in self.tools) or '(none)'}.\n"
            + "Limit yourself to at most "
            + f"{self.settings.max_tool_calls} tool calls. After gathering "
            + "evidence, produce a final answer in Markdown that ends with "
            + "a `## Recommendation` and `## Confidence` section."
        )

        tools_used: List[Dict[str, Any]] = []
        tokens_in = 0
        tokens_out = 0
        final_text = ""

        for iteration in range(self.settings.max_specialist_iterations):
            try:
                resp = await client.messages.create(
                    model=self.model(),
                    max_tokens=2048,
                    system=system_prompt,
                    tools=tools_spec or None,
                    messages=messages,
                )
            except Exception as exc:
                logger.exception("Specialist %s LLM call failed", self.id)
                return SpecialistResponse(
                    specialist_id=self.id,
                    text=f"_({self.title} failed: {exc})_",
                    status="error",
                    started_at=started,
                    completed_at=time.perf_counter(),
                    error=str(exc),
                    tools_used=tools_used,
                )

            usage = getattr(resp, "usage", None)
            if usage is not None:
                tokens_in += int(getattr(usage, "input_tokens", 0) or 0)
                tokens_out += int(getattr(usage, "output_tokens", 0) or 0)

            tool_uses: List[Any] = []
            assistant_blocks: List[Dict[str, Any]] = []
            text_chunks: List[str] = []
            for block in resp.content or []:
                btype = getattr(block, "type", None)
                if btype == "text":
                    text = getattr(block, "text", "") or ""
                    text_chunks.append(text)
                    assistant_blocks.append({"type": "text", "text": text})
                elif btype == "tool_use":
                    tool_uses.append(block)
                    assistant_blocks.append(
                        {
                            "type": "tool_use",
                            "id": block.id,
                            "name": block.name,
                            "input": block.input,
                        }
                    )

            if text_chunks:
                joined = "".join(text_chunks)
                final_text = joined
                await context.emit(
                    "specialist.delta",
                    {
                        "run_id": context.run_id,
                        "specialist_id": self.id,
                        "text": joined,
                    },
                )

            stop_reason = getattr(resp, "stop_reason", None)
            if stop_reason != "tool_use" or not tool_uses:
                break
            if len(tools_used) >= self.settings.max_tool_calls:
                final_text += "\n\n_(Reached tool-call budget; finalising.)_"
                break

            messages.append({"role": "assistant", "content": assistant_blocks})
            tool_result_blocks: List[Dict[str, Any]] = []
            for tu in tool_uses:
                if len(tools_used) >= self.settings.max_tool_calls:
                    tool_result_blocks.append(
                        {
                            "type": "tool_result",
                            "tool_use_id": tu.id,
                            "content": json.dumps(
                                {"status": "error", "error": "tool budget exceeded"}
                            ),
                            "is_error": True,
                        }
                    )
                    continue
                tool = self._tool_for_anthropic_name(tu.name)
                if tool is None:
                    tool_result_blocks.append(
                        {
                            "type": "tool_result",
                            "tool_use_id": tu.id,
                            "content": json.dumps(
                                {"status": "error", "error": f"unknown tool {tu.name}"}
                            ),
                            "is_error": True,
                        }
                    )
                    continue
                inputs = tu.input if isinstance(tu.input, dict) else {}
                tr = await tool.safe_call(context.tenant_id, inputs)
                tools_used.append(
                    {
                        "tool": tool.name,
                        "input": inputs,
                        "status": tr.status,
                        "latency_ms": tr.latency_ms,
                        "mock": tr.mock,
                        "error": tr.error,
                    }
                )
                await context.emit(
                    "specialist.tool",
                    {
                        "run_id": context.run_id,
                        "specialist_id": self.id,
                        "tool": tool.name,
                        "input": inputs,
                        "status": tr.status,
                        "latency_ms": tr.latency_ms,
                        "mock": tr.mock,
                    },
                )
                content_payload = {
                    "status": tr.status,
                    "data": tr.data,
                    "error": tr.error,
                    "mock": tr.mock,
                }
                tool_result_blocks.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": tu.id,
                        "content": json.dumps(content_payload, default=str)[:16000],
                        "is_error": tr.status == "error",
                    }
                )

            messages.append({"role": "user", "content": tool_result_blocks})

        completed = time.perf_counter()
        response = SpecialistResponse(
            specialist_id=self.id,
            text=final_text or f"_({self.title} produced no text response.)_",
            status="complete" if final_text else "error",
            tools_used=tools_used,
            tokens={"input": tokens_in, "output": tokens_out},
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
