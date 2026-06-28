"""``terraform`` tool executor (Epic G).

Single op-dispatched tool (mirrors ``world_model``) over the architecture-state
World Model:

* ``generate`` — render ``.tf`` from the World Model (optionally a diff vs a
  provided ``previous_hcl``).
* ``validate`` — offline HCL validation (+ opt-in terraform CLI).
* ``plan``     — deterministic "what would change" (drift vs ``existing_hcl``,
  or all-create when there's no current state).
* ``drift``    — desired (World Model) vs current (``existing_hcl``) diff.

The desired state is resolved from inline ``services``/``connections`` (or
``nodes``/``edges``), falling back to the persisted session's World Model.
Returns a JSON **string** and never raises.
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .cost import run_infracost
from .drift import detect_drift
from .generator import combined_hcl, diff_text, generate_terraform
from .security import run_security
from .validator import run_terraform_cli, terraform_cli_available, validate_hcl


def _from_nodes_edges(
    nodes: Sequence[Dict[str, Any]], edges: Sequence[Dict[str, Any]]
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    services: List[Dict[str, Any]] = []
    for n in nodes or []:
        if not isinstance(n, dict):
            continue
        data = n.get("data") or {}
        services.append(
            {
                "key": n.get("id") or data.get("key"),
                "serviceKey": data.get("serviceKey"),
                "label": data.get("label"),
                "cluster": data.get("cluster"),
                "spec": data.get("spec"),
            }
        )
    connections: List[Dict[str, Any]] = []
    for e in edges or []:
        if not isinstance(e, dict):
            continue
        connections.append(
            {"from": e.get("source") or e.get("from"), "to": e.get("target") or e.get("to"), "label": e.get("label")}
        )
    return services, connections


def _resolve_world_model(
    repo: Any, session_id: Optional[str], payload: Dict[str, Any]
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    if payload.get("services") is not None:
        return list(payload.get("services") or []), list(payload.get("connections") or [])
    if payload.get("nodes") is not None or payload.get("edges") is not None:
        return _from_nodes_edges(payload.get("nodes") or [], payload.get("edges") or [])
    if repo is not None and session_id:
        try:
            arch = repo.load(session_id) or {}
            return list(arch.get("services") or []), list(arch.get("connections") or [])
        except Exception:  # noqa: BLE001
            return [], []
    return [], []


def execute_terraform(
    repo: Any, session_id: Optional[str], payload: Optional[Dict[str, Any]]
) -> str:
    """Execute the ``terraform`` tool and return a JSON string. Never raises."""
    payload = payload or {}
    op = str(payload.get("op") or "generate").lower()
    provider = str(payload.get("provider") or "gcp").lower()
    services, connections = _resolve_world_model(repo, session_id, payload)

    if op == "generate":
        if not services:
            return json.dumps(
                {"error": "no World Model to generate from", "hint": "design/import an architecture first, or pass 'services'"}
            )
        gen = generate_terraform(services, connections, provider=provider)
        out: Dict[str, Any] = {"op": "generate", **gen}
        previous = payload.get("previous_hcl") or payload.get("existing_hcl")
        if previous:
            out["diff"] = diff_text(str(previous), combined_hcl(gen["files"]))
        return json.dumps(out)

    if op == "validate":
        files = payload.get("files")
        hcl = payload.get("hcl")
        if not files and not hcl and services:
            files = generate_terraform(services, connections, provider=provider)["files"]
        source = files or hcl
        if not source:
            return json.dumps({"error": "validate needs 'files'/'hcl' or a World Model to generate from"})
        result = validate_hcl(source)
        result["op"] = "validate"
        file_map = files if isinstance(files, dict) else ({"main.tf": str(hcl)} if hcl else None)
        if file_map is not None:
            if terraform_cli_available():
                result["cli"] = run_terraform_cli(file_map)
            # Cost + security self-gate to not_configured when their flags/binaries are off.
            result["cost"] = run_infracost(file_map)
            result["security"] = run_security(file_map)
        return json.dumps(result)

    if op == "plan":
        if not services:
            return json.dumps({"error": "plan needs a World Model (inline 'services' or a persisted session)"})
        gen = generate_terraform(services, connections, provider=provider)
        existing = payload.get("existing_hcl") or payload.get("hcl")
        if existing:
            d = detect_drift(services, connections, str(existing), provider=provider)
            return json.dumps(
                {
                    "op": "plan",
                    "mode": "offline",
                    "to_add": d["added"],
                    "to_change": d["changed"],
                    "to_remove": d["removed"],
                    "summary": gen["summary"],
                }
            )
        return json.dumps(
            {
                "op": "plan",
                "mode": "offline",
                "to_add": [r["address"] for r in gen["resources"]],
                "to_change": [],
                "to_remove": [],
                "summary": gen["summary"],
                "note": "no existing state supplied; all resources would be created",
            }
        )

    if op == "drift":
        existing = payload.get("existing_hcl") or payload.get("hcl")
        if not existing:
            return json.dumps({"error": "drift needs 'existing_hcl' (the current .tf) to compare against"})
        if not services:
            return json.dumps({"error": "drift needs a World Model (inline 'services' or a persisted session) as desired state"})
        d = detect_drift(services, connections, str(existing), provider=provider)
        return json.dumps({"op": "drift", **d})

    if op in ("estimate", "scan"):
        files = payload.get("files")
        hcl = payload.get("hcl")
        if not files and not hcl and services:
            files = generate_terraform(services, connections, provider=provider)["files"]
        file_map = files if isinstance(files, dict) else ({"main.tf": str(hcl)} if hcl else None)
        if not file_map:
            return json.dumps({"error": f"{op} needs 'files'/'hcl' or a World Model to generate from"})
        if op == "estimate":
            return json.dumps({"op": "estimate", "cost": run_infracost(file_map)})
        return json.dumps({"op": "scan", "security": run_security(file_map)})

    return json.dumps(
        {
            "error": f"unknown op '{op}'",
            "ops": ["generate", "validate", "plan", "drift", "estimate", "scan"],
        }
    )
