"""Mock internal-docs search tool used by the Platform Engineering specialist."""

from __future__ import annotations

from typing import Any, Dict, Optional

from ..base import Tool, ToolResult
from ._mock_helpers import deterministic_choice


class MockDocsTool(Tool):
    name = "internal_docs"
    description = "Search the internal developer-platform docs (mocked)."
    is_mock = True
    requires_integration = "internal_docs"
    input_schema = {
        "type": "object",
        "properties": {"query": {"type": "string"}},
        "required": ["query"],
    }

    async def _run(
        self, tenant_id: Optional[str], inputs: Dict[str, Any]
    ) -> ToolResult:
        q = (inputs.get("query") or "").strip()
        catalog = [
            {
                "id": "doc-001",
                "title": "Service template (Go)",
                "url": "https://docs.example.com/templates/go",
                "tags": ["template", "golden-path"],
            },
            {
                "id": "doc-014",
                "title": "Backstage component onboarding",
                "url": "https://docs.example.com/backstage/onboard",
                "tags": ["idp", "backstage"],
            },
            {
                "id": "doc-022",
                "title": "CD pipeline standard",
                "url": "https://docs.example.com/cd/standard",
                "tags": ["ci-cd"],
            },
        ]
        return ToolResult(
            status="ok",
            data={
                "query": q,
                "match": deterministic_choice(catalog, tenant_id, inputs, q),
                "results": catalog,
            },
            mock=True,
        )
