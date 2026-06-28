"""AWS Cost Explorer tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_billing.GcpBillingTool` for AWS: month-to-date
spend, per-service / per-account breakdowns and recent cost anomalies. Uses
``boto3`` (Cost Explorer ``ce``) when AWS credentials are present, otherwise a
deterministic mock so the FinOps specialist still has something to reason about.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class AwsBillingTool(Tool):
    name = "aws.billing"
    description = (
        "Query AWS Cost Explorer — current MTD spend, top services, "
        "per-account breakdowns and recent cost anomalies."
    )
    requires_integration = "aws_billing"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["summary", "by_service", "by_account", "anomalies"],
                "description": "Which view of billing to return.",
            },
            "lookback_days": {"type": "integer", "minimum": 1, "maximum": 90},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "summary").lower()
        lookback = max(1, min(int(inputs.get("lookback_days") or 30), 90))
        creds = get_aws_creds(tenant_id)

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(action, tenant_id, inputs, lookback),
                mock=True,
            )

        try:
            from datetime import date, timedelta

            def _fetch() -> Dict[str, Any]:
                # Cost Explorer is a global service pinned to us-east-1.
                client = aws_session(creds, default_region="us-east-1").client("ce")
                end = date.today()
                start = end - timedelta(days=lookback)
                period = {"Start": start.isoformat(), "End": end.isoformat()}
                if action == "anomalies":
                    resp = client.get_anomalies(
                        DateInterval={
                            "StartDate": start.isoformat(),
                            "EndDate": end.isoformat(),
                        }
                    )
                    anomalies = [
                        {
                            "service": (a.get("RootCauses") or [{}])[0].get("Service"),
                            "impact_usd": float(
                                (a.get("Impact") or {}).get("TotalImpact") or 0
                            ),
                            "start": a.get("AnomalyStartDate"),
                            "end": a.get("AnomalyEndDate"),
                        }
                        for a in resp.get("Anomalies", [])
                    ]
                    return {"lookback_days": lookback, "anomalies": anomalies}

                group_by = (
                    "SERVICE" if action in ("summary", "by_service") else "LINKED_ACCOUNT"
                )
                resp = client.get_cost_and_usage(
                    TimePeriod=period,
                    Granularity="MONTHLY",
                    Metrics=["UnblendedCost"],
                    GroupBy=[{"Type": "DIMENSION", "Key": group_by}],
                )
                rows: List[Dict[str, Any]] = []
                for result in resp.get("ResultsByTime", []):
                    for g in result.get("Groups", []):
                        amount = float(
                            g.get("Metrics", {})
                            .get("UnblendedCost", {})
                            .get("Amount", 0)
                        )
                        rows.append({"key": g.get("Keys", ["?"])[0], "cost_usd": amount})
                return {"group_by": group_by, "rows": rows}

            raw = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data=self._shape_live(action, lookback, raw),
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    # ------------------------------------------------------------------

    @staticmethod
    def _shape_live(action: str, lookback: int, raw: Dict[str, Any]) -> Dict[str, Any]:
        if action == "anomalies":
            return raw
        rows = sorted(raw.get("rows", []), key=lambda r: -r["cost_usd"])
        total = sum(r["cost_usd"] for r in rows) or 0.0
        if action == "by_service":
            return {
                "currency": "USD",
                "lookback_days": lookback,
                "total_usd": round(total, 2),
                "by_service": [
                    {
                        "service": r["key"],
                        "cost_usd": round(r["cost_usd"], 2),
                        "pct": round(100 * r["cost_usd"] / total, 1) if total else 0,
                    }
                    for r in rows
                ],
            }
        if action == "by_account":
            return {
                "currency": "USD",
                "lookback_days": lookback,
                "by_account": [
                    {"account_id": r["key"], "cost_usd": round(r["cost_usd"], 2)}
                    for r in rows
                ],
            }
        return {
            "currency": "USD",
            "lookback_days": lookback,
            "mtd_usd": round(total, 2),
            "forecast_usd": round(total * (30 / max(1, lookback)), 2),
            "top_services": [r["key"] for r in rows[:3]],
        }

    # ------------------------------------------------------------------

    def _mock(
        self,
        action: str,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
        lookback: int,
    ) -> Dict[str, Any]:
        services = [
            ("Amazon EC2", deterministic_int(4000, 18000, tenant_id, inputs, "ec2")),
            ("Amazon RDS", deterministic_int(900, 5200, tenant_id, inputs, "rds")),
            ("Amazon S3", deterministic_int(200, 2400, tenant_id, inputs, "s3")),
            ("AWS Lambda", deterministic_int(100, 1800, tenant_id, inputs, "lambda")),
            ("Amazon EKS", deterministic_int(1200, 7000, tenant_id, inputs, "eks")),
            ("AmazonCloudWatch", deterministic_int(80, 900, tenant_id, inputs, "cw")),
        ]
        total = sum(c for _, c in services)
        if action == "by_service":
            return {
                "currency": "USD",
                "lookback_days": lookback,
                "total_usd": total,
                "by_service": [
                    {"service": s, "cost_usd": c, "pct": round(100 * c / total, 1)}
                    for s, c in sorted(services, key=lambda x: -x[1])
                ],
            }
        if action == "by_account":
            return {
                "currency": "USD",
                "lookback_days": lookback,
                "by_account": [
                    {"account_id": "111122223333", "cost_usd": total},
                    {
                        "account_id": "444455556666",
                        "cost_usd": deterministic_int(2000, 12000, tenant_id, inputs, "a2"),
                    },
                    {
                        "account_id": "777788889999",
                        "cost_usd": deterministic_int(500, 3500, tenant_id, inputs, "a3"),
                    },
                ],
            }
        if action == "anomalies":
            return {
                "lookback_days": lookback,
                "anomalies": [
                    {
                        "service": deterministic_choice(
                            [s for s, _ in services], tenant_id, inputs, "an"
                        ),
                        "impact_usd": deterministic_int(120, 5400, tenant_id, inputs, "imp"),
                        "detected_at": utc_ago(
                            hours=deterministic_int(1, 72, tenant_id, inputs, "det")
                        ),
                        "likely_cause": deterministic_choice(
                            [
                                "Auto Scaling group doubled desired capacity",
                                "S3 request volume spiked from new pipeline",
                                "NAT gateway data-processing surge",
                                "RDS storage autoscaled to a larger tier",
                            ],
                            tenant_id,
                            inputs,
                            "cause",
                        ),
                    }
                ],
            }
        return {
            "currency": "USD",
            "lookback_days": lookback,
            "mtd_usd": total,
            "forecast_usd": int(total * (30 / max(1, lookback))),
            "top_services": [s for s, _ in sorted(services, key=lambda x: -x[1])[:3]],
        }
