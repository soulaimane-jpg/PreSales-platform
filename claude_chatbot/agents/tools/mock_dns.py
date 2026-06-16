"""Mock DNS tool used by the Network specialist."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class MockDnsTool(Tool):
    name = "dns"
    description = (
        "Look up DNS records, propagation status and recent change history (mocked)."
    )
    is_mock = True
    requires_integration = "dns"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["resolve", "history", "propagation"]},
            "hostname": {"type": "string"},
        },
        "required": ["action", "hostname"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "resolve").lower()
        host = inputs.get("hostname") or "unknown.example"
        records = [
            {
                "type": "A",
                "value": f"34.120.{deterministic_int(1, 250, tenant_id, inputs, 'a')}.{deterministic_int(1, 250, tenant_id, inputs, 'b')}",
                "ttl": 300,
            },
            {"type": "AAAA", "value": "2600:1901:0:abcd::", "ttl": 300},
            {
                "type": "CNAME",
                "value": deterministic_choice(
                    ["ghs.googlehosted.com.", "lb-prod.example.com."],
                    tenant_id,
                    inputs,
                    "cname",
                ),
                "ttl": 600,
            },
        ]
        if action == "history":
            return ToolResult(
                status="ok",
                data={
                    "hostname": host,
                    "changes": [
                        {
                            "changed_at": utc_ago(hours=2),
                            "field": "A",
                            "before": "34.120.10.10",
                            "after": records[0]["value"],
                            "actor": "terraform-cd",
                        },
                        {
                            "changed_at": utc_ago(days=3),
                            "field": "TTL",
                            "before": "60",
                            "after": "300",
                            "actor": "ops@example.com",
                        },
                    ],
                },
                mock=True,
            )
        if action == "propagation":
            return ToolResult(
                status="ok",
                data={
                    "hostname": host,
                    "resolvers_checked": 12,
                    "consistent": True,
                    "ttl_remaining_s": deterministic_int(
                        10, 290, tenant_id, inputs, "prop"
                    ),
                },
                mock=True,
            )
        return ToolResult(
            status="ok", data={"hostname": host, "records": records}, mock=True
        )
