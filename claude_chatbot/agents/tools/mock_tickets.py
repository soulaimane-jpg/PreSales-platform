"""Mock ticketing tool (Jira / ServiceNow placeholder)."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago, utc_now


class MockTicketsTool(Tool):
    name = "tickets"
    description = "Create or query operational tickets (mocked Jira-style)."
    is_mock = True
    requires_integration = "tickets"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["create", "search", "get"]},
            "title": {"type": "string"},
            "description": {"type": "string"},
            "priority": {"type": "string"},
            "labels": {"type": "array", "items": {"type": "string"}},
            "query": {"type": "string"},
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "search").lower()
        if action == "create":
            ticket_id = (
                f"OPS-{deterministic_int(1000, 9999, tenant_id, inputs, 'create')}"
            )
            return ToolResult(
                status="ok",
                data={
                    "id": ticket_id,
                    "title": inputs.get("title") or "Operational follow-up",
                    "priority": inputs.get("priority") or "P3",
                    "labels": inputs.get("labels") or [],
                    "status": "Open",
                    "created_at": utc_now(),
                    "url": f"https://example.atlassian.net/browse/{ticket_id}",
                },
                mock=True,
            )
        statuses = ["Open", "In Progress", "Blocked", "Done"]
        sample = [
            {
                "id": f"OPS-{deterministic_int(1000, 9999, tenant_id, inputs, f'item-{i}')}",
                "title": f"{inputs.get('query', 'Investigation')} #{i}",
                "status": deterministic_choice(
                    statuses, tenant_id, inputs, f"status-{i}"
                ),
                "updated_at": utc_ago(hours=i * 4),
            }
            for i in range(1, 4)
        ]
        return ToolResult(status="ok", data={"results": sample}, mock=True)
