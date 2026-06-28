"""Terraform validate / plan (Epic G2).

Two layers:

* ``validate_hcl`` — a **deterministic, offline** structural validator (no
  terraform binary, no network): a string/comment-aware brace+quote scanner plus
  block-header checks. This is what the agent's generate→validate→correct loop
  runs by default, and what proves G1 output parses.
* ``run_terraform_cli`` — an **opt-in** real ``terraform fmt``/``validate`` pass,
  gated behind ``DIANA_TERRAFORM_CLI`` and the binary being present; otherwise it
  reports ``not_configured`` (the §6 ToolResult contract), never raising.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List, Union

_BLOCK_RE = re.compile(r'^\s*resource\s+"([^"]*)"\s+"([^"]*)"\s*\{')
_RESOURCE_TYPE_RE = re.compile(r"^[a-z][a-z0-9_]*$")
_TRUTHY = {"1", "true", "yes", "on"}


def _as_text(source: Union[str, Dict[str, str]]) -> str:
    if isinstance(source, dict):
        return "\n\n".join(str(v) for v in source.values())
    return str(source or "")


def _scan_braces_and_strings(text: str) -> Dict[str, Any]:
    """Walk the HCL once, ignoring braces inside strings + comments.

    Returns brace balance, an unterminated-string flag, and the resource count.
    Handles ``#``/``//`` line comments, ``/* */`` block comments and ``"`` strings
    with ``\\`` escapes (sufficient for generated HCL; heredocs are not used).
    """
    depth = 0
    min_depth = 0
    in_string = False
    in_line_comment = False
    in_block_comment = False
    escaped = False
    unterminated_string = False

    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
            i += 1
            continue
        if in_block_comment:
            if ch == "*" and nxt == "/":
                in_block_comment = False
                i += 2
                continue
            i += 1
            continue
        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            elif ch == "\n":
                unterminated_string = True
                in_string = False
            i += 1
            continue

        # Not in string/comment.
        if ch == "#":
            in_line_comment = True
        elif ch == "/" and nxt == "/":
            in_line_comment = True
            i += 2
            continue
        elif ch == "/" and nxt == "*":
            in_block_comment = True
            i += 2
            continue
        elif ch == '"':
            in_string = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            min_depth = min(min_depth, depth)
        i += 1

    return {
        "balance": depth,
        "min_depth": min_depth,
        "unterminated_string": unterminated_string or in_string,
        "open_block_comment": in_block_comment,
    }


def validate_hcl(source: Union[str, Dict[str, str]]) -> Dict[str, Any]:
    """Offline structural validation of HCL. Never raises.

    Returns ``{mode: "offline", ok, errors, warnings, resource_count}``.
    """
    text = _as_text(source)
    errors: List[str] = []
    warnings: List[str] = []

    if not text.strip():
        return {
            "mode": "offline",
            "ok": False,
            "errors": ["empty HCL"],
            "warnings": [],
            "resource_count": 0,
        }

    scan = _scan_braces_and_strings(text)
    if scan["balance"] != 0:
        errors.append(
            f"unbalanced braces (net {scan['balance']:+d}); a block is not closed"
        )
    if scan["min_depth"] < 0:
        errors.append("a closing '}' appears before its opening '{'")
    if scan["unterminated_string"]:
        errors.append("unterminated string literal")
    if scan["open_block_comment"]:
        errors.append("unterminated /* */ comment")

    # Block-header sanity for resource blocks.
    resource_count = 0
    for lineno, line in enumerate(text.splitlines(), start=1):
        stripped = line.strip()
        if stripped.startswith("resource "):
            m = _BLOCK_RE.match(line)
            if not m:
                errors.append(f"line {lineno}: malformed resource header: {stripped[:60]}")
                continue
            rtype, rname = m.group(1), m.group(2)
            if not rtype or not _RESOURCE_TYPE_RE.match(rtype):
                errors.append(f"line {lineno}: invalid resource type '{rtype}'")
            if not rname:
                errors.append(f"line {lineno}: resource is missing a name")
            resource_count += 1

    if "provider " not in text and "terraform {" not in text:
        warnings.append("no provider/terraform block found")
    if resource_count == 0:
        warnings.append("no resources declared")

    return {
        "mode": "offline",
        "ok": not errors,
        "errors": errors,
        "warnings": warnings,
        "resource_count": resource_count,
    }


def terraform_cli_available() -> bool:
    """True only if the CLI path is explicitly enabled AND the binary exists."""
    enabled = (os.getenv("DIANA_TERRAFORM_CLI") or "").strip().lower() in _TRUTHY
    return enabled and shutil.which("terraform") is not None


def run_terraform_cli(files: Dict[str, str], *, do_validate: bool = True) -> Dict[str, Any]:
    """Best-effort real ``terraform fmt``/``validate``. Never raises.

    Returns ``{mode: "cli", ...}`` on success, or ``{mode: "not_configured"}``
    when the CLI path is disabled or the binary is missing.
    """
    if not terraform_cli_available():
        return {
            "mode": "not_configured",
            "reason": "terraform CLI not enabled (DIANA_TERRAFORM_CLI) or not on PATH",
        }
    try:
        with tempfile.TemporaryDirectory(prefix="diana_tf_") as workdir:
            for fname, content in (files or {}).items():
                with open(os.path.join(workdir, fname), "w", encoding="utf-8") as fh:
                    fh.write(content)

            def _run(args: List[str]) -> Dict[str, Any]:
                proc = subprocess.run(
                    ["terraform", *args],
                    cwd=workdir,
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
                return {
                    "exit_code": proc.returncode,
                    "stdout": proc.stdout[-4000:],
                    "stderr": proc.stderr[-4000:],
                }

            result: Dict[str, Any] = {"mode": "cli", "fmt": _run(["fmt", "-check", "-diff"])}
            if do_validate:
                _run(["init", "-backend=false", "-input=false"])
                result["validate"] = _run(["validate", "-no-color"])
            result["ok"] = result.get("fmt", {}).get("exit_code") == 0 and (
                not do_validate or result.get("validate", {}).get("exit_code") == 0
            )
            return result
    except Exception as exc:  # noqa: BLE001
        return {"mode": "cli", "ok": False, "error": str(exc)}
