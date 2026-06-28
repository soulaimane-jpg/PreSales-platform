"""Azure Monitor Logs tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_logging.GcpLoggingTool` for Azure: run a KQL
query against a Log Analytics workspace over a time window. Uses
``azure-monitor-query`` (``LogsQueryClient``) when configured, else a
deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class AzureLoggingTool(Tool):
    name = "azure.logging"
    description = (
        "Query a Log Analytics workspace with KQL over a time window. "
        "Returns the first N result rows."
    )
    requires_integration = "azure_logging"
    input_schema = {
        "type": "object",
        "properties": {
            "workspace_id": {"type": "string", "description": "Log Analytics workspace GUID"},
            "query": {"type": "string", "description": "KQL query"},
            "limit": {"type": "integer", "default": 25},
            "minutes": {"type": "integer", "default": 60},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_azure_creds(tenant_id)
        workspace_id = inputs.get("workspace_id")
        limit = max(1, min(int(inputs.get("limit") or 25), 100))
        minutes = int(inputs.get("minutes") or 60)
        query = (
            inputs.get("query")
            or f"AppExceptions | take {limit}"
        )

        if not creds.configured or not workspace_id:
            return ToolResult(
                status="ok",
                data=self._mock(workspace_id, query, limit, minutes, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import timedelta

            def _fetch() -> Dict[str, Any]:
                from azure.monitor.query import LogsQueryClient, LogsQueryStatus

                client = LogsQueryClient(azure_credential(creds))
                resp = client.query_workspace(
                    workspace_id, query, timespan=timedelta(minutes=minutes)
                )
                if resp.status != LogsQueryStatus.SUCCESS:
                    return {"rows": [], "columns": []}
                rows: List[Dict[str, Any]] = []
                for table in resp.tables:
                    cols = list(table.columns)
                    for row in table.rows[:limit]:
                        rows.append(dict(zip(cols, row)))
                return {"rows": rows[:limit]}

            raw = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "workspace_id": workspace_id,
                    "query": query,
                    "entries": raw["rows"],
                    "count": len(raw["rows"]),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        workspace_id: Optional[str],
        query: str,
        limit: int,
        minutes: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        msgs = [
            "HTTP 503 from backend appservice api-prod",
            "SqlException: connection timeout to azure sql",
            "OutOfMemory: container restarted (AKS)",
            "Front Door origin health degraded",
            "429 TooManyRequests from storage account",
        ]
        entries = [
            {
                "TimeGenerated": utc_ago(minutes=int((minutes / max(limit, 1)) * i)),
                "SeverityLevel": deterministic_choice(
                    ["Error", "Error", "Warning", "Critical"], tenant_id, inputs, f"sev{i}"
                ),
                "AppRoleName": deterministic_choice(
                    ["api", "worker", "scheduler"], tenant_id, inputs, f"svc{i}"
                ),
                "Message": deterministic_choice(msgs, tenant_id, inputs, f"m{i}"),
            }
            for i in range(min(limit, 8))
        ]
        return {
            "workspace_id": workspace_id or "00000000-0000-0000-0000-000000000000",
            "query": query,
            "entries": entries,
            "count": len(entries),
            "approx_total_in_window": deterministic_int(50, 4000, tenant_id, inputs, "tot"),
        }
