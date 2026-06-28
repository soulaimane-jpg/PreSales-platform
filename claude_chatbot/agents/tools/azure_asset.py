"""Azure Resource Graph tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_asset.GcpAssetTool` for Azure: enumerate
resources across the subscription via Azure Resource Graph (KQL). Uses
``azure-mgmt-resourcegraph`` when configured, else a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_choice, deterministic_int


class AzureAssetTool(Tool):
    name = "azure.asset"
    description = "Search Azure resources across a subscription (Azure Resource Graph / KQL)."
    requires_integration = "azure_asset"
    input_schema = {
        "type": "object",
        "properties": {
            "resource_types": {
                "type": "array",
                "items": {"type": "string"},
                "description": "e.g. ['microsoft.compute/virtualmachines']",
            },
            "query": {"type": "string", "description": "Optional full KQL (overrides filters)."},
            "limit": {"type": "integer", "default": 50},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_azure_creds(tenant_id)
        resource_types = inputs.get("resource_types") or []
        limit = max(1, min(int(inputs.get("limit") or 50), 200))
        if inputs.get("query"):
            query = inputs["query"]
        else:
            where = ""
            if resource_types:
                joined = ", ".join(f"'{t.lower()}'" for t in resource_types)
                where = f"| where tolower(type) in ({joined}) "
            query = (
                f"Resources {where}| project name, type, location, resourceGroup, tags "
                f"| limit {limit}"
            )

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(resource_types, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            def _fetch() -> List[Dict[str, Any]]:
                from azure.mgmt.resourcegraph import ResourceGraphClient
                from azure.mgmt.resourcegraph.models import QueryRequest

                client = ResourceGraphClient(azure_credential(creds))
                req = QueryRequest(subscriptions=[creds.subscription_id], query=query)
                resp = client.resources(req)
                data = resp.data
                rows = data if isinstance(data, list) else getattr(data, "rows", []) or []
                return [dict(r) if not isinstance(r, dict) else r for r in rows[:limit]]

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={"count": len(data), "resources": data},
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        resource_types: List[str],
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        catalog = resource_types or [
            "microsoft.compute/virtualmachines",
            "microsoft.sql/servers/databases",
            "microsoft.storage/storageaccounts",
            "microsoft.containerservice/managedclusters",
            "microsoft.web/sites",
        ]
        locations = ["eastus", "westeurope", "uksouth"]
        resources = [
            {
                "name": f"example-{i}",
                "type": deterministic_choice(catalog, tenant_id, inputs, f"k{i}"),
                "location": deterministic_choice(locations, tenant_id, inputs, f"l{i}"),
                "resourceGroup": deterministic_choice(
                    ["rg-prod-main", "rg-prod-data", "rg-staging"], tenant_id, inputs, f"g{i}"
                ),
                "tags": {
                    "env": deterministic_choice(
                        ["prod", "staging", "dev"], tenant_id, inputs, f"e{i}"
                    )
                },
            }
            for i in range(min(limit, deterministic_int(8, 30, tenant_id, inputs, "tot")))
        ]
        return {"count": len(resources), "resources": resources}
