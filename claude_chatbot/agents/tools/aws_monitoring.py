"""AWS CloudWatch metrics tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_monitoring.GcpMonitoringTool` for AWS: query a
CloudWatch metric time-series (CPU, memory, latency, errors) and return
aggregated stats. Uses ``boto3`` (``cloudwatch``) when credentials are present,
otherwise a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_int


class AwsMonitoringTool(Tool):
    name = "aws.monitoring"
    description = (
        "Query CloudWatch metric time-series for a namespace/metric "
        "(e.g. AWS/EC2 CPUUtilization). Returns aggregated stats."
    )
    requires_integration = "aws_monitoring"
    input_schema = {
        "type": "object",
        "properties": {
            "namespace": {"type": "string", "description": "e.g. AWS/EC2, AWS/RDS"},
            "metric_name": {"type": "string", "description": "e.g. CPUUtilization"},
            "stat": {
                "type": "string",
                "enum": ["Average", "Sum", "Maximum", "Minimum", "p95", "p99"],
            },
            "minutes": {"type": "integer", "default": 60},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        namespace = inputs.get("namespace") or "AWS/EC2"
        metric_name = inputs.get("metric_name") or "CPUUtilization"
        stat = inputs.get("stat") or "Average"
        minutes = int(inputs.get("minutes") or 60)
        creds = get_aws_creds(tenant_id)

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(namespace, metric_name, stat, minutes, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import datetime, timedelta, timezone

            def _fetch() -> Dict[str, Any]:
                client = aws_session(creds).client("cloudwatch")
                end = datetime.now(timezone.utc)
                start = end - timedelta(minutes=minutes)
                resp = client.get_metric_data(
                    MetricDataQueries=[
                        {
                            "Id": "m1",
                            "MetricStat": {
                                "Metric": {
                                    "Namespace": namespace,
                                    "MetricName": metric_name,
                                },
                                "Period": max(60, (minutes // 60) * 60 or 60),
                                "Stat": stat if stat in ("Average", "Sum", "Maximum", "Minimum") else "Average",
                            },
                            "ReturnData": True,
                        }
                    ],
                    StartTime=start,
                    EndTime=end,
                )
                series = resp.get("MetricDataResults", [])
                points: List[Dict[str, Any]] = []
                for sr in series:
                    for ts, val in zip(sr.get("Timestamps", []), sr.get("Values", [])):
                        points.append({"ts": ts.isoformat(), "value": float(val)})
                return {"points": points}

            raw = await asyncio.to_thread(_fetch)
            points = raw["points"]
            return ToolResult(
                status="ok",
                data={
                    "namespace": namespace,
                    "metric_name": metric_name,
                    "stat": stat,
                    "minutes": minutes,
                    "point_count": len(points),
                    "points": points[:120],
                    "aggregate": self._aggregate([p["value"] for p in points]),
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
        namespace: str,
        metric_name: str,
        stat: str,
        minutes: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        base = deterministic_int(20, 80, tenant_id, inputs, f"{namespace}/{metric_name}")
        points = [
            {"ts": None, "value": float(base + (i * 3) % 17)}
            for i in range(min(minutes // 5 or 1, 24))
        ]
        return {
            "namespace": namespace,
            "metric_name": metric_name,
            "stat": stat,
            "minutes": minutes,
            "point_count": len(points),
            "points": points,
            "aggregate": {
                "count": len(points),
                "min": float(base),
                "max": float(base + 30),
                "p50": float(base + 10),
                "p95": float(base + 25),
                "p99": float(base + 28),
            },
        }
