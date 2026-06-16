"""Shared helpers for the GitHub tools."""

from __future__ import annotations

import os
from typing import Optional

import httpx


def get_github_token(tenant_id: Optional[str] = None) -> Optional[str]:
    # Per-tenant lookup is added in Phase H — for now use the process env.
    return os.getenv("GITHUB_TOKEN") or os.getenv("GH_TOKEN")


def github_api_base() -> str:
    return os.getenv("GITHUB_API_BASE", "https://api.github.com").rstrip("/")


def github_client(token: Optional[str], timeout: float = 10.0) -> httpx.AsyncClient:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "pisales-agents/1.0",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return httpx.AsyncClient(
        base_url=github_api_base(), headers=headers, timeout=timeout
    )
