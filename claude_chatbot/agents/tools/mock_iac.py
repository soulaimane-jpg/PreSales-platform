"""Mock IaC state inspection tool used by the Network specialist."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class MockIacStateTool(Tool):
    name = "iac_state"
    description = "Inspect Terraform / Pulumi state for a stack (mocked)."
    is_mock = True
    requires_integration = "iac"
    input_schema = {
        "type": "object",
        "properties": {
            "stack": {"type": "string"},
            "resource_kind": {"type": "string"},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        stack = inputs.get("stack") or "prod-network"
        kinds = [
            "google_compute_url_map",
            "google_compute_backend_service",
            "google_compute_managed_ssl_certificate",
            "google_dns_record_set",
        ]
        resources = [
            {
                "id": f"{kind}.{deterministic_choice(['main', 'edge', 'api'], tenant_id, inputs, f'n{i}')}",
                "drift": deterministic_choice(
                    [False, False, True], tenant_id, inputs, f"d{i}"
                ),
                "last_applied_at": utc_ago(
                    hours=deterministic_int(1, 240, tenant_id, inputs, f"a{i}")
                ),
            }
            for i, kind in enumerate(kinds)
        ]
        return ToolResult(
            status="ok",
            data={
                "stack": stack,
                "resources": resources,
                "drift_count": sum(1 for r in resources if r["drift"]),
            },
            mock=True,
        )
