"""Mock deployment timeline tool used by the SRE specialist."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class MockDeploymentsTool(Tool):
    name = "deployments"
    description = "List recent deployments for a service or environment (mocked)."
    is_mock = True
    requires_integration = "deployments"
    input_schema = {
        "type": "object",
        "properties": {
            "service": {"type": "string"},
            "environment": {"type": "string"},
            "since_hours": {"type": "integer"},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        service = inputs.get("service") or "checkout-api"
        env = inputs.get("environment") or "prod"
        since = int(inputs.get("since_hours") or 24)
        statuses = ["success", "success", "rollback", "success"]
        deploys = [
            {
                "id": f"dep-{deterministic_int(1000, 9999, tenant_id, inputs, f'd{i}')}",
                "service": service,
                "environment": env,
                "commit": f"{deterministic_int(0x100000, 0xFFFFFF, tenant_id, inputs, f'c{i}'):06x}",
                "status": deterministic_choice(statuses, tenant_id, inputs, f"st{i}"),
                "deployed_at": utc_ago(hours=int(since * (i / 4))),
                "actor": "ci-bot" if i != 1 else "ops@example.com",
            }
            for i in range(0, 4)
        ]
        return ToolResult(
            status="ok",
            data={
                "service": service,
                "environment": env,
                "since_hours": since,
                "deployments": deploys,
            },
            mock=True,
        )
