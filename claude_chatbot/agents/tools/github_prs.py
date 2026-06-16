"""GitHub Pull Requests tool — list, get, comment.

Opening a PR is intentionally *not* exposed automatically: per the
multi-agent spec, the assistant only suggests changes; humans approve.
"""

from __future__ import annotations

from typing import Any, Dict, Optional

import httpx

from ..base import Tool, ToolResult
from ._github import get_github_token, github_client
from ._mock_helpers import deterministic_choice, deterministic_int, utc_ago


class GithubPrsTool(Tool):
    name = "github.prs"
    description = "List GitHub pull requests for a repo, fetch one PR's details, or post a comment."
    requires_integration = "github"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {"type": "string", "enum": ["list", "get", "comment"]},
            "repo": {"type": "string", "description": "owner/repo"},
            "state": {"type": "string", "enum": ["open", "closed", "all"]},
            "number": {"type": "integer"},
            "body": {"type": "string"},
        },
        "required": ["action"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "list").lower()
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
                if action == "list":
                    params = {"state": inputs.get("state") or "open", "per_page": 20}
                    resp = await client.get(f"/repos/{repo}/pulls", params=params)
                    resp.raise_for_status()
                    prs = [
                        {
                            "number": p["number"],
                            "title": p["title"],
                            "state": p["state"],
                            "user": (p.get("user") or {}).get("login"),
                            "draft": p.get("draft", False),
                            "created_at": p.get("created_at"),
                            "updated_at": p.get("updated_at"),
                            "html_url": p.get("html_url"),
                        }
                        for p in resp.json()
                    ]
                    return ToolResult(status="ok", data={"repo": repo, "prs": prs})
                if action == "get":
                    num = int(inputs["number"])
                    resp = await client.get(f"/repos/{repo}/pulls/{num}")
                    resp.raise_for_status()
                    return ToolResult(status="ok", data=resp.json())
                if action == "comment":
                    num = int(inputs["number"])
                    body = inputs.get("body") or ""
                    resp = await client.post(
                        f"/repos/{repo}/issues/{num}/comments", json={"body": body}
                    )
                    resp.raise_for_status()
                    j = resp.json()
                    return ToolResult(
                        status="ok",
                        data={"id": j.get("id"), "html_url": j.get("html_url")},
                    )
                return ToolResult(status="error", error=f"unknown action {action}")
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
        if action == "comment":
            return {
                "id": deterministic_int(100000, 999999, tenant_id, inputs, "c"),
                "html_url": f"https://github.com/{repo or 'example/repo'}/pull/0#comment-mock",
            }
        if action == "get":
            return {
                "number": int(inputs.get("number") or 1),
                "title": "Bump base image to fix CVE-2024-1234",
                "state": "open",
                "user": {"login": "ci-bot"},
                "draft": False,
                "additions": deterministic_int(1, 200, tenant_id, inputs, "add"),
                "deletions": deterministic_int(1, 80, tenant_id, inputs, "del"),
                "html_url": f"https://github.com/{repo or 'example/repo'}/pull/{inputs.get('number') or 1}",
            }
        return {
            "repo": repo or "example/repo",
            "prs": [
                {
                    "number": i,
                    "title": deterministic_choice(
                        [
                            "Add tracing",
                            "Fix flaky test",
                            "Refactor router",
                            "Bump deps",
                        ],
                        tenant_id,
                        inputs,
                        f"t{i}",
                    ),
                    "state": "open",
                    "user": "ci-bot" if i % 2 else "dev@example.com",
                    "updated_at": utc_ago(hours=i * 4),
                }
                for i in range(1, 5)
            ],
        }
