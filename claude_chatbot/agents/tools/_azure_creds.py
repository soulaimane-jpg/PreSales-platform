"""Shared Azure credential resolution (mirrors :mod:`_gcp_creds`).

Resolves the subscription + service-principal environment **without importing
any azure SDK**, so the deterministic mock fallback path stays dependency-free.
``azure-identity`` is imported lazily inside :func:`azure_credential` (called
only on the live path). Like the GCP tools, every Azure tool returns mock data
when ``configured`` is False.

Environment (service principal):

* ``AZURE_SUBSCRIPTION_ID`` — target subscription.
* ``AZURE_TENANT_ID`` / ``AZURE_CLIENT_ID`` / ``AZURE_CLIENT_SECRET`` — SP creds.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Optional


@dataclass(frozen=True)
class AzureCreds:
    subscription_id: Optional[str]
    # Azure AD tenant of the service principal (NOT the app's tenant_id).
    tenant_id: Optional[str]
    client_id: Optional[str]
    client_secret: Optional[str]

    @property
    def has_service_principal(self) -> bool:
        return bool(self.tenant_id and self.client_id and self.client_secret)

    @property
    def configured(self) -> bool:
        return bool(self.subscription_id and self.has_service_principal)


@lru_cache(maxsize=8)
def get_azure_creds(tenant_id: Optional[str] = None) -> AzureCreds:
    # NOTE: per-tenant lookup against the ``integrations`` table happens in
    # Phase H. For now we resolve from process env (single-tenant parity with
    # ``get_gcp_creds``). The ``tenant_id`` arg is the *app* tenant (cache key).
    return AzureCreds(
        subscription_id=os.getenv("AZURE_SUBSCRIPTION_ID"),
        tenant_id=os.getenv("AZURE_TENANT_ID"),
        client_id=os.getenv("AZURE_CLIENT_ID"),
        client_secret=os.getenv("AZURE_CLIENT_SECRET"),
    )


def azure_credential(creds: AzureCreds) -> Any:
    """Build a ``ClientSecretCredential`` (azure-identity imported lazily)."""
    from azure.identity import ClientSecretCredential  # local import

    return ClientSecretCredential(
        tenant_id=creds.tenant_id,
        client_id=creds.client_id,
        client_secret=creds.client_secret,
    )


def reset_azure_creds_cache() -> None:
    get_azure_creds.cache_clear()
