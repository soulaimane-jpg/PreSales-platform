"""AWS CloudTrail tool (live + mock fallback).

Mirrors :class:`agents.tools.gcp_audit.GcpAuditTool` for AWS: management-event
history (who did what, when) filtered by actor / event name and time window.
Uses ``boto3`` (``cloudtrail`` ``lookup_events``) when credentials are present,
else a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_choice, utc_ago


class AwsAuditTool(Tool):
    name = "aws.audit"
    description = (
        "Query AWS CloudTrail management events (console/API actions). "
        "Filters by username, event name and time window."
    )
    requires_integration = "aws_audit"
    input_schema = {
        "type": "object",
        "properties": {
            "actor": {"type": "string", "description": "IAM username / principal"},
            "event_name": {"type": "string", "description": "e.g. RunInstances"},
            "minutes": {"type": "integer", "default": 1440},
            "limit": {"type": "integer", "default": 25},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        creds = get_aws_creds(tenant_id)
        actor = inputs.get("actor")
        event_name = inputs.get("event_name")
        minutes = int(inputs.get("minutes") or 1440)
        limit = max(1, min(int(inputs.get("limit") or 25), 100))

        if not creds.configured:
            return ToolResult(
                status="ok",
                data=self._mock(actor, event_name, minutes, limit, tenant_id, inputs),
                mock=True,
            )

        try:
            from datetime import datetime, timedelta, timezone

            def _fetch() -> List[Dict[str, Any]]:
                client = aws_session(creds).client("cloudtrail")
                attrs = []
                if event_name:
                    attrs.append({"AttributeKey": "EventName", "AttributeValue": event_name})
                elif actor:
                    attrs.append({"AttributeKey": "Username", "AttributeValue": actor})
                kwargs: Dict[str, Any] = {
                    "StartTime": datetime.now(timezone.utc) - timedelta(minutes=minutes),
                    "EndTime": datetime.now(timezone.utc),
                    "MaxResults": min(limit, 50),
                }
                if attrs:
                    kwargs["LookupAttributes"] = attrs
                resp = client.lookup_events(**kwargs)
                events: List[Dict[str, Any]] = []
                for e in resp.get("Events", [])[:limit]:
                    events.append(
                        {
                            "event_name": e.get("EventName"),
                            "username": e.get("Username"),
                            "event_time": (
                                e["EventTime"].isoformat() if e.get("EventTime") else None
                            ),
                            "event_source": e.get("EventSource"),
                            "resources": [
                                r.get("ResourceName") for r in e.get("Resources", [])
                            ],
                        }
                    )
                return events

            data = await asyncio.to_thread(_fetch)
            return ToolResult(
                status="ok",
                data={
                    "actor": actor,
                    "event_name": event_name,
                    "events": data,
                    "count": len(data),
                },
                mock=False,
            )
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        actor: Optional[str],
        event_name: Optional[str],
        minutes: int,
        limit: int,
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        names = [
            "RunInstances",
            "CreateAccessKey",
            "PutBucketPolicy",
            "AttachRolePolicy",
            "ConsoleLogin",
        ]
        actors = ["ci-deployer", "ops-admin", "root", "terraform-sa"]
        events = [
            {
                "event_name": event_name
                or deterministic_choice(names, tenant_id, inputs, f"n{i}"),
                "username": actor
                or deterministic_choice(actors, tenant_id, inputs, f"u{i}"),
                "event_time": utc_ago(minutes=int((minutes / max(limit, 1)) * i)),
                "event_source": deterministic_choice(
                    ["ec2.amazonaws.com", "iam.amazonaws.com", "s3.amazonaws.com"],
                    tenant_id,
                    inputs,
                    f"src{i}",
                ),
                "resources": [],
            }
            for i in range(min(limit, 6))
        ]
        return {
            "actor": actor,
            "event_name": event_name,
            "events": events,
            "count": len(events),
        }
