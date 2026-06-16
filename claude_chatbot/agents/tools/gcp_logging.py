"""GCP Cloud Logging tool (live + mock fallback)."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._gcp_creds import get_gcp_creds
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class GcpLoggingTool(Tool):
    name = "gcp.logging"
    description = (
        "Query Cloud Logging — filtered log entries by severity / resource / "
        "freeform LogQL-style filter. Returns the first N entries."
    )
    requires_integration = "gcp_logging"
    input_schema = {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "filter": {"type": "string"},
            "limit": {"type": "integer", "default": 25},
            "minutes": {"type": "integer", "default": 60},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_gcp_creds(tenant_id)
        project_id = inputs.get("project_id") or creds.project_id
        flt = inputs.get("filter") or 'severity>="ERROR"'
        limit = max(1, min(int(inputs.get("limit") or 25), 100))
        minutes = int(inputs.get("minutes") or 60)

        if not creds.configured or not project_id:
            return ToolResult(
                status="ok",
                data=self._mock(project_id, flt, limit, minutes, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import datetime, timedelta, timezone

            from google.cloud import logging_v2
            from google.oauth2 import service_account

            sa_creds = service_account.Credentials.from_service_account_file(
                creds.service_account_path
            )
            client = logging_v2.Client(project=project_id, credentials=sa_creds)
            since = datetime.now(timezone.utc) - timedelta(minutes=minutes)
            full_filter = f'{flt} AND timestamp>="{since.isoformat()}"'

            def _fetch() -> List[Dict[str, Any]]:
                entries: List[Dict[str, Any]] = []
                for ent in client.list_entries(filter_=full_filter, page_size=limit):
                    if len(entries) >= limit:
                        break
                    payload = (
                        ent.payload
                        if isinstance(ent.payload, (str, dict))
                        else str(ent.payload)
                    )
                    entries.append(
                        {
                            "timestamp": (
                                ent.timestamp.isoformat() if ent.timestamp else None
                            ),
                            "severity": str(ent.severity) if ent.severity else None,
                            "resource_type": (
                                ent.resource.type if ent.resource else None
                            ),
                            "labels": dict(ent.labels) if ent.labels else {},
                            "payload": (
                                payload if not isinstance(payload, dict) else payload
                            ),
                        }
                    )
                return entries

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "project_id": project_id,
                    "filter": full_filter,
                    "entries": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        project_id: Optional[str],
        flt: str,
        limit: int,
        minutes: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        severities = ["ERROR", "ERROR", "WARNING", "CRITICAL"]
        msgs = [
            "HTTP 503 from backend service api-prod",
            "context deadline exceeded calling stripe.charge",
            "OOM killed: container memory exceeded 512Mi",
            "lease lost: cloud sql failover triggered",
            "rate-limit reached: 429 from googleapis.com",
        ]
        entries = [
            {
                "timestamp": utc_ago(minutes=int((minutes / max(limit, 1)) * i)),
                "severity": deterministic_choice(
                    severities, tenant_id, inputs, f"sev{i}"
                ),
                "resource_type": deterministic_choice(
                    ["k8s_container", "cloud_run_revision", "gce_instance"],
                    tenant_id,
                    inputs,
                    f"r{i}",
                ),
                "labels": {
                    "service": deterministic_choice(
                        ["api", "worker", "scheduler"], tenant_id, inputs, f"svc{i}"
                    )
                },
                "payload": deterministic_choice(msgs, tenant_id, inputs, f"msg{i}"),
            }
            for i in range(min(limit, 8))
        ]
        return {
            "project_id": project_id,
            "filter": flt,
            "entries": entries,
            "count": len(entries),
            "approx_total_in_window": deterministic_int(
                50, 4000, tenant_id, inputs, "tot"
            ),
        }
