"""Mock distributed-tracing tool used by the SRE specialist."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int


class MockTracingTool(Tool):
    name = "tracing"
    description = (
        "Query distributed traces by service / latency / error class (mocked)."
    )
    is_mock = True
    requires_integration = "tracing"
    input_schema = {
        "type": "object",
        "properties": {
            "service": {"type": "string"},
            "min_latency_ms": {"type": "integer"},
            "limit": {"type": "integer"},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        service = inputs.get("service") or "checkout-api"
        limit = max(1, min(int(inputs.get("limit") or 5), 20))
        traces = [
            {
                "trace_id": f"{deterministic_int(0x10000000, 0xFFFFFFFF, tenant_id, inputs, f't{i}'):08x}",
                "root_service": service,
                "p95_latency_ms": deterministic_int(
                    100, 1800, tenant_id, inputs, f"p{i}"
                ),
                "error": deterministic_choice(
                    [None, None, "upstream_timeout", "rate_limited"],
                    tenant_id,
                    inputs,
                    f"e{i}",
                ),
                "slowest_span": deterministic_choice(
                    ["postgres.query", "redis.get", "stripe.charge", "auth.verify"],
                    tenant_id,
                    inputs,
                    f"s{i}",
                ),
            }
            for i in range(limit)
        ]
        return ToolResult(
            status="ok", data={"service": service, "traces": traces}, mock=True
        )
