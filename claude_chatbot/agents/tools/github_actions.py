"""GitHub Actions tool — list workflow runs, fetch one run's status."""

from __future__ import annotations

from typing import Any, Dict, Optional

import httpx

from ..base import Tool, ToolResult
from ._github import get_github_token, github_client
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class GithubActionsTool(Tool):
    name = "github.actions"
    description = (
        "List GitHub Actions workflow runs and inspect one run's status / conclusion."
    )
    requires_integration = "github"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["list_runs", "get_run"]},
            "repo": {"type": "string", "description": "owner/repo"},
            "workflow": {"type": "string"},
            "run_id": {"type": "integer"},
            "status": {"type": "string"},
        },
        "required": ["action"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "list_runs").lower()
        token = get_github_token(tenant_id)
        repo = inputs.get("repo") or ""
        if not token:
            return ToolResult(
                status="ok", data=self._mock(action, repo, inputs, tenant_id), mock=True
            )
        try:
            async with github_client(
                token, timeout=self.settings.tool_timeout_s
            ) as client:
                if action == "get_run":
                    rid = int(inputs["run_id"])
                    resp = await client.get(f"/repos/{repo}/actions/runs/{rid}")
                    resp.raise_for_status()
                    return ToolResult(status="ok", data=resp.json())
                params: Dict[str, Any] = {"per_page": 20}
                if inputs.get("status"):
                    params["status"] = inputs["status"]
                if inputs.get("workflow"):
                    resp = await client.get(
                        f"/repos/{repo}/actions/workflows/{inputs['workflow']}/runs",
                        params=params,
                    )
                else:
                    resp = await client.get(
                        f"/repos/{repo}/actions/runs", params=params
                    )
                resp.raise_for_status()
                runs = [
                    {
                        "id": r["id"],
                        "name": r.get("name"),
                        "status": r.get("status"),
                        "conclusion": r.get("conclusion"),
                        "created_at": r.get("created_at"),
                        "head_branch": r.get("head_branch"),
                        "html_url": r.get("html_url"),
                    }
                    for r in resp.json().get("workflow_runs", [])
                ]
                return ToolResult(status="ok", data={"repo": repo, "runs": runs})
        except httpx.HTTPStatusError as exc:
            return ToolResult(
                status="error",
                error=f"github http {exc.response.status_code}: {exc.response.text[:200]}",
            )
        except Exception as exc:
            return ToolResult(status="error", error=str(exc))

    def _mock(
        self, action: str, repo: str, inputs: Dict[str, Any], tenant_id: Optional[str]
    ) -> Dict[str, Any]:
        if action == "get_run":
            return {
                "id": int(inputs.get("run_id") or 1),
                "name": "Deploy",
                "status": deterministic_choice(
                    ["completed", "in_progress", "queued"], tenant_id, inputs, "st"
                ),
                "conclusion": deterministic_choice(
                    ["success", "failure", "cancelled"], tenant_id, inputs, "co"
                ),
                "head_branch": "main",
                "html_url": f"https://github.com/{repo or 'example/repo'}/actions/runs/{inputs.get('run_id') or 1}",
            }
        return {
            "repo": repo or "example/repo",
            "runs": [
                {
                    "id": deterministic_int(10000, 999999, tenant_id, inputs, f"r{i}"),
                    "name": deterministic_choice(
                        ["Deploy", "CI", "Lint", "E2E"], tenant_id, inputs, f"n{i}"
                    ),
                    "status": "completed",
                    "conclusion": deterministic_choice(
                        ["success", "success", "failure"], tenant_id, inputs, f"c{i}"
                    ),
                    "created_at": utc_ago(hours=i),
                    "head_branch": "main",
                }
                for i in range(1, 5)
            ],
        }
