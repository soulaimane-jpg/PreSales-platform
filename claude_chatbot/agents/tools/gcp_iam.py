"""GCP IAM tool — policy summary + over-privileged role detection."""

from __future__ import annotations

import asyncio
from typing import Any, Dict, List, Optional

from ..base import Tool, ToolResult
from ._gcp_creds import get_gcp_creds
from ._mock_helpers import deterministic_choice, deterministic_int

_RISKY_ROLES = {
    "roles/owner",
    "roles/editor",
    "roles/iam.securityAdmin",
    "roles/iam.serviceAccountTokenCreator",
    "roles/iam.serviceAccountKeyAdmin",
    "roles/resourcemanager.projectIamAdmin",
}


class GcpIamTool(Tool):
    name = "gcp.iam"
    description = (
        "Inspect IAM bindings, identify over-privileged principals and dormant SAs."
    )
    requires_integration = "gcp_iam"
    input_schema = {
        "type": "object",
        "properties": {
            "project_id": {"type": "string"},
            "action": {
                "type": "string",
                "enum": ["summary", "risky_bindings", "service_accounts"],
            },
        },
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "summary").lower()
        creds = get_gcp_creds(tenant_id)
        project_id = inputs.get("project_id") or creds.project_id

        if not creds.configured or not project_id:
            return ToolResult(
                status="ok",
                data=self._mock(action, project_id, tenant_id, inputs),
                mock=True,
            )

        try:
            from google.oauth2 import service_account
            from googleapiclient import discovery

            sa_creds = service_account.Credentials.from_service_account_file(
                creds.service_account_path
            )

            def _fetch() -> Dict[str, Any]:
                crm = discovery.build(
                    "cloudresourcemanager",
                    "v1",
                    credentials=sa_creds,
                    cache_discovery=False,
                )
                policy = (
                    crm.projects()
                    .getIamPolicy(
                        resource=project_id,
                        body={"options": {"requestedPolicyVersion": 3}},
                    )
                    .execute()
                )
                bindings: List[Dict[str, Any]] = []
                for b in policy.get("bindings", []) or []:
                    bindings.append(
                        {"role": b.get("role"), "members": b.get("members", [])}
                    )
                return {"bindings": bindings, "etag": policy.get("etag")}

            data = await asyncio.to_thread(_fetch)
            risky: List[Dict[str, Any]] = []
            for b in data["bindings"]:
                if b["role"] in _RISKY_ROLES:
                    risky.append(b)
            payload = {
                "project_id": project_id,
                "bindings": data["bindings"],
                "binding_count": len(data["bindings"]),
                "risky_bindings": risky,
                "risky_count": len(risky),
            }
            if action == "risky_bindings":
                payload["bindings"] = risky
            return ToolResult(status="ok", data=payload, mock=False)
        except Exception as exc:
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self,
        action: str,
        project_id: Optional[str],
        tenant_id: Optional[str],
        inputs: Dict[str, Any],
    ) -> Dict[str, Any]:
        bindings = [
            {
                "role": "roles/owner",
                "members": ["user:ceo@example.com", "user:cto@example.com"],
            },
            {
                "role": "roles/editor",
                "members": ["serviceAccount:ci-deployer@prj.iam.gserviceaccount.com"],
            },
            {"role": "roles/viewer", "members": ["group:everyone@example.com"]},
            {
                "role": "roles/iam.serviceAccountTokenCreator",
                "members": ["serviceAccount:legacy-sa@prj.iam.gserviceaccount.com"],
            },
        ]
        risky = [b for b in bindings if b["role"] in _RISKY_ROLES]
        if action == "service_accounts":
            sas = [
                {
                    "email": f"sa-{i}@{project_id or 'prj'}.iam.gserviceaccount.com",
                    "disabled": False,
                    "last_authenticated_days": deterministic_int(
                        0, 220, tenant_id, inputs, f"sa{i}"
                    ),
                    "role": deterministic_choice(
                        ["roles/editor", "roles/viewer", "roles/storage.admin"],
                        tenant_id,
                        inputs,
                        f"sar{i}",
                    ),
                }
                for i in range(1, 5)
            ]
            return {
                "project_id": project_id,
                "service_accounts": sas,
                "dormant_count": sum(
                    1 for s in sas if s["last_authenticated_days"] > 90
                ),
            }
        return {
            "project_id": project_id,
            "bindings": bindings if action != "risky_bindings" else risky,
            "binding_count": len(bindings),
            "risky_bindings": risky,
            "risky_count": len(risky),
        }
