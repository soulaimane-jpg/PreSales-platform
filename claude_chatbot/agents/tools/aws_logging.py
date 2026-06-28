"""AWS CloudWatch Logs tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_logging.GcpLoggingTool` for AWS: filtered log
events from a CloudWatch Logs group over a time window. Uses ``boto3``
(``logs`` ``filter_log_events``) when credentials are present, else a
deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class AwsLoggingTool(Tool):
    name = "aws.logging"
    description = (
        "Query CloudWatch Logs — filtered log events from a log group by "
        "filter pattern and time window. Returns the first N events."
    )
    requires_integration = "aws_logging"
    input_schema = {
        "type": "object",
        "properties": {
            "log_group": {"type": "string", "description": "CloudWatch Logs group name"},
            "filter": {"type": "string", "description": "CloudWatch filter pattern"},
            "limit": {"type": "integer", "default": 25},
            "minutes": {"type": "integer", "default": 60},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_aws_creds(tenant_id)
        log_group = inputs.get("log_group")
        flt = inputs.get("filter") or "?ERROR ?Exception ?timeout"
        limit = max(1, min(int(inputs.get("limit") or 25), 100))
        minutes = int(inputs.get("minutes") or 60)

        if not creds.configured or not log_group:
            return ToolResult(
                status="ok",
                data=self._mock(log_group, flt, limit, minutes, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import datetime, timedelta, timezone

            def _fetch() -> List[Dict[str, Any]]:
                client = aws_session(creds).client("logs")
                start_ms = int(
                    (datetime.now(timezone.utc) - timedelta(minutes=minutes)).timestamp()
                    * 1000
                )
                resp = client.filter_log_events(
                    logGroupName=log_group,
                    startTime=start_ms,
                    filterPattern=flt,
                    limit=limit,
                )
                events: List[Dict[str, Any]] = []
                for e in resp.get("events", [])[:limit]:
                    events.append(
                        {
                            "timestamp": e.get("timestamp"),
                            "log_stream": e.get("logStreamName"),
                            "message": e.get("message"),
                        }
                    )
                return events

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "log_group": log_group,
                    "filter": flt,
                    "entries": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        log_group: Optional[str],
        flt: str,
        limit: int,
        minutes: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        msgs = [
            "ERROR 503 from upstream service api-prod",
            "Task timed out after 30.00 seconds (Lambda)",
            "OutOfMemoryError: container killed (ECS task)",
            "RDS failover: writer endpoint switched",
            "Throttling: Rate exceeded calling DynamoDB",
        ]
        entries = [
            {
                "timestamp": utc_ago(minutes=int((minutes / max(limit, 1)) * i)),
                "log_stream": deterministic_choice(
                    ["api/0", "worker/1", "scheduler/0"], tenant_id, inputs, f"s{i}"
                ),
                "message": deterministic_choice(msgs, tenant_id, inputs, f"m{i}"),
            }
            for i in range(min(limit, 8))
        ]
        return {
            "log_group": log_group or "/aws/ecs/api-prod",
            "filter": flt,
            "entries": entries,
            "count": len(entries),
            "approx_total_in_window": deterministic_int(
                50, 4000, tenant_id, inputs, "tot"
            ),
        }
