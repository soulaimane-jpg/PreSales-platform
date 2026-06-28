"""Azure Monitor metrics tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_monitoring.GcpMonitoringTool` for Azure: query
a metric time-series for a resource and return aggregated stats. Uses
``azure-monitor-query`` (``MetricsQueryClient``) when configured, else a
deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_int


class AzureMonitoringTool(Tool):
    name = "azure.monitoring"
    description = (
        "Query Azure Monitor metric time-series for a resource "
        "(e.g. Percentage CPU). Returns aggregated stats."
    )
    requires_integration = "azure_monitoring"
    input_schema = {
        "type": "object",
        "properties": {
            "resource_uri": {
                "type": "string",
                "description": "Full ARM resource id to query metrics for.",
            },
            "metric_name": {"type": "string", "description": "e.g. Percentage CPU"},
            "minutes": {"type": "integer", "default": 60},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        resource_uri = inputs.get("resource_uri")
        metric_name = inputs.get("metric_name") or "Percentage CPU"
        minutes = int(inputs.get("minutes") or 60)
        creds = get_azure_creds(tenant_id)

        if not creds.configured or not resource_uri:
            return ToolResult(
                status="ok",
                data=self._mock(resource_uri, metric_name, minutes, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import timedelta

            def _fetch() -> List[float]:
                from azure.monitor.query import (
                    MetricAggregationType,
                    MetricsQueryClient,
                )

                client = MetricsQueryClient(azure_credential(creds))
                resp = client.query_resource(
                    resource_uri,
                    metric_names=[metric_name],
                    timespan=timedelta(minutes=minutes),
                    granularity=timedelta(minutes=5),
                    aggregations=[MetricAggregationType.AVERAGE],
                )
                values: List[float] = []
                for metric in resp.metrics:
                    for ts in metric.timeseries:
                        for d in ts.data:
                            if d.average is not None:
                                values.append(float(d.average))
                return values

            values = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "resource_uri": resource_uri,
                    "metric_name": metric_name,
                    "minutes": minutes,
                    "point_count": len(values),
                    "aggregate": self._aggregate(values),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    @staticmethod
    def _aggregate(values: List[float]) -> Dict[str, Any]:
        if not values:
            return {"count": 0}
        s = sorted(values)

        def p(q: float) -> float:
            return s[min(len(s) - 1, int(len(s) * q))]

        return {
            "count": len(s),
            "min": s[0],
            "max": s[-1],
            "p50": p(0.50),
            "p95": p(0.95),
            "p99": p(0.99),
        }

    def _mock(
        self,
        resource_uri: Optional[str],
        metric_name: str,
        minutes: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        base = deterministic_int(20, 80, tenant_id, inputs, metric_name)
        points = [float(base + (i * 3) % 17) for i in range(min(minutes // 5 or 1, 24))]
        return {
            "resource_uri": resource_uri or "/subscriptions/.../resourceGroups/rg-prod/providers/Microsoft.Compute/virtualMachines/vm-api-1",
            "metric_name": metric_name,
            "minutes": minutes,
            "point_count": len(points),
            "aggregate": {
                "count": len(points),
                "min": float(base),
                "max": float(base + 30),
                "p50": float(base + 10),
                "p95": float(base + 25),
                "p99": float(base + 28),
            },
        }
