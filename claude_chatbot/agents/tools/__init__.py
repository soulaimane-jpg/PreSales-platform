"""Concrete tool implementations.

Each tool is a small module with a single :class:`agents.base.Tool`
subclass that owns its dotted name (e.g. ``gcp.billing``) and the
deterministic mock or real call it exposes.  The factories below build
default singletons used by the registry; they are *cheap* (no network
calls in ``__init__``).
"""

from __future__ import annotations

from typing import Dict, List

from ..base import Tool
from .gcp_billing import GcpBillingTool
from .gcp_monitoring import GcpMonitoringTool
from .gcp_logging import GcpLoggingTool
from .gcp_audit import GcpAuditTool
from .gcp_iam import GcpIamTool
from .gcp_asset import GcpAssetTool
from .gcp_scc import GcpSccTool
from .github_repo import GithubRepoTool
from .github_prs import GithubPrsTool
from .github_actions import GithubActionsTool
from .mock_dns import MockDnsTool
from .mock_runbooks import MockRunbooksTool
from .mock_tickets import MockTicketsTool
from .mock_secrets import MockSecretsTool
from .mock_posture import MockPostureTool
from .mock_deployments import MockDeploymentsTool
from .mock_container_orch import MockContainerOrchTool
from .mock_docs import MockDocsTool
from .mock_tracing import MockTracingTool
from .mock_iac import MockIacStateTool

_ALL_TOOL_CLASSES = (
    GcpBillingTool,
    GcpMonitoringTool,
    GcpLoggingTool,
    GcpAuditTool,
    GcpIamTool,
    GcpAssetTool,
    GcpSccTool,
    GithubRepoTool,
    GithubPrsTool,
    GithubActionsTool,
    MockDnsTool,
    MockRunbooksTool,
    MockTicketsTool,
    MockSecretsTool,
    MockPostureTool,
    MockDeploymentsTool,
    MockContainerOrchTool,
    MockDocsTool,
    MockTracingTool,
    MockIacStateTool,
)


def build_default_tools() -> Dict[str, Tool]:
    """Instantiate every shipped tool once and return them by name."""

    instances: List[Tool] = [cls() for cls in _ALL_TOOL_CLASSES]
    return {t.name: t for t in instances}


__all__ = [
    "build_default_tools",
    "GcpBillingTool",
    "GcpMonitoringTool",
    "GcpLoggingTool",
    "GcpAuditTool",
    "GcpIamTool",
    "GcpAssetTool",
    "GcpSccTool",
    "GithubRepoTool",
    "GithubPrsTool",
    "GithubActionsTool",
    "MockDnsTool",
    "MockRunbooksTool",
    "MockTicketsTool",
    "MockSecretsTool",
    "MockPostureTool",
    "MockDeploymentsTool",
    "MockContainerOrchTool",
    "MockDocsTool",
    "MockTracingTool",
    "MockIacStateTool",
]
