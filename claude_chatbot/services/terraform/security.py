"""Terraform security scanning (Bundle B) — opt-in, graceful.

Mirrors ``validator.run_terraform_cli``: gated behind ``DIANA_TF_SECURITY`` and
the scanner binary being on PATH; otherwise returns ``not_configured`` (the §6
ToolResult contract). Runs Checkov and/or Trivy over the generated HCL (only the
``.tf``/``.tofu``/``.tfvars`` files, so the CI workflow YAML is not flagged).
Never raises.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List

_TRUTHY = {"1", "true", "yes", "on"}
_TF_EXT = (".tf", ".tofu", ".tfvars")


def tf_security_enabled() -> bool:
    """True when the security path is explicitly enabled (binary checked per-tool)."""
    return (os.getenv("DIANA_TF_SECURITY") or "").strip().lower() in _TRUTHY


def _tf_only(files: Dict[str, str]) -> Dict[str, str]:
    return {k: v for k, v in (files or {}).items() if str(k).endswith(_TF_EXT)}


def _write(files: Dict[str, str], workdir: str) -> None:
    for fname, content in files.items():
        path = os.path.join(workdir, fname)
        os.makedirs(os.path.dirname(path) or workdir, exist_ok=True)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(content)


def run_security(files: Dict[str, str]) -> Dict[str, Any]:
    """Run whichever of Checkov/Trivy is available; aggregate pass/fail + findings.

    Returns ``{mode: "security", ok, passed, failed, findings, checkov?, trivy?}``
    or ``{mode: "not_configured"}`` when disabled or no scanner is on PATH.
    """
    if not tf_security_enabled():
        return {"mode": "not_configured", "reason": "security scan not enabled (DIANA_TF_SECURITY)"}
    have_checkov = shutil.which("checkov") is not None
    have_trivy = shutil.which("trivy") is not None
    if not (have_checkov or have_trivy):
        return {"mode": "not_configured", "reason": "neither checkov nor trivy on PATH"}
    tf_files = _tf_only(files)
    if not tf_files:
        return {"mode": "security", "ok": False, "error": "no terraform files to scan"}

    out: Dict[str, Any] = {"mode": "security", "ok": True}
    passed = 0
    failed = 0
    findings: List[Dict[str, Any]] = []
    try:
        with tempfile.TemporaryDirectory(prefix="diana_sec_") as workdir:
            _write(tf_files, workdir)
            if have_checkov:
                cv = _run_checkov(workdir)
                out["checkov"] = cv
                if cv.get("ok"):
                    passed += int(cv.get("passed") or 0)
                    failed += int(cv.get("failed") or 0)
                    findings.extend(cv.get("findings") or [])
            if have_trivy:
                tv = _run_trivy(workdir)
                out["trivy"] = tv
                if tv.get("ok"):
                    failed += int(tv.get("failed") or 0)
                    findings.extend(tv.get("findings") or [])
    except Exception as exc:  # noqa: BLE001
        return {"mode": "security", "ok": False, "error": str(exc)}

    out["passed"] = passed
    out["failed"] = failed
    out["findings"] = findings[:50]
    return out


def _run_checkov(workdir: str) -> Dict[str, Any]:
    try:
        proc = subprocess.run(
            ["checkov", "-d", ".", "-o", "json", "--compact", "--quiet"],
            cwd=workdir,
            capture_output=True,
            text=True,
            timeout=180,
        )
        # checkov exits non-zero when findings fail; the JSON is still on stdout.
        data = json.loads(proc.stdout or "{}")
        # checkov may return a list (multiple frameworks) or a dict.
        results = data[0] if isinstance(data, list) and data else data
        summary = (results or {}).get("summary") or {}
        checks = (results or {}).get("results") or {}
        failed_checks = checks.get("failed_checks") or []
        findings = [
            {
                "id": c.get("check_id"),
                "name": c.get("check_name"),
                "resource": c.get("resource"),
                "tool": "checkov",
            }
            for c in failed_checks[:50]
        ]
        return {
            "ok": True,
            "passed": int(summary.get("passed") or 0),
            "failed": int(summary.get("failed") or 0),
            "findings": findings,
        }
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc)}


def _run_trivy(workdir: str) -> Dict[str, Any]:
    try:
        proc = subprocess.run(
            ["trivy", "config", ".", "--format", "json", "--quiet"],
            cwd=workdir,
            capture_output=True,
            text=True,
            timeout=180,
        )
        data = json.loads(proc.stdout or "{}")
        findings: List[Dict[str, Any]] = []
        failed = 0
        for res in data.get("Results") or []:
            for m in res.get("Misconfigurations") or []:
                if str(m.get("Status")).upper() == "FAIL":
                    failed += 1
                    findings.append(
                        {
                            "id": m.get("ID"),
                            "name": m.get("Title"),
                            "severity": m.get("Severity"),
                            "tool": "trivy",
                        }
                    )
        return {"ok": True, "failed": failed, "findings": findings[:50]}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "error": str(exc)}
