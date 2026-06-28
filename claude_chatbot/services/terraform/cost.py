"""Infracost cost estimation (Bundle B) — opt-in, graceful.

Mirrors ``validator.run_terraform_cli``: gated behind ``DIANA_INFRACOST`` and the
``infracost`` binary being on PATH; otherwise returns ``not_configured`` (the §6
ToolResult contract). Parses the generated HCL directly (no apply). Never raises.

Note: Infracost's pricing API needs ``INFRACOST_API_KEY`` in the environment;
when absent, infracost errors and we surface that as ``ok: False``.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from typing import Any, Dict

_TRUTHY = {"1", "true", "yes", "on"}
_TF_EXT = (".tf", ".tofu", ".tfvars")


def infracost_available() -> bool:
    """True only if the cost path is explicitly enabled AND the binary exists."""
    enabled = (os.getenv("DIANA_INFRACOST") or "").strip().lower() in _TRUTHY
    return enabled and shutil.which("infracost") is not None


def _tf_only(files: Dict[str, str]) -> Dict[str, str]:
    return {k: v for k, v in (files or {}).items() if str(k).endswith(_TF_EXT)}


def run_infracost(files: Dict[str, str]) -> Dict[str, Any]:
    """Best-effort ``infracost breakdown`` on a generated HCL file map.

    Returns ``{mode: "infracost", ok, currency, monthly_cost, resources}`` or
    ``{mode: "not_configured"}`` when disabled / binary missing.
    """
    if not infracost_available():
        return {
            "mode": "not_configured",
            "reason": "infracost not enabled (DIANA_INFRACOST) or not on PATH",
        }
    tf_files = _tf_only(files)
    if not tf_files:
        return {"mode": "infracost", "ok": False, "error": "no terraform files to estimate"}
    try:
        with tempfile.TemporaryDirectory(prefix="diana_cost_") as workdir:
            for fname, content in tf_files.items():
                path = os.path.join(workdir, fname)
                os.makedirs(os.path.dirname(path) or workdir, exist_ok=True)
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(content)
            proc = subprocess.run(
                ["infracost", "breakdown", "--path", ".", "--format", "json", "--no-color"],
                cwd=workdir,
                capture_output=True,
                text=True,
                timeout=120,
            )
            if proc.returncode != 0:
                return {
                    "mode": "infracost",
                    "ok": False,
                    "error": (proc.stderr or proc.stdout or "infracost failed")[-2000:],
                }
            return {"mode": "infracost", "ok": True, **_summarize(json.loads(proc.stdout or "{}"))}
    except Exception as exc:  # noqa: BLE001
        return {"mode": "infracost", "ok": False, "error": str(exc)}


def _summarize(data: Dict[str, Any]) -> Dict[str, Any]:
    currency = data.get("currency") or "USD"
    total = data.get("totalMonthlyCost")
    resources = []
    for proj in data.get("projects") or []:
        breakdown = proj.get("breakdown") or {}
        for r in breakdown.get("resources") or []:
            resources.append({"name": r.get("name"), "monthly_cost": r.get("monthlyCost")})
    return {
        "currency": currency,
        "monthly_cost": float(total) if total not in (None, "") else None,
        "resources": resources[:50],
    }
