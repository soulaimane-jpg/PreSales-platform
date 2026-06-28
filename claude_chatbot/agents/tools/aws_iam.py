"""AWS IAM tool — account summary + over-privileged / dormant detection.

Mirrors :class:`agents.tools.gcp_iam.GcpIamTool` for AWS. Uses ``boto3``
(``iam``) when credentials are present, else a deterministic mock.
"""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._aws_creds import aws_session, get_aws_creds
from ._mock_helpers import deterministic_choice, deterministic_int

_ADMIN_POLICY = "arn:aws:iam::aws:policy/AdministratorAccess"


class AwsIamTool(Tool):
    name = "aws.iam"
    description = (
        "Inspect AWS IAM — account summary, principals with AdministratorAccess "
        "and dormant access keys."
    )
    requires_integration = "aws_iam"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["summary", "risky_bindings", "access_keys"],
            },
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "summary").lower()
        creds = get_aws_creds(tenant_id)

        if not creds.configured:
            return ToolResult(
                status="ok", data=self._mock(action, tenant_id, inputs), mock=True
            )

        try:
            def _fetch() -> Dict[str, Any]:
                client = aws_session(creds).client("iam")
                if action == "risky_bindings":
                    ents = client.list_entities_for_policy(PolicyArn=_ADMIN_POLICY)
                    return {
                        "admin_users": [u["UserName"] for u in ents.get("PolicyUsers", [])],
                        "admin_roles": [r["RoleName"] for r in ents.get("PolicyRoles", [])],
                        "admin_groups": [g["GroupName"] for g in ents.get("PolicyGroups", [])],
                    }
                if action == "access_keys":
                    keys: List[Dict[str, Any]] = []
                    for u in client.list_users(MaxItems=25).get("Users", []):
                        for k in client.list_access_keys(
                            UserName=u["UserName"]
                        ).get("AccessKeyMetadata", []):
                            last = client.get_access_key_last_used(
                                AccessKeyId=k["AccessKeyId"]
                            ).get("AccessKeyLastUsed", {})
                            keys.append(
                                {
                                    "user": u["UserName"],
                                    "access_key_id": k["AccessKeyId"],
                                    "status": k.get("Status"),
                                    "last_used_date": (
                                        last["LastUsedDate"].isoformat()
                                        if last.get("LastUsedDate")
                                        else None
                                    ),
                                }
                            )
                    return {"access_keys": keys}
                # summary
                summ = client.get_account_summary().get("SummaryMap", {})
                return {"summary_map": summ}

            raw = await asyncio.to_thread(_fetch)
            data = {"action": action, **raw}
            if action == "risky_bindings":
                data["risky_bindings"] = self._flatten_admins(raw)
                data["risky_count"] = len(data["risky_bindings"])
            return ToolResult(status="ok", data=data, mock=False)
        except Exception as exc:  # noqa: BLE001
            return ToolResult(status="error", error=str(exc))

    @staticmethod
    def _flatten_admins(raw: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Uniform `risky_bindings` shape across providers (principal/type/role)."""
        out: List[Dict[str, Any]] = []
        for key, ptype in (
            ("admin_users", "user"),
            ("admin_roles", "role"),
            ("admin_groups", "group"),
        ):
            for principal in raw.get(key, []) or []:
                out.append(
                    {"principal": principal, "type": ptype, "role": "AdministratorAccess"}
                )
        return out

    def _mock(
        self, action: str, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> Dict[str, Any]:
        if action == "risky_bindings":
            admins = {
                "admin_users": ["root", "break-glass-admin"],
                "admin_roles": ["OrganizationAccountAccessRole"],
                "admin_groups": ["Admins"],
            }
            risky = self._flatten_admins(admins)
            return {
                "action": action,
                **admins,
                "risky_bindings": risky,
                "risky_count": len(risky),
            }
        if action == "access_keys":
            keys = [
                {
                    "user": deterministic_choice(
                        ["ci-deployer", "legacy-svc", "ops-admin", "data-export"],
                        tenant_id,
                        inputs,
                        f"u{i}",
                    ),
                    "access_key_id": f"AKIA{deterministic_int(0x10000000, 0xFFFFFFFF, tenant_id, inputs, f'k{i}'):08X}",
                    "status": "Active",
                    "last_used_days": deterministic_int(0, 220, tenant_id, inputs, f"d{i}"),
                }
                for i in range(1, 5)
            ]
            return {
                "action": action,
                "access_keys": keys,
                "dormant_count": sum(1 for k in keys if k["last_used_days"] > 90),
            }
        return {
            "action": action,
            "summary_map": {
                "Users": deterministic_int(5, 80, tenant_id, inputs, "users"),
                "Roles": deterministic_int(10, 200, tenant_id, inputs, "roles"),
                "Policies": deterministic_int(20, 300, tenant_id, inputs, "pol"),
                "MFADevices": deterministic_int(3, 60, tenant_id, inputs, "mfa"),
                "AccountAccessKeysPresent": deterministic_int(0, 1, tenant_id, inputs, "root"),
            },
        }
