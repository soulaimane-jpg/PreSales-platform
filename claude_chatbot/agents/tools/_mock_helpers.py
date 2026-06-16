"""Deterministic mock helpers shared by all ``mock_*`` tools.

Every mock returns a *plausible* payload keyed by ``tenant_id`` + the
input arguments so the LLM gets stable, realistic-looking data.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional


def _seed(tenant_id: Optional[str], inputs: Dict[str, Any]) -> int:
    raw = f"{tenant_id or ''}|{sorted((inputs or {}).items())}"
    return int(hashlib.sha256(raw.encode()).hexdigest()[:8], 16)


def deterministic_choice(
    items: List[Any], tenant_id: Optional[str], inputs: Dict[str, Any], salt: str = ""
) -> Any:
    if not items:
        return None
    seed = _seed(tenant_id, inputs) ^ int(
        hashlib.sha256(salt.encode()).hexdigest()[:8], 16
    )
    return items[seed % len(items)]


def deterministic_int(
    low: int,
    high: int,
    tenant_id: Optional[str],
    inputs: Dict[str, Any],
    salt: str = "",
) -> int:
    if high <= low:
        return low
    seed = _seed(tenant_id, inputs) ^ int(
        hashlib.sha256(salt.encode()).hexdigest()[:8], 16
    )
    return low + (seed % (high - low))


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def utc_ago(minutes: int = 0, hours: int = 0, days: int = 0) -> str:
    dt = datetime.now(timezone.utc) - timedelta(minutes=minutes, hours=hours, days=days)
    return dt.isoformat()
