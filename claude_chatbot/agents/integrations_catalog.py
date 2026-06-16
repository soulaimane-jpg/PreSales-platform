"""Static catalog of operational integration providers.

Used by the future Cloud-Operations integrations tab.  Backend-only for
now; the UI will consume :func:`get_cloud_ops_providers` via
``/api/agents/integrations/catalog``.

Each entry maps to one row in the ``integrations`` table with the new
``category`` + ``specialists`` columns (see ``migrations/005_agents.sql``).
"""

from __future__ import annotations

from typing import Any, Dict, List

CLOUD_OPS_PROVIDERS: List[Dict[str, Any]] = [
    # Source control
    {
        "provider": "github",
        "name": "GitHub",
        "category": "source_control",
        "specialists": ["network", "platform_eng", "finops"],
        "real": True,
    },
    {
        "provider": "gitlab",
        "name": "GitLab",
        "category": "source_control",
        "specialists": ["network", "platform_eng", "finops"],
        "real": False,
    },
    {
        "provider": "bitbucket",
        "name": "Bitbucket",
        "category": "source_control",
        "specialists": ["platform_eng"],
        "real": False,
    },
    # GCP services
    {
        "provider": "gcp_billing",
        "name": "GCP Cloud Billing",
        "category": "billing",
        "specialists": ["finops"],
        "real": True,
    },
    {
        "provider": "gcp_monitoring",
        "name": "GCP Cloud Monitoring",
        "category": "monitoring",
        "specialists": ["sre", "finops"],
        "real": True,
    },
    {
        "provider": "gcp_logging",
        "name": "GCP Cloud Logging",
        "category": "logging",
        "specialists": ["sre", "network"],
        "real": True,
    },
    {
        "provider": "gcp_audit",
        "name": "GCP Cloud Audit Logs",
        "category": "audit",
        "specialists": ["security", "compliance"],
        "real": True,
    },
    {
        "provider": "gcp_iam",
        "name": "GCP IAM",
        "category": "iam",
        "specialists": ["security", "compliance"],
        "real": True,
    },
    {
        "provider": "gcp_asset",
        "name": "GCP Cloud Asset Inventory",
        "category": "audit",
        "specialists": ["compliance", "security"],
        "real": True,
    },
    {
        "provider": "gcp_scc",
        "name": "GCP Security Command Center",
        "category": "posture",
        "specialists": ["security"],
        "real": True,
    },
    {
        "provider": "gcp_secret_manager",
        "name": "GCP Secret Manager",
        "category": "secrets",
        "specialists": ["security"],
        "real": False,
    },
    # CI/CD
    {
        "provider": "github_actions",
        "name": "GitHub Actions",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": True,
    },
    {
        "provider": "gitlab_ci",
        "name": "GitLab CI",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": False,
    },
    {
        "provider": "circleci",
        "name": "CircleCI",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": False,
    },
    {
        "provider": "cloudbuild",
        "name": "Cloud Build",
        "category": "ci_cd",
        "specialists": ["platform_eng"],
        "real": False,
    },
    # Tickets
    {
        "provider": "jira",
        "name": "Jira",
        "category": "tickets",
        "specialists": ["security", "compliance"],
        "real": False,
    },
    {
        "provider": "servicenow",
        "name": "ServiceNow",
        "category": "tickets",
        "specialists": ["security", "compliance"],
        "real": False,
    },
    {
        "provider": "linear",
        "name": "Linear",
        "category": "tickets",
        "specialists": ["platform_eng"],
        "real": False,
    },
    # DNS
    {
        "provider": "cloudflare",
        "name": "Cloudflare DNS",
        "category": "dns",
        "specialists": ["network"],
        "real": False,
    },
    {
        "provider": "route53",
        "name": "AWS Route 53",
        "category": "dns",
        "specialists": ["network"],
        "real": False,
    },
    {
        "provider": "google_dns",
        "name": "Google Cloud DNS",
        "category": "dns",
        "specialists": ["network"],
        "real": False,
    },
    # Posture / CSPM
    {
        "provider": "wiz",
        "name": "Wiz",
        "category": "posture",
        "specialists": ["security"],
        "real": False,
    },
    {
        "provider": "prisma_cloud",
        "name": "Prisma Cloud",
        "category": "posture",
        "specialists": ["security"],
        "real": False,
    },
    {
        "provider": "snyk_cloud",
        "name": "Snyk Cloud",
        "category": "posture",
        "specialists": ["security"],
        "real": False,
    },
    # IaC / Runbooks / Internal docs / Container orchestration
    {
        "provider": "terraform_cloud",
        "name": "Terraform Cloud",
        "category": "iac",
        "specialists": ["network", "platform_eng"],
        "real": False,
    },
    {
        "provider": "runbooks",
        "name": "Internal Runbooks",
        "category": "runbooks",
        "specialists": ["sre"],
        "real": False,
    },
    {
        "provider": "backstage",
        "name": "Backstage",
        "category": "internal_docs",
        "specialists": ["platform_eng"],
        "real": False,
    },
    {
        "provider": "kubernetes",
        "name": "Kubernetes (GKE/EKS/AKS)",
        "category": "container_orch",
        "specialists": ["platform_eng", "sre"],
        "real": False,
    },
]


def get_cloud_ops_providers() -> List[Dict[str, Any]]:
    return [dict(p) for p in CLOUD_OPS_PROVIDERS]
