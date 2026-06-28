"""Azure Activity Log tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_audit.GcpAuditTool` for Azure: control-plane
event history (who did what, when) over a time window. Uses
``azure-mgmt-monitor`` (``activity_logs.list``) when configured, else a
deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_choice, utc_ago


class AzureAuditTool(Tool):
    name = "azure.audit"
    description = (
        "Query the Azure Activity Log (control-plane operations). Filters by "
        "caller, resource group and time window."
    )
    requires_integration = "azure_audit"
    input_schema = {
        "type": "object",
        "properties": {
            "actor": {"type": "string", "description": "caller (UPN / SP object id)"},
            "resource_group": {"type": "string"},
            "minutes": {"type": "integer", "default": 1440},
            "limit": {"type": "integer", "default": 25},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_azure_creds(tenant_id)
        actor = inputs.get("actor")
        resource_group = inputs.get("resource_group")
        minutes = int(inputs.get("minutes") or 1440)
        limit = max(1, min(int(inputs.get("limit") or 25), 100))

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(actor, resource_group, minutes, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import datetime, timedelta, timezone

            def _fetch() -> List[Dict[str, Any]]:
                from azure.mgmt.monitor import MonitorManagementClient

                client = MonitorManagementClient(
                    azure_credential(creds), creds.subscription_id
                )
                start = (datetime.now(timezone.utc) - timedelta(minutes=minutes)).isoformat()
                flt = f"eventTimestamp ge '{start}'"
                if resource_group:
                    flt += f" and resourceGroupName eq '{resource_group}'"
                events: List[Dict[str, Any]] = []
                for e in client.activity_logs.list(filter=flt):
                    caller = getattr(e, "caller", None)
                    if actor and caller != actor:
                        continue
                    events.append(
                        {
                            "operation": getattr(
                                getattr(e, "operation_name", None), "value", None
                            ),
                            "caller": caller,
                            "event_time": (
                                e.event_timestamp.isoformat()
                                if getattr(e, "event_timestamp", None)
                                else None
                            ),
                            "resource_group": getattr(e, "resource_group_name", None),
                            "status": getattr(getattr(e, "status", None), "value", None),
                            "resource_id": getattr(e, "resource_id", None),
                        }
                    )
                    if len(events) >= limit:
                        break
                return events

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "actor": actor,
                    "resource_group": resource_group,
                    "events": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        actor: Optional[str],
        resource_group: Optional[str],
        minutes: int,
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        ops = [
            "Microsoft.Compute/virtualMachines/write",
            "Microsoft.Authorization/roleAssignments/write",
            "Microsoft.Storage/storageAccounts/listKeys/action",
            "Microsoft.Network/networkSecurityGroups/write",
            "Microsoft.Resources/deployments/write",
        ]
        callers = ["ci-deployer@contoso.com", "ops-admin@contoso.com", "terraform-sp", "break-glass@contoso.com"]
        events = [
            {
                "operation": deterministic_choice(ops, tenant_id, inputs, f"o{i}"),
                "caller": actor or deterministic_choice(callers, tenant_id, inputs, f"c{i}"),
                "event_time": utc_ago(minutes=int((minutes / max(limit, 1)) * i)),
                "resource_group": resource_group or "rg-prod-main",
                "status": deterministic_choice(
                    ["Succeeded", "Succeeded", "Failed"], tenant_id, inputs, f"s{i}"
                ),
                "resource_id": None,
            }
            for i in range(min(limit, 6))
        ]
        return {
            "actor": actor,
            "resource_group": resource_group,
            "events": events,
            "count": len(events),
        }
