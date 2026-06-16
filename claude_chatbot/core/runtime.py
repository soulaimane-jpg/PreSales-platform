"""Shared runtime singletons.

Single source of truth for the cross-cutting singletons that both ``main.py``
and the extracted domain routers need: the database handle, the Diana Claude
``agent``, the in-flight ``agent_ui_controls`` queues and the Diana Cognitive
Core.  The database import is wrapped so a missing/unreachable database
degrades gracefully to ``db = None`` (matching the original behaviour in
``main.py``) instead of crashing app startup.
"""

from __future__ import annotations

import asyncio
from typing import Dict

from logging_config import get_logger

logger = get_logger(__name__)

try:  # pragma: no cover - depends on a live DB at import time
    from database import db
except Exception as exc:  # noqa: BLE001 - any failure must not crash boot
    db = None
    logger.warning(f"⚠️ Database unavailable: {exc}")

# Diana Claude agent — the core conversational/architecture engine.  Created
# once here (parameterless constructor) so ``main.py`` and the Diana routers
# share a single instance instead of each re-instantiating it.
from agent import CloudArchitectureAgent

agent = CloudArchitectureAgent()

# Unified Diana runtime (WS1.1) — the single agent entrypoint, gated behind
# DIANA_UNIFIED_RUNTIME. Wraps the shared agent (Messages-API loop); future
# workstreams grow skills + subagents into it.
from runtime.diana_runtime import DianaRuntime

diana_runtime = DianaRuntime(agent=agent)

# In-flight Agent-UI run controls (session:run_id -> asyncio.Queue), shared
# between the agent-ui run endpoint and its control endpoint.
agent_ui_controls: Dict[str, asyncio.Queue] = {}

# Diana Cognitive Architecture (optional ML extras: xgboost / dowhy)
try:
    from diana.cognitive_core import diana_core

    DIANA_COGNITIVE_AVAILABLE = True
    logger.info("✅ Diana Cognitive Core loaded")
except ImportError as exc:
    DIANA_COGNITIVE_AVAILABLE = False
    diana_core = None
    logger.warning(f"⚠️ Diana Cognitive Core unavailable: {exc}")

__all__ = [
    "db",
    "agent",
    "diana_runtime",
    "agent_ui_controls",
    "diana_core",
    "DIANA_COGNITIVE_AVAILABLE",
]
