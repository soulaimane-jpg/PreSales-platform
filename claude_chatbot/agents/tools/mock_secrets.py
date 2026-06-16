"""Mock secret manager tool."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_int, utc_ago


class MockSecretsTool(Tool):
    name = "secrets"
    description = "Inspect secret metadata (never values) — rotation status, last access (mocked)."
    is_mock = True
    requires_integration = "secret_manager"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["list", "describe"]},
            "name": {"type": "string"},
        },
        "required": ["action"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "list").lower()
        if action == "describe":
            return ToolResult(
                status="ok",
                data={
                    "name": inputs.get("name") or "unknown-secret",
                    "last_rotated_at": utc_ago(
                        days=deterministic_int(3, 120, tenant_id, inputs, "rot")
                    ),
                    "next_rotation_due_at": utc_ago(
                        days=-deterministic_int(1, 30, tenant_id, inputs, "due")
                    ),
                    "versions": deterministic_int(1, 6, tenant_id, inputs, "vers"),
                    "accessors_30d": deterministic_int(1, 12, tenant_id, inputs, "acc"),
                },
                mock=True,
            )
        return ToolResult(
            status="ok",
            data={
                "secrets": [
                    {
                        "name": "prod/db/pg-password",
                        "rotation_days_left": deterministic_int(
                            -5, 60, tenant_id, inputs, "s1"
                        ),
                    },
                    {
                        "name": "prod/api/stripe-key",
                        "rotation_days_left": deterministic_int(
                            -5, 60, tenant_id, inputs, "s2"
                        ),
                    },
                    {
                        "name": "prod/svc/internal-jwt",
                        "rotation_days_left": deterministic_int(
                            -5, 60, tenant_id, inputs, "s3"
                        ),
                    },
                ]
            },
            mock=True,
        )
