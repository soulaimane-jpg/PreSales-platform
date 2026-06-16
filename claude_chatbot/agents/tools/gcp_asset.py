"""GCP Cloud Asset Inventory tool."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._gcp_creds import get_gcp_creds
from ._mock_helpers import deterministic_choice, deterministic_int


class GcpAssetTool(Tool):
    name = "gcp.asset"
    description = "Search GCP Cloud Asset Inventory across a project / org."
    requires_integration = "gcp_asset"
    input_schema = {
        "type": "object",
        "properties": {
            "scope": {
                "type": "string",
                "description": "e.g. projects/123 or organizations/9999",
            },
            "asset_types": {"type": "array", "items": {"type": "string"}},
            "query": {"type": "string"},
            "limit": {"type": "integer", "default": 50},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_gcp_creds(tenant_id)
        scope = inputs.get("scope") or (
            f"projects/{creds.project_id}" if creds.project_id else None
        )
        asset_types = inputs.get("asset_types") or []
        limit = max(1, min(int(inputs.get("limit") or 50), 200))
        query = inputs.get("query") or ""

        if not creds.configured or not scope:
            return ToolResult(
                status="ok",
                data=self._mock(scope, asset_types, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            from google.cloud import asset_v1
            from google.oauth2 import service_account

            sa_creds = service_account.Credentials.from_service_account_file(
                creds.service_account_path
            )
            client = asset_v1.AssetServiceClient(credentials=sa_creds)

            def _fetch() -> List[Dict[str, Any]]:
                resp = client.search_all_resources(
                    request={
                        "scope": scope,
                        "asset_types": asset_types,
                        "query": query,
                        "page_size": min(limit, 100),
                    }
                )
                results: List[Dict[str, Any]] = []
                for r in resp:
                    if len(results) >= limit:
                        break
                    results.append(
                        {
                            "name": r.name,
                            "asset_type": r.asset_type,
                            "project": r.project,
                            "location": r.location,
                            "labels": dict(r.labels) if r.labels else {},
                            "create_time": (
                                r.create_time.isoformat() if r.create_time else None
                            ),
                        }
                    )
                return results

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "scope": scope,
                    "query": query,
                    "count": len(data),
                    "resources": data,
                },
                mock=False,
            )
        except Exception as exc:
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        scope: Optional[str],
        asset_types: List[str],
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        catalog = asset_types or [
            "compute.googleapis.com/Instance",
            "container.googleapis.com/Cluster",
            "sqladmin.googleapis.com/Instance",
            "storage.googleapis.com/Bucket",
            "bigquery.googleapis.com/Dataset",
        ]
        resources = [
            {
                "name": f"//{deterministic_choice(catalog, tenant_id, inputs, f'k{i}')}/example-{i}",
                "asset_type": deterministic_choice(catalog, tenant_id, inputs, f"k{i}"),
                "project": scope or "projects/prod-main",
                "location": deterministic_choice(
                    ["us-central1", "europe-west1", "asia-east1"],
                    tenant_id,
                    inputs,
                    f"l{i}",
                ),
                "labels": {
                    "env": deterministic_choice(
                        ["prod", "staging", "dev"], tenant_id, inputs, f"e{i}"
                    )
                },
            }
            for i in range(
                min(limit, deterministic_int(8, 30, tenant_id, inputs, "tot"))
            )
        ]
        return {"scope": scope, "count": len(resources), "resources": resources}
