"""Azure RBAC tool — role-assignment summary + over-privileged detection.

Mirrors :class:`agents.tools.gcp_iam.GcpIamTool` for Azure. Uses
``azure-mgmt-authorization`` (role assignments + definitions) when configured,
else a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._azure_creds import azure_credential, get_azure_creds
from ._mock_helpers import deterministic_choice, deterministic_int

_PRIVILEGED_ROLES = {"Owner", "Contributor", "User Access Administrator"}


class AzureIamTool(Tool):
    name = "azure.iam"
    description = (
        "Inspect Azure RBAC role assignments, flag privileged principals "
        "(Owner / Contributor / User Access Administrator)."
    )
    requires_integration = "azure_iam"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["summary", "risky_bindings", "assignments"],
            },
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "summary").lower()
        creds = get_azure_creds(tenant_id)

        if not creds.configured:
            return ToolResult(
                status="ok", data=self._mock(action, tenant_id, inputs), mock=True
            )

        try:
            def _fetch() -> Dict[str, Any]:
                from azure.mgmt.authorization import AuthorizationManagementClient

                client = AuthorizationManagementClient(
                    azure_credential(creds), creds.subscription_id
                )
                role_names: Dict[str, str] = {}

                def _role_name(rdid: Optional[str]) -> str:
                    if not rdid:
                        return "?"
                    if rdid not in role_names:
                        try:
                            rd = client.role_definitions.get_by_id(rdid)
                            role_names[rdid] = rd.role_name or "?"
                        except Exception:  # noqa: BLE001
                            role_names[rdid] = "?"
                    return role_names[rdid]

                assignments: List[Dict[str, Any]] = []
                for ra in client.role_assignments.list_for_subscription():
                    assignments.append(
                        {
                            "principal_id": ra.principal_id,
                            "principal_type": getattr(ra, "principal_type", None),
                            "role": _role_name(ra.role_definition_id),
                            "scope": ra.scope,
                        }
                    )
                    if len(assignments) >= 200:
                        break
                return {"assignments": assignments}

            raw = await asyncio.to_thread(_fetch)
            assignments = raw["assignments"]
            risky = [a for a in assignments if a["role"] in _PRIVILEGED_ROLES]
            payload: Dict[str, Any] = {
                "action": action,
                "assignment_count": len(assignments),
                "risky_bindings": risky,
                "risky_count": len(risky),
            }
            if action == "assignments":
                payload["assignments"] = assignments
            elif action == "risky_bindings":
                payload["assignments"] = risky
            return ToolResult(status="ok", data=payload, mock=False)
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self, action: str, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> Dict[str, Any]:
        assignments = [
            {"principal_id": "11111111-...", "principal_type": "User", "role": "Owner", "scope": "/subscriptions/sub"},
            {"principal_id": "22222222-...", "principal_type": "ServicePrincipal", "role": "Contributor", "scope": "/subscriptions/sub"},
            {"principal_id": "33333333-...", "principal_type": "Group", "role": "Reader", "scope": "/subscriptions/sub"},
            {"principal_id": "44444444-...", "principal_type": "ServicePrincipal", "role": "User Access Administrator", "scope": "/subscriptions/sub"},
        ]
        risky = [a for a in assignments if a["role"] in _PRIVILEGED_ROLES]
        if action == "assignments":
            shown = assignments
        elif action == "risky_bindings":
            shown = risky
        else:
            shown = None
        payload: Dict[str, Any] = {
            "action": action,
            "assignment_count": len(assignments),
            "risky_bindings": risky,
            "risky_count": len(risky),
            "privileged_principals": deterministic_int(2, 9, tenant_id, inputs, "priv"),
            "sample_role": deterministic_choice(
                ["Owner", "Contributor", "Reader"], tenant_id, inputs, "role"
            ),
        }
        if shown is not None:
            payload["assignments"] = shown
        return payload
