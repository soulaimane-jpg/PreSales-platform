"""Azure Defender for Cloud tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_scc.GcpSccTool` for Azure (Microsoft Defender
for Cloud is the Azure equivalent of Security Command Center). Uses
``azure-mgmt-security`` (``alerts.list``) when configured, else a deterministic
mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_choice, deterministic_int


class AzureSccTool(Tool):
    name = "azure.scc"
    description = (
        "Query Microsoft Defender for Cloud security alerts "
        "(filter by severity / state)."
    )
    requires_integration = "azure_defender"
    input_schema = {
        "type": "object",
        "properties": {
            "severity": {
                "type": "string",
                "enum": ["High", "Medium", "Low", "Informational"],
            },
            "state": {"type": "string", "enum": ["Active", "Dismissed", "Resolved"]},
            "limit": {"type": "integer", "default": 25},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_azure_creds(tenant_id)
        severity = (inputs.get("severity") or "High").capitalize()
        state = (inputs.get("state") or "Active").capitalize()
        limit = max(1, min(int(inputs.get("limit") or 25), 100))

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(severity, state, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            def _fetch() -> List[Dict[str, Any]]:
                from azure.mgmt.security import SecurityCenter

                client = SecurityCenter(azure_credential(creds), creds.subscription_id)
                out: List[Dict[str, Any]] = []
                for a in client.alerts.list():
                    sev = getattr(a, "severity", None)
                    status = getattr(a, "status", None)
                    if severity and sev and str(sev).lower() != severity.lower():
                        continue
                    if state and status and str(status).lower() != state.lower():
                        continue
                    out.append(
                        {
                            "name": getattr(a, "alert_display_name", None) or getattr(a, "name", None),
                            "severity": sev,
                            "state": status,
                            "compromised_entity": getattr(a, "compromised_entity", None),
                            "description": getattr(a, "description", None),
                        }
                    )
                    if len(out) >= limit:
                        break
                return out

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "severity": severity,
                    "state": state,
                    "findings": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        severity: str,
        state: str,
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        names = [
            "Suspicious authentication activity",
            "Storage account with public blob access",
            "NSG allows 0.0.0.0/0 on management port",
            "SQL server reachable from the internet",
            "Anomalous role assignment created",
        ]
        items = [
            {
                "name": deterministic_choice(names, tenant_id, inputs, f"n{i}"),
                "severity": severity,
                "state": state,
                "compromised_entity": deterministic_choice(
                    ["vm-api-1", "stgexportsprod", "sql-pg-main"], tenant_id, inputs, f"r{i}"
                ),
                "id": f"/subscriptions/sub/providers/Microsoft.Security/locations/eastus/alerts/{deterministic_int(0x10000000, 0xFFFFFFFF, tenant_id, inputs, f'f{i}'):08x}",
            }
            for i in range(min(limit, 5))
        ]
        return {
            "severity": severity,
            "state": state,
            "count": len(items),
            "findings": items,
        }
