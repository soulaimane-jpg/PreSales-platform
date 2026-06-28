"""AWS Security Hub tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_scc.GcpSccTool` for AWS (Security Hub is the
AWS equivalent of Security Command Center). Uses ``boto3`` (``securityhub``
``get_findings``) when credentials are present, else a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_choice, deterministic_int


class AwsSccTool(Tool):
    name = "aws.scc"
    description = (
        "Query AWS Security Hub findings (filter by severity / state / type)."
    )
    requires_integration = "aws_security_hub"
    input_schema = {
        "type": "object",
        "properties": {
            "severity": {
                "type": "string",
                "enum": ["CRITICAL", "HIGH", "MEDIUM", "LOW"],
            },
            "state": {"type": "string", "enum": ["ACTIVE", "ARCHIVED"]},
            "category": {"type": "string", "description": "Finding type substring"},
            "limit": {"type": "integer", "default": 25},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_aws_creds(tenant_id)
        severity = (inputs.get("severity") or "HIGH").upper()
        state = (inputs.get("state") or "ACTIVE").upper()
        category = inputs.get("category")
        limit = max(1, min(int(inputs.get("limit") or 25), 100))

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(severity, state, category, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            def _fetch() -> List[Dict[str, Any]]:
                client = aws_session(creds).client("securityhub")
                filters: Dict[str, Any] = {
                    "SeverityLabel": [{"Value": severity, "Comparison": "EQUALS"}],
                    "RecordState": [{"Value": state, "Comparison": "EQUALS"}],
                }
                if category:
                    filters["Type"] = [{"Value": category, "Comparison": "PREFIX"}]
                resp = client.get_findings(Filters=filters, MaxResults=min(limit, 100))
                out: List[Dict[str, Any]] = []
                for f in resp.get("Findings", [])[:limit]:
                    out.append(
                        {
                            "id": f.get("Id"),
                            "title": f.get("Title"),
                            "type": (f.get("Types") or [None])[0],
                            "severity": (f.get("Severity") or {}).get("Label"),
                            "state": f.get("RecordState"),
                            "resource": [
                                r.get("Id") for r in f.get("Resources", [])
                            ],
                        }
                    )
                return out

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "severity": severity,
                    "state": state,
                    "findings": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        severity: str,
        state: str,
        category: Optional[str],
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        types = [
            "Software and Configuration Checks/AWS Security Best Practices/S3.2",
            "Effects/Data Exposure/Public S3 Bucket",
            "Software and Configuration Checks/Industry and Regulatory Standards",
            "TTPs/Initial Access/UnauthorizedAccess:IAMUser",
            "Effects/Resource Consumption/EC2.13 SecurityGroup open to 0.0.0.0/0",
        ]
        items = [
            {
                "id": f"arn:aws:securityhub:us-east-1:111122223333:finding/{deterministic_int(0x10000000, 0xFFFFFFFF, tenant_id, inputs, f'f{i}'):08x}",
                "title": deterministic_choice(
                    [
                        "S3 bucket allows public read",
                        "Security group permits 0.0.0.0/0 on 22",
                        "IAM user has unused access key > 90d",
                        "RDS instance is publicly accessible",
                    ],
                    tenant_id,
                    inputs,
                    f"t{i}",
                ),
                "type": category or deterministic_choice(types, tenant_id, inputs, f"c{i}"),
                "severity": severity,
                "state": state,
                "resource": [
                    deterministic_choice(
                        [
                            "arn:aws:s3:::exports-prod",
                            "arn:aws:ec2:us-east-1:111122223333:security-group/sg-0a1b",
                            "arn:aws:rds:us-east-1:111122223333:db:pg-main",
                        ],
                        tenant_id,
                        inputs,
                        f"r{i}",
                    )
                ],
            }
            for i in range(min(limit, 5))
        ]
        return {
            "severity": severity,
            "state": state,
            "count": len(items),
            "findings": items,
        }
