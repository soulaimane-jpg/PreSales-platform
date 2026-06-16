"""GCP Cloud Monitoring tool (live + mock fallback)."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._gcp_creds import get_gcp_creds
from ._mock_helpers import deterministic_int


class GcpMonitoringTool(Tool):
    name = "gcp.monitoring"
    description = (
        "Query Cloud Monitoring time-series for a metric "
        "(CPU, memory, latency, error-rate). Returns aggregated stats."
    )
    requires_integration = "gcp_monitoring"
    input_schema = {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "metric_type": {
                "type": "string",
                "description": "e.g. compute.googleapis.com/instance/cpu/utilization",
            },
            "filter": {"type": "string"},
            "minutes": {"type": "integer", "default": 60},
        },
        "required": ["metric_type"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        metric_type = (
            inputs.get("metric_type")
            or "compute.googleapis.com/instance/cpu/utilization"
        )
        minutes = int(inputs.get("minutes") or 60)
        creds = get_gcp_creds(tenant_id)
        project_id = inputs.get("project_id") or creds.project_id

        if not creds.configured or not project_id:
            return ToolResult(
                status="ok",
                data=self._mock(metric_type, minutes, tenant_id, inputs, project_id),
                mock=True,
            )

        try:
            from datetime import datetime, timedelta, timezone

            from google.cloud import monitoring_v3
            from google.oauth2 import service_account

            sa_creds = service_account.Credentials.from_service_account_file(
                creds.service_account_path
            )
            client = monitoring_v3.MetricServiceClient(credentials=sa_creds)
            project_name = f"projects/{project_id}"
            end_time = datetime.now(timezone.utc)
            start_time = end_time - timedelta(minutes=minutes)
            interval = monitoring_v3.TimeInterval(
                end_time={"seconds": int(end_time.timestamp())},
                start_time={"seconds": int(start_time.timestamp())},
            )
            req = monitoring_v3.ListTimeSeriesRequest(
                name=project_name,
                filter=inputs.get("filter") or f'metric.type="{metric_type}"',
                interval=interval,
                view=monitoring_v3.ListTimeSeriesRequest.TimeSeriesView.FULL,
            )

            def _fetch() -> List[Dict[str, Any]]:
                series: List[Dict[str, Any]] = []
                for ts in client.list_time_series(request=req):
                    points = [
                        {
                            "ts": (
                                pt.interval.end_time.isoformat()
                                if pt.interval.end_time
                                else None
                            ),
                            "value": (
                                pt.value.double_value
                                if pt.value.double_value
                                else float(pt.value.int64_value or 0)
                            ),
                        }
                        for pt in ts.points[:120]
                    ]
                    series.append(
                        {
                            "resource_type": ts.resource.type,
                            "labels": dict(ts.resource.labels),
                            "metric_labels": dict(ts.metric.labels),
                            "points": points,
                        }
                    )
                    if len(series) >= 10:
                        break
                return series

            data = await asyncio.to_thread(_fetch)
            agg = self._aggregate(data)
            return ToolResult(
                status="ok",
                data={
                    "project_id": project_id,
                    "metric_type": metric_type,
                    "minutes": minutes,
                    "series_count": len(data),
                    "series": data[:5],
                    "aggregate": agg,
                },
                mock=False,
            )
        except Exception as exc:
            return ToolResult(status="error", error=str(exc))

    @staticmethod
    def _aggregate(series: List[Dict[str, Any]]) -> Dict[str, Any]:
        values: List[float] = [
            pt["value"]
            for s in series
            for pt in s.get("points", [])
            if pt.get("value") is not None
        ]
        if not values:
            return {"count": 0}
        values_sorted = sorted(values)

        def p(q: float) -> float:
            return values_sorted[
                min(len(values_sorted) - 1, int(len(values_sorted) * q))
            ]

        return {
            "count": len(values),
            "min": values_sorted[0],
            "max": values_sorted[-1],
            "p50": p(0.50),
            "p95": p(0.95),
            "p99": p(0.99),
        }

    def _mock(
        self,
        metric_type: str,
        minutes: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
        project_id: Optional[str],
    ) -> Dict[str, Any]:
        base = deterministic_int(20, 80, tenant_id, inputs, metric_type)
        return {
            "project_id": project_id,
            "metric_type": metric_type,
            "minutes": minutes,
            "series_count": 1,
            "series": [
                {
                    "resource_type": (
                        "gce_instance" if "compute" in metric_type else "k8s_container"
                    ),
                    "labels": {"project_id": project_id or "prod-main"},
                    "metric_labels": {},
                    "points": [
                        {"ts": None, "value": (base + (i * 3) % 17) / 100.0}
                        for i in range(min(minutes // 5, 24))
                    ],
                }
            ],
            "aggregate": {
                "count": 24,
                "min": base / 100.0,
                "max": (base + 30) / 100.0,
                "p50": (base + 10) / 100.0,
                "p95": (base + 25) / 100.0,
                "p99": (base + 28) / 100.0,
            },
        }
