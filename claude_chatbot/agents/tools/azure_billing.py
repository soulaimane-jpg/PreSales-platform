"""Azure Cost Management tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_billing.GcpBillingTool` for Azure (Cost
Management is the Azure billing/cost API). Uses ``azure-mgmt-costmanagement``
when a subscription + service principal are configured, else a deterministic
mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class AzureBillingTool(Tool):
    name = "azure.billing"
    description = (
        "Query Azure Cost Management — current MTD spend, top services, "
        "per-resource-group breakdowns and recent cost anomalies."
    )
    requires_integration = "azure_billing"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["summary", "by_service", "by_resource_group", "anomalies"],
            },
            "lookback_days": {"type": "integer", "minimum": 1, "maximum": 90},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "summary").lower()
        lookback = max(1, min(int(inputs.get("lookback_days") or 30), 90))
        creds = get_azure_creds(tenant_id)

        if not creds.configured or action == "anomalies":
            # Cost Management has no simple anomalies query; always mock that view.
            return ToolResult(
                status="ok",
                data=self._mock(action, tenant_id, inputs, lookback),
                mock=True,
            )

        try:
            def _fetch() -> Dict[str, Any]:
                from azure.mgmt.costmanagement import CostManagementClient
                from azure.mgmt.costmanagement.models import (
                    QueryAggregation,
                    QueryDataset,
                    QueryDefinition,
                    QueryGrouping,
                )

                client = CostManagementClient(azure_credential(creds))
                scope = f"/subscriptions/{creds.subscription_id}"
                dim = "ServiceName" if action in ("summary", "by_service") else "ResourceGroupName"
                query = QueryDefinition(
                    type="ActualCost",
                    timeframe="MonthToDate",
                    dataset=QueryDataset(
                        granularity="None",
                        aggregation={
                            "totalCost": QueryAggregation(name="Cost", function="Sum")
                        },
                        grouping=[QueryGrouping(type="Dimension", name=dim)],
                    ),
                )
                result = client.query.usage(scope, query)
                cols = [c.name for c in (result.columns or [])]
                ci_cost = cols.index("Cost") if "Cost" in cols else 0
                ci_key = cols.index(dim) if dim in cols else 1
                rows: List[Dict[str, Any]] = []
                for r in result.rows or []:
                    rows.append({"key": r[ci_key], "cost_usd": float(r[ci_cost])})
                return {"dim": dim, "rows": rows}

            raw = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok", data=self._shape_live(action, lookback, raw), mock=False
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    @staticmethod
    def _shape_live(action: str, lookback: int, raw: Dict[str, Any]) -> Dict[str, Any]:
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
        if action == "by_resource_group":
            return {
                "currency": "USD",
                "lookback_days": lookback,
                "by_resource_group": [
                    {"resource_group": r["key"], "cost_usd": round(r["cost_usd"], 2)}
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

    def _mock(
        self,
        action: str,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
        lookback: int,
    ) -> Dict[str, Any]:
        services = [
            ("Virtual Machines", deterministic_int(4000, 18000, tenant_id, inputs, "vm")),
            ("Azure SQL Database", deterministic_int(900, 5200, tenant_id, inputs, "sql")),
            ("Storage", deterministic_int(200, 2400, tenant_id, inputs, "stg")),
            ("Azure Kubernetes Service", deterministic_int(1200, 7000, tenant_id, inputs, "aks")),
            ("App Service", deterministic_int(300, 3000, tenant_id, inputs, "app")),
            ("Log Analytics", deterministic_int(80, 900, tenant_id, inputs, "log")),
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
        if action == "by_resource_group":
            return {
                "currency": "USD",
                "lookback_days": lookback,
                "by_resource_group": [
                    {"resource_group": "rg-prod-main", "cost_usd": total},
                    {
                        "resource_group": "rg-prod-data",
                        "cost_usd": deterministic_int(2000, 12000, tenant_id, inputs, "rg2"),
                    },
                    {
                        "resource_group": "rg-staging",
                        "cost_usd": deterministic_int(500, 3500, tenant_id, inputs, "rg3"),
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
                                "VM Scale Set scaled out on CPU pressure",
                                "SQL DB bumped to a higher service tier",
                                "egress spike from new Front Door route",
                                "Log Analytics ingestion volume increased",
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
