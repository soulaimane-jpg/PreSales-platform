"""AWS resource inventory tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_asset.GcpAssetTool` for AWS: enumerate
resources across the account via the Resource Groups Tagging API. Uses
``boto3`` (``resourcegroupstaggingapi`` ``get_resources``) when credentials are
present, else a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_choice, deterministic_int


class AwsAssetTool(Tool):
    name = "aws.asset"
    description = "Search AWS resources across the account (Resource Groups Tagging API)."
    requires_integration = "aws_asset"
    input_schema = {
        "type": "object",
        "properties": {
            "resource_types": {
                "type": "array",
                "items": {"type": "string"},
                "description": "e.g. ['ec2:instance', 's3', 'rds:db']",
            },
            "tag_key": {"type": "string"},
            "tag_values": {"type": "array", "items": {"type": "string"}},
            "limit": {"type": "integer", "default": 50},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_aws_creds(tenant_id)
        resource_types = inputs.get("resource_types") or []
        tag_key = inputs.get("tag_key")
        tag_values = inputs.get("tag_values") or []
        limit = max(1, min(int(inputs.get("limit") or 50), 200))

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(resource_types, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            def _fetch() -> List[Dict[str, Any]]:
                client = aws_session(creds).client("resourcegroupstaggingapi")
                kwargs: Dict[str, Any] = {"ResourcesPerPage": min(limit, 100)}
                if resource_types:
                    kwargs["ResourceTypeFilters"] = resource_types
                if tag_key:
                    kwargs["TagFilters"] = [{"Key": tag_key, "Values": tag_values}]
                resp = client.get_resources(**kwargs)
                out: List[Dict[str, Any]] = []
                for r in resp.get("ResourceTagMappingList", [])[:limit]:
                    arn = r.get("ResourceARN", "")
                    parts = arn.split(":")
                    out.append(
                        {
                            "arn": arn,
                            "service": parts[2] if len(parts) > 2 else None,
                            "region": parts[3] if len(parts) > 3 else None,
                            "tags": {
                                t["Key"]: t["Value"] for t in r.get("Tags", [])
                            },
                        }
                    )
                return out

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
        catalog = resource_types or ["ec2:instance", "rds:db", "s3", "lambda:function", "eks:cluster"]
        regions = ["us-east-1", "us-west-2", "eu-west-1"]
        resources = [
            {
                "arn": f"arn:aws:{deterministic_choice(catalog, tenant_id, inputs, f'k{i}').split(':')[0]}:"
                f"{deterministic_choice(regions, tenant_id, inputs, f'r{i}')}:111122223333:resource/example-{i}",
                "service": deterministic_choice(catalog, tenant_id, inputs, f"k{i}").split(":")[0],
                "region": deterministic_choice(regions, tenant_id, inputs, f"r{i}"),
                "tags": {
                    "env": deterministic_choice(
                        ["prod", "staging", "dev"], tenant_id, inputs, f"e{i}"
                    )
                },
            }
            for i in range(min(limit, deterministic_int(8, 30, tenant_id, inputs, "tot")))
        ]
        return {"count": len(resources), "resources": resources}
