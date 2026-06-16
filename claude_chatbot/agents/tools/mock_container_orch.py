"""Mock container-orchestration (k8s) inspection tool."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int


class MockContainerOrchTool(Tool):
    name = "container_orch"
    description = "Inspect Kubernetes workloads, namespaces and HPA status (mocked)."
    is_mock = True
    requires_integration = "container_orch"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["list_workloads", "describe_workload", "hpa_status"],
            },
            "namespace": {"type": "string"},
            "name": {"type": "string"},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "list_workloads").lower()
        ns = inputs.get("namespace") or "default"
        if action == "describe_workload":
            return ToolResult(
                status="ok",
                data={
                    "namespace": ns,
                    "name": inputs.get("name") or "api",
                    "replicas": deterministic_int(2, 12, tenant_id, inputs, "rep"),
                    "image": "gcr.io/example/api:"
                    + f"{deterministic_int(0x100000, 0xFFFFFF, tenant_id, inputs, 'img'):06x}",
                    "cpu_request": "250m",
                    "memory_request": "512Mi",
                    "restarts_24h": deterministic_int(0, 12, tenant_id, inputs, "rs"),
                },
                mock=True,
            )
        if action == "hpa_status":
            return ToolResult(
                status="ok",
                data={
                    "namespace": ns,
                    "name": inputs.get("name") or "api",
                    "min": 2,
                    "max": 30,
                    "current": deterministic_int(2, 30, tenant_id, inputs, "cur"),
                    "target_cpu_pct": 70,
                    "current_cpu_pct": deterministic_int(
                        15, 95, tenant_id, inputs, "cpu"
                    ),
                },
                mock=True,
            )
        return ToolResult(
            status="ok",
            data={
                "namespace": ns,
                "workloads": [
                    {
                        "kind": "Deployment",
                        "name": deterministic_choice(
                            ["api", "worker", "scheduler"], tenant_id, inputs, f"w{i}"
                        ),
                        "replicas": deterministic_int(
                            1, 12, tenant_id, inputs, f"r{i}"
                        ),
                    }
                    for i in range(1, 5)
                ],
            },
            mock=True,
        )
