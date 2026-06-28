"""Shared AWS credential resolution (mirrors :mod:`_gcp_creds`).

Resolves standard AWS environment credentials **without importing boto3**, so
the deterministic mock fallback path stays dependency-free. ``boto3`` is
imported lazily inside :func:`aws_session` (called only on the live path). Like
the GCP tools, every AWS tool returns mock data when ``configured`` is False.

Precedence (matches the AWS SDK default chain we surface):

1. Static keys — ``AWS_ACCESS_KEY_ID`` + ``AWS_SECRET_ACCESS_KEY`` (+ optional
   ``AWS_SESSION_TOKEN``).
2. A named profile — ``AWS_PROFILE`` (resolved from the shared config at call
   time by boto3).

Region comes from ``AWS_REGION`` / ``AWS_DEFAULT_REGION``.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from typing import Any, Optional


@dataclass(frozen=True)
class AwsCreds:
    access_key_id: Optional[str]
    secret_access_key: Optional[str]
    session_token: Optional[str]
    profile: Optional[str]
    region: Optional[str]
    account_id: Optional[str]

    @property
    def configured(self) -> bool:
        return bool(
            (self.access_key_id and self.secret_access_key) or self.profile
        )


@lru_cache(maxsize=8)
def get_aws_creds(tenant_id: Optional[str] = None) -> AwsCreds:
    # NOTE: per-tenant lookup against the ``integrations`` table happens in
    # Phase H. For now we resolve from process env (single-tenant parity with
    # ``get_gcp_creds``).
    return AwsCreds(
        access_key_id=os.getenv("AWS_ACCESS_KEY_ID"),
        secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY"),
        session_token=os.getenv("AWS_SESSION_TOKEN"),
        profile=os.getenv("AWS_PROFILE"),
        region=os.getenv("AWS_REGION") or os.getenv("AWS_DEFAULT_REGION"),
        account_id=os.getenv("AWS_ACCOUNT_ID"),
    )


def aws_session(creds: AwsCreds, default_region: str = "us-east-1") -> Any:
    """Build a ``boto3.Session`` from resolved creds (boto3 imported lazily)."""
    import boto3  # local import keeps the mock path dependency-free

    kwargs: dict = {"region_name": creds.region or default_region}
    if creds.profile:
        kwargs["profile_name"] = creds.profile
    elif creds.access_key_id and creds.secret_access_key:
        kwargs["aws_access_key_id"] = creds.access_key_id
        kwargs["aws_secret_access_key"] = creds.secret_access_key
        if creds.session_token:
            kwargs["aws_session_token"] = creds.session_token
    return boto3.Session(**kwargs)


def reset_aws_creds_cache() -> None:
    get_aws_creds.cache_clear()
