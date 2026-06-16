"""Mock cloud security posture management (CSPM) tool."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int


class MockPostureTool(Tool):
    name = "posture"
    description = (
        "Cloud security posture findings (Wiz / Prisma / Snyk Cloud style, mocked)."
    )
    is_mock = True
    requires_integration = "posture"
    input_schema = {
        "type": "object",
        "properties": {
            "severity": {
                "type": "string",
                "enum": ["critical", "high", "medium", "low"],
            },
            "resource_kind": {"type": "string"},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        sev = inputs.get("severity") or "high"
        catalog = [
            {
                "id": "CSPM-001",
                "title": "GKE workload running as root",
                "severity": "high",
                "resource": "gke://prod/ns-payments/api",
            },
            {
                "id": "CSPM-014",
                "title": "Cloud SQL public IP enabled",
                "severity": "critical",
                "resource": "sql://prod-pg",
            },
            {
                "id": "CSPM-027",
                "title": "Storage bucket missing CMEK",
                "severity": "medium",
                "resource": "gs://exports-prod",
            },
            {
                "id": "CSPM-031",
                "title": "Service account with Owner role",
                "severity": "critical",
                "resource": "iam://ci-deployer@...",
            },
        ]
        findings = [f for f in catalog if f["severity"] == sev] or catalog
        return ToolResult(
            status="ok",
            data={
                "filter": {
                    "severity": sev,
                    "resource_kind": inputs.get("resource_kind"),
                },
                "open_count": deterministic_int(
                    len(findings), len(findings) + 8, tenant_id, inputs, "open"
                ),
                "findings": findings,
                "sample": deterministic_choice(findings, tenant_id, inputs, "sample"),
            },
            mock=True,
        )
