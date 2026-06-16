"""GitHub repository tool — list, search code, read files, list branches."""

from __future__ import annotations

import base64
from typing import Any, Dict, Optional

import httpx

from ..base import Tool, ToolResult
from ._github import get_github_token, github_client
from ._mock_helpers import deterministic_choice, deterministic_int  # noqa: F401


class GithubRepoTool(Tool):
    name = "github.repo"
    description = (
        "Read repository data: list files in a path, fetch a file's "
        "contents, search code or list branches. Read-only."
    )
    requires_integration = "github"
    input_schema = {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": ["search_code", "get_file", "list_branches", "list_contents"],
            },
            "repo": {"type": "string", "description": "owner/repo"},
            "query": {"type": "string"},
            "path": {"type": "string"},
            "ref": {"type": "string"},
        },
        "required": ["action"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        action = (inputs.get("action") or "list_branches").lower()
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
                if action == "search_code":
                    q = inputs.get("query") or ""
                    if repo:
                        q = f"{q} repo:{repo}"
                    resp = await client.get(
                        "/search/code", params={"q": q, "per_page": 20}
                    )
                    resp.raise_for_status()
                    return ToolResult(
                        status="ok",
                        data={"query": q, "results": resp.json().get("items", [])[:20]},
                    )
                if action == "get_file":
                    path = inputs.get("path") or ""
                    params = {"ref": inputs["ref"]} if inputs.get("ref") else {}
                    resp = await client.get(
                        f"/repos/{repo}/contents/{path}", params=params
                    )
                    resp.raise_for_status()
                    j = resp.json()
                    content = j.get("content") or ""
                    if j.get("encoding") == "base64":
                        try:
                            content = base64.b64decode(content).decode(
                                "utf-8", errors="replace"
                            )
                        except Exception:
                            pass
                    return ToolResult(
                        status="ok",
                        data={
                            "repo": repo,
                            "path": path,
                            "size": j.get("size"),
                            "sha": j.get("sha"),
                            "content": content[:8000],
                        },
                    )
                if action == "list_contents":
                    path = inputs.get("path") or ""
                    resp = await client.get(f"/repos/{repo}/contents/{path}")
                    resp.raise_for_status()
                    items = resp.json()
                    if isinstance(items, dict):
                        items = [items]
                    return ToolResult(
                        status="ok",
                        data={
                            "repo": repo,
                            "path": path,
                            "items": [
                                {
                                    "name": i.get("name"),
                                    "type": i.get("type"),
                                    "size": i.get("size"),
                                }
                                for i in items[:50]
                            ],
                        },
                    )
                # list_branches
                resp = await client.get(
                    f"/repos/{repo}/branches", params={"per_page": 30}
                )
                resp.raise_for_status()
                return ToolResult(
                    status="ok",
                    data={
                        "repo": repo,
                        "branches": [
                            {"name": b["name"], "protected": b.get("protected", False)}
                            for b in resp.json()
                        ],
                    },
                )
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
        if action == "search_code":
            return {
                "query": inputs.get("query"),
                "results": [
                    {
                        "name": "main.tf",
                        "path": "infra/main.tf",
                        "repository": {"full_name": repo or "example/infra"},
                        "html_url": "https://github.com/example/infra/blob/main/main.tf",
                    },
                    {
                        "name": "deploy.yml",
                        "path": ".github/workflows/deploy.yml",
                        "repository": {"full_name": repo or "example/infra"},
                    },
                ],
            }
        if action == "get_file":
            return {
                "repo": repo,
                "path": inputs.get("path"),
                "content": "# (mock) sample file contents\n",
            }
        if action == "list_contents":
            return {
                "repo": repo,
                "path": inputs.get("path") or "",
                "items": [
                    {"name": "README.md", "type": "file", "size": 1024},
                    {"name": "infra", "type": "dir", "size": 0},
                    {"name": ".github", "type": "dir", "size": 0},
                ],
            }
        return {
            "repo": repo or "example/repo",
            "branches": [
                {"name": "main", "protected": True},
                {
                    "name": f"feature-{deterministic_int(1, 99, tenant_id, inputs, 'br')}",
                    "protected": False,
                },
            ],
        }
