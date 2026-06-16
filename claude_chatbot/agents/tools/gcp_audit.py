"""GCP Cloud Audit Logs tool (wraps Logging API with audit filter)."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from .gcp_logging import GcpLoggingTool


class GcpAuditTool(Tool):
    name = "gcp.audit"
    description = (
        "Query GCP Cloud Audit Logs (Admin Activity / Data Access / "
        "System Event). Filters by actor, resource and time window."
    )
    requires_integration = "gcp_audit"
    input_schema = {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "actor": {"type": "string"},
            "resource_type": {"type": "string"},
            "minutes": {"type": "integer", "default": 1440},
            "limit": {"type": "integer", "default": 25},
        },
    }

    def __init__(self, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        # Internal delegate — we reuse the logging client, but build our
        # own audit filter so the LLM never has to author one.
        self._logging = GcpLoggingTool(settings=self.settings)

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        parts = ['logName:"cloudaudit.googleapis.com"']
        if inputs.get("actor"):
            parts.append(
                f'protoPayload.authenticationInfo.principalEmail="{inputs["actor"]}"'
            )
        if inputs.get("resource_type"):
            parts.append(f'resource.type="{inputs["resource_type"]}"')
        flt = " AND ".join(parts)
        result = await self._logging._run(
            tenant_id,
            {
                "project_id": inputs.get("project_id"),
                "filter": flt,
                "minutes": int(inputs.get("minutes") or 1440),
                "limit": int(inputs.get("limit") or 25),
            },
        )
        # Rebrand with our own tool name + audit-shaped wrapper.
        result.tool = self.name
        if isinstance(result.data, dict):
            result.data = {"audit_filter": flt, **result.data}
        return result
