"""Terraform drift detection (Epic G3).

Compare the **desired** state (the World Model, rendered via G1) against the
**current** state (an existing ``.tf`` set) and report what diverged:

* ``added``   — resources the World Model wants that the ``.tf`` lacks.
* ``removed`` — resources in the ``.tf`` the World Model no longer has (orphaned).
* ``changed`` — resources present in both whose (comment/whitespace-normalised)
  body differs.

Pure + deterministic — parses HCL with a string/comment-aware brace walker (no
terraform binary, no remote state).
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Sequence

from .generator import generate_terraform

_HEADER_RE = re.compile(r'resource\s+"([^"]+)"\s+"([^"]+)"\s*\{')
_LINE_COMMENT_RE = re.compile(r"(#|//).*$")


def _normalize_body(body: str) -> str:
    """Strip comments + collapse whitespace so cosmetic diffs aren't drift."""
    lines: List[str] = []
    for raw in body.splitlines():
        line = _LINE_COMMENT_RE.sub("", raw).strip()
        if line:
            lines.append(re.sub(r"\s+", " ", line))
    return "\n".join(lines)


def _extract_resource_blocks(hcl: str) -> Dict[str, str]:
    """Map ``"<type>.<name>" -> normalized body`` for every resource block.

    Finds each ``resource "t" "n" {`` header then brace-matches to the closing
    ``}``, ignoring braces inside strings and ``#``/``//`` comments.
    """
    blocks: Dict[str, str] = {}
    text = hcl or ""
    for m in _HEADER_RE.finditer(text):
        rtype, rname = m.group(1), m.group(2)
        # Walk from the opening brace (the last char of the match) to its close.
        depth = 0
        in_string = False
        in_line_comment = False
        escaped = False
        start = m.end() - 1  # index of '{'
        body_start = m.end()
        i = start
        n = len(text)
        while i < n:
            ch = text[i]
            if in_line_comment:
                if ch == "\n":
                    in_line_comment = False
                i += 1
                continue
            if in_string:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == '"':
                    in_string = False
                i += 1
                continue
            if ch == "#" or (ch == "/" and i + 1 < n and text[i + 1] == "/"):
                in_line_comment = True
            elif ch == '"':
                in_string = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    body = text[body_start:i]
                    blocks[f"{rtype}.{rname}"] = _normalize_body(body)
                    break
            i += 1
    return blocks


def detect_drift(
    services: Optional[Sequence[Dict[str, Any]]],
    connections: Optional[Sequence[Dict[str, Any]]],
    existing_hcl: str,
    *,
    provider: str = "gcp",
) -> Dict[str, Any]:
    """Diff the desired World Model against an existing ``.tf`` set.

    ``existing_hcl`` may be a single concatenated document or one file's text.
    Returns ``{added, removed, changed, in_sync, desired_count, current_count}``.
    """
    generated = generate_terraform(services, connections, provider=provider)
    desired = _extract_resource_blocks(generated["files"]["main.tf"])
    current = _extract_resource_blocks(existing_hcl or "")

    desired_addrs = set(desired)
    current_addrs = set(current)

    added = sorted(desired_addrs - current_addrs)
    removed = sorted(current_addrs - desired_addrs)
    changed = sorted(
        addr for addr in (desired_addrs & current_addrs) if desired[addr] != current[addr]
    )

    return {
        "added": added,
        "removed": removed,
        "changed": changed,
        "in_sync": not (added or removed or changed),
        "desired_count": len(desired_addrs),
        "current_count": len(current_addrs),
    }
