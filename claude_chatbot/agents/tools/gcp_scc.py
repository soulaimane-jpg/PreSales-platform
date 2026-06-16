"""GCP Security Command Center tool."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._gcp_creds import get_gcp_creds
from ._mock_helpers import deterministic_choice, deterministic_int


class GcpSccTool(Tool):
    name = "gcp.scc"
    description = "Query Security Command Center findings (filter by severity / state / category)."
    requires_integration = "gcp_scc"
    input_schema = {
        "type": "object",
        "properties": {
            "organization_id": {"type": "string"},
            "severity": {
                "type": "string",
                "enum": ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
            },
            "state": {"type": "string", "enum": ["ACTIVE", "INACTIVE"]},
            "category": {"type": "string"},
            "limit": {"type": "integer", "default": 25},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_gcp_creds(tenant_id)
        org_id = inputs.get("organization_id")
        severity = (inputs.get("severity") or "HIGH").upper()
        state = (inputs.get("state") or "ACTIVE").upper()
        category = inputs.get("category")
        limit = max(1, min(int(inputs.get("limit") or 25), 100))

        if not creds.configured or not org_id:
            return ToolResult(
                status="ok",
                data=self._mock(severity, state, category, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            from google.cloud import securitycenter_v1
            from google.oauth2 import service_account

            sa_creds = service_account.Credentials.from_service_account_file(
                creds.service_account_path
            )
            client = securitycenter_v1.SecurityCenterClient(credentials=sa_creds)
            parent = f"organizations/{org_id}/sources/-"
            parts = [f'severity="{severity}"', f'state="{state}"']
            if category:
                parts.append(f'category="{category}"')
            filter_expr = " AND ".join(parts)

            def _fetch() -> List[Dict[str, Any]]:
                findings: List[Dict[str, Any]] = []
                for resp in client.list_findings(
                    request={
                        "parent": parent,
                        "filter": filter_expr,
                        "page_size": min(limit, 100),
                    }
                ):
                    f = resp.finding
                    findings.append(
                        {
                            "name": f.name,
                            "category": f.category,
                            "severity": str(f.severity),
                            "state": str(f.state),
                            "resource_name": f.resource_name,
                            "event_time": (
                                f.event_time.isoformat() if f.event_time else None
                            ),
                        }
                    )
                    if len(findings) >= limit:
                        break
                return findings

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "organization_id": org_id,
                    "filter": filter_expr,
                    "findings": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        severity: str,
        state: str,
        category: Optional[str],
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        categories = [
            "PUBLIC_BUCKET_ACL",
            "OPEN_FIREWALL",
            "WEAK_SSL_POLICY",
            "SQL_PUBLIC_IP",
            "OVER_PRIVILEGED_SERVICE_ACCOUNT",
        ]
        items = [
            {
                "name": f"organizations/0000/sources/0/findings/{deterministic_int(0x10000000, 0xFFFFFFFF, tenant_id, inputs, f'f{i}'):08x}",
                "category": category
                or deterministic_choice(categories, tenant_id, inputs, f"c{i}"),
                "severity": severity,
                "state": state,
                "resource_name": deterministic_choice(
                    [
                        "//compute.googleapis.com/projects/prod/zones/us-central1-a/instances/api-1",
                        "//storage.googleapis.com/exports-prod",
                        "//sqladmin.googleapis.com/projects/prod/instances/pg-main",
                    ],
                    tenant_id,
                    inputs,
                    f"r{i}",
                ),
            }
            for i in range(min(limit, 5))
        ]
        return {
            "organization_id": None,
            "filter": f'severity="{severity}" AND state="{state}"',
            "count": len(items),
            "findings": items,
        }
