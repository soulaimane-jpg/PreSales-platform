"""Shared GCP credential resolution.

Order of precedence (matches the rest of the codebase, e.g.
``gcs_storage.py`` and ``design_center_integration.py``):

1. ``GOOGLE_APPLICATION_CREDENTIALS`` env var (path to service-account JSON).
2. ``GCS_SERVICE_ACCOUNT_PATH`` env var (legacy fallback).
3. ``/app/mistio-account.json`` (docker image location).
4. ``./mistio-account.json`` (local dev fallback).

All tools return ``status="not_configured"`` instead of raising when no
credentials are available — the specialist is then expected to tell the
user to connect the integration.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from typing import Optional


@dataclass(frozen=True)
class GcpCreds:
    service_account_path: Optional[str]
    project_id: Optional[str]
    billing_account: Optional[str]
    billing_export_table: Optional[str]

    @property
    def configured(self) -> bool:
        return bool(
            self.service_account_path and os.path.exists(self.service_account_path)
        )


def _resolve_sa_path() -> Optional[str]:
    for env_var in ("GOOGLE_APPLICATION_CREDENTIALS", "GCS_SERVICE_ACCOUNT_PATH"):
        v = os.getenv(env_var)
        if v and os.path.exists(v):
            return v
    for path in (
        "/app/mistio-account.json",
        os.path.join(os.getcwd(), "mistio-account.json"),
    ):
        if os.path.exists(path):
            return path
    return None


@lru_cache(maxsize=8)
def get_gcp_creds(tenant_id: Optional[str] = None) -> GcpCreds:
    # NOTE: per-tenant lookup against ``integrations`` table happens in Phase H.
    # For now we just resolve from process env so the existing single-tenant
    # deployment continues to work.
    return GcpCreds(
        service_account_path=_resolve_sa_path(),
        project_id=os.getenv("GCP_PROJECT_ID"),
        billing_account=os.getenv("GCP_BILLING_ACCOUNT"),
        billing_export_table=os.getenv("GCP_BILLING_EXPORT_TABLE"),
    )


def reset_gcp_creds_cache() -> None:
    get_gcp_creds.cache_clear()
