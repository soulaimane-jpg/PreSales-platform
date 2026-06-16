"""Mock runbook lookup tool."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice


class MockRunbooksTool(Tool):
    name = "runbooks"
    description = "Search the internal runbook library by symptom or service (mocked)."
    is_mock = True
    requires_integration = "runbooks"
    input_schema = {
        "type": "object",
        "properties": {
            "query": {"type": "string"},
        },
        "required": ["query"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        q = (inputs.get("query") or "").strip()
        catalog = [
            {
                "id": "rb-001",
                "title": "GKE node pool: 5xx spike triage",
                "summary": "Check pod readiness, then HPA, then upstream dependency latency.",
                "steps": [
                    "kubectl get pods -A | grep -v Running",
                    "kubectl describe hpa -n <ns>",
                    "Check Cloud Monitoring dashboard 'gke-prod-overview'",
                ],
                "owner": "sre@example.com",
            },
            {
                "id": "rb-014",
                "title": "Cloud SQL read replica lag",
                "summary": "Confirm lag, scale replica, fail over only if > 5 min.",
                "steps": [
                    "gcloud sql operations list --instance=prod-pg",
                    "Promote replica via console",
                ],
                "owner": "data-platform@example.com",
            },
            {
                "id": "rb-027",
                "title": "Cloud Load Balancing 502/504",
                "summary": "Verify backend health, then SSL cert, then NEG endpoints.",
                "steps": [
                    "gcloud compute backend-services get-health <bs>",
                    "Inspect URL map for stale routes",
                ],
                "owner": "network@example.com",
            },
        ]
        match = deterministic_choice(catalog, tenant_id, inputs, q)
        return ToolResult(
            status="ok",
            data={"query": q, "match": match, "alternatives": catalog},
            mock=True,
        )
