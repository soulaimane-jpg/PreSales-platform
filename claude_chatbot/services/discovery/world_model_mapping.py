"""Discovery → World Model / canvas mapping (Epic E3).

Turn the structured discovery outputs (E1 assets + network flows, E2 move-groups)
into the **target topology**: World Model services/connections (the cross-skill
handoff persisted in the architecture-state repo), the React-Flow nodes/edges the
Designer canvas renders, and the ``<action>`` canvas tags the agent emits.

Lift-and-shift default: each discovered VM maps to a Compute Engine instance
(``serviceKey`` ``compute_engine`` with a unique per-host suffix, matching the
canvas convention), clustered by its move-group/wave; each genuine app-dependency
flow becomes a connection. Pure mapping (:func:`discovery_to_world_model`) is
separated from persistence (:func:`apply_to_world_model`) so it is trivially
testable and the agent tool / REST endpoint share one implementation.
"""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional, Sequence

from .eda_vm_network import drop_tooling_noise
from .models import Asset, FlowEdge, MoveGroup

# Lift-and-shift compute landing zone per cloud (the discovered VM's rehost
# target). Discovery defaults to GCP; an AWS/Azure target migration rehosts to
# the equivalent VM service so the World Model + generated IaC stay consistent.
_COMPUTE_KEY_BY_PROVIDER = {"gcp": "compute_engine", "aws": "ec2", "azure": "azure_vm"}
_COMPUTE_NAME_BY_PROVIDER = {"gcp": "Compute Engine", "aws": "EC2", "azure": "Azure VM"}
_COMPUTE_KEY = "compute_engine"  # default (gcp); see _COMPUTE_KEY_BY_PROVIDER


def _slug(value: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", str(value or "").lower()).strip("_")
    return s or "host"


def _as_asset(obj: Any) -> Asset:
    if isinstance(obj, Asset):
        return obj
    if isinstance(obj, dict):
        return Asset(
            name=str(obj.get("name") or obj.get("hostname") or "").strip(),
            os=str(obj.get("os") or ""),
            cpu_cores=obj.get("cpu_cores"),
            memory_gb=obj.get("memory_gb"),
            storage_gb=obj.get("storage_gb"),
            ip_addresses=list(obj.get("ip_addresses") or []),
            licensing=str(obj.get("licensing") or ""),
            role=str(obj.get("role") or ""),
        )
    return Asset(name=str(obj or "").strip())


def _as_flow(obj: Any) -> FlowEdge:
    if isinstance(obj, FlowEdge):
        return obj
    if isinstance(obj, dict):
        return FlowEdge(
            source=str(obj.get("source") or obj.get("from") or "").strip(),
            target=str(obj.get("target") or obj.get("to") or "").strip(),
            port=obj.get("port"),
            protocol=str(obj.get("protocol") or ""),
            process=str(obj.get("process") or ""),
            connections=obj.get("connections"),
            bytes=obj.get("bytes"),
        )
    return FlowEdge(source="", target="")


def _as_group(obj: Any) -> MoveGroup:
    if isinstance(obj, MoveGroup):
        return obj
    if isinstance(obj, dict):
        return MoveGroup(
            id=str(obj.get("id") or ""),
            name=str(obj.get("name") or obj.get("id") or "group"),
            members=list(obj.get("members") or []),
            wave=int(obj.get("wave") or 1),
            rationale=str(obj.get("rationale") or ""),
        )
    return MoveGroup(id="", name="group")


def _spec_str(asset: Optional[Asset], compute_name: str = "Compute Engine") -> str:
    if asset is None:
        return f"Discovered VM (no inventory detail); rehost to {compute_name}."
    bits: List[str] = []
    if asset.cpu_cores:
        bits.append(f"{asset.cpu_cores} vCPU")
    if asset.memory_gb:
        bits.append(f"{asset.memory_gb} GB RAM")
    if asset.storage_gb:
        bits.append(f"{asset.storage_gb} GB disk")
    head = ", ".join(bits) if bits else "size unknown"
    tail = f"; {asset.os}".rstrip() if asset.os else ""
    lic = f"; licensing: {asset.licensing}" if asset.licensing else ""
    return f"Rehost to {compute_name} ({head}){tail}{lic}".strip()


def _edge_label(edge: FlowEdge) -> str:
    proto = (edge.protocol or "").upper()
    if edge.port and proto:
        return f"{proto}/{edge.port}"
    if edge.port:
        return str(edge.port)
    return proto or "depends on"


def discovery_to_world_model(
    assets: Optional[Sequence[Any]] = None,
    edges: Optional[Sequence[Any]] = None,
    move_groups: Optional[Sequence[Any]] = None,
    *,
    provider: str = "gcp",
) -> Dict[str, Any]:
    """Map discovery outputs to the target topology (pure; no persistence).

    Returns ``{services, connections, nodes, edges, canvas_actions, summary}``:
    ``services``/``connections`` feed the World Model; ``nodes``/``edges`` are the
    React-Flow shapes the canvas renders; ``canvas_actions`` are the ``<action>``
    tags the agent emits. Hosts are taken from the asset inventory plus the
    endpoints of genuine (noise-filtered) app flows.
    """
    provider = (provider or "gcp").lower()
    if provider not in _COMPUTE_KEY_BY_PROVIDER:
        provider = "gcp"
    compute_key = _COMPUTE_KEY_BY_PROVIDER[provider]
    compute_name = _COMPUTE_NAME_BY_PROVIDER[provider]

    asset_objs = [_as_asset(a) for a in (assets or []) if _as_asset(a).name]
    flow_objs = [_as_flow(e) for e in (edges or [])]
    group_objs = [_as_group(g) for g in (move_groups or [])]

    clean = drop_tooling_noise(flow_objs)

    host_cluster: Dict[str, str] = {}
    for g in group_objs:
        for member in g.members:
            host_cluster[str(member)] = g.name

    asset_by_name: Dict[str, Asset] = {a.name: a for a in asset_objs}

    # Hosts = inventory assets + endpoints of genuine app flows (stable order).
    ordered_hosts: List[str] = []
    seen_hosts: set[str] = set()

    def _add_host(name: str) -> None:
        name = (name or "").strip()
        if name and name not in seen_hosts:
            seen_hosts.add(name)
            ordered_hosts.append(name)

    for a in asset_objs:
        _add_host(a.name)
    for e in clean:
        _add_host(e.source)
        _add_host(e.target)

    host_key: Dict[str, str] = {}
    used_keys: set[str] = set()
    services: List[Dict[str, Any]] = []
    nodes: List[Dict[str, Any]] = []
    canvas_actions: List[Dict[str, Any]] = []

    for host in ordered_hosts:
        base = f"{compute_key}_{_slug(host)}"
        key = base
        suffix = 2
        while key in used_keys:
            key = f"{base}_{suffix}"
            suffix += 1
        used_keys.add(key)
        host_key[host] = key

        cluster = host_cluster.get(host, "Discovered")
        spec = _spec_str(asset_by_name.get(host), compute_name)
        services.append(
            {
                "key": key,
                "label": host,
                "cluster": cluster,
                "serviceKey": compute_key,
                "spec": spec,
                "source": "discovery",
            }
        )
        nodes.append(
            {
                "id": key,
                # Generic cloud-service node renderer (named "gcpService" for
                # legacy reasons); it shows the right icon from data.provider +
                # data.serviceKey, so it is provider-agnostic.
                "type": "gcpService",
                "data": {
                    "serviceKey": compute_key,
                    "key": key,
                    "label": host,
                    "cluster": cluster,
                    "provider": provider,
                    "spec": spec,
                },
                "position": {"x": 0, "y": 0},
            }
        )
        canvas_actions.append(
            {"type": "service", "key": key, "label": host, "cluster": cluster, "spec": spec}
        )

    connections: List[Dict[str, Any]] = []
    rf_edges: List[Dict[str, Any]] = []
    seen_conn: set[tuple[str, str]] = set()
    for e in clean:
        src = host_key.get((e.source or "").strip())
        tgt = host_key.get((e.target or "").strip())
        if not src or not tgt or src == tgt or (src, tgt) in seen_conn:
            continue
        seen_conn.add((src, tgt))
        label = _edge_label(e)
        connections.append({"from": src, "to": tgt, "label": label})
        rf_edges.append({"id": f"{src}-{tgt}", "source": src, "target": tgt, "label": label})
        canvas_actions.append({"type": "connection", "from": src, "to": tgt, "label": label})

    return {
        "services": services,
        "connections": connections,
        "nodes": nodes,
        "edges": rf_edges,
        "canvas_actions": canvas_actions,
        "summary": {
            "services": len(services),
            "connections": len(connections),
            "move_groups": len(group_objs),
            "hosts": len(ordered_hosts),
        },
    }


def apply_to_world_model(
    repo: Any,
    session_id: str,
    services: Sequence[Dict[str, Any]],
    connections: Sequence[Dict[str, Any]],
    *,
    description: str = "",
) -> Dict[str, Any]:
    """Merge mapped services/connections into the architecture-state repo.

    Idempotent: services merge by ``key`` and connections by ``(from, to)`` so
    re-running discovery updates rather than duplicates. Returns the resulting
    counts (or an ``{"error": ...}`` dict on failure — never raises).
    """
    if repo is None:
        return {"error": "architecture state repository unavailable"}
    if not session_id:
        return {"error": "no session id; cannot persist discovery design"}
    try:
        arch = repo.load(session_id) or {}
    except Exception as exc:  # noqa: BLE001
        return {"error": f"failed to load architecture state: {exc}"}

    arch.setdefault("services", [])
    arch.setdefault("connections", [])
    arch.setdefault("description", "")

    by_key: Dict[str, Dict[str, Any]] = {
        s.get("key"): s for s in arch["services"] if isinstance(s, dict) and s.get("key")
    }
    order: List[str] = [k for k in by_key]
    for svc in services:
        key = svc.get("key")
        if not key:
            continue
        if key in by_key:
            by_key[key] = {**by_key[key], **svc}
        else:
            by_key[key] = dict(svc)
            order.append(key)
    arch["services"] = [by_key[k] for k in order]

    by_ft: Dict[tuple, Dict[str, Any]] = {
        (c.get("from"), c.get("to")): c
        for c in arch["connections"]
        if isinstance(c, dict)
    }
    conn_order: List[tuple] = [k for k in by_ft]
    for conn in connections:
        ft = (conn.get("from"), conn.get("to"))
        if not ft[0] or not ft[1]:
            continue
        if ft in by_ft:
            by_ft[ft] = {**by_ft[ft], **conn}
        else:
            by_ft[ft] = dict(conn)
            conn_order.append(ft)
    arch["connections"] = [by_ft[k] for k in conn_order]

    if description:
        arch["description"] = description

    try:
        repo.save(session_id, arch)
    except Exception as exc:  # noqa: BLE001
        return {"error": f"failed to save architecture state: {exc}"}

    return {
        "status": "ok",
        "services": len(arch["services"]),
        "connections": len(arch["connections"]),
    }


def execute_ingest_discovery(
    repo: Any,
    session_id: Optional[str],
    payload: Optional[Dict[str, Any]],
) -> str:
    """Tool executor (E3): map inline discovery to the World Model + persist.

    Wraps :func:`discovery_to_world_model` + :func:`apply_to_world_model` for the
    ``ingest_discovery`` agent tool. ``payload`` carries ``assets`` and/or
    ``edges`` (network flows); move-groups are derived from the edges when not
    supplied. Returns a JSON **string** and never raises, so a tool call can't
    crash a turn.
    """
    payload = payload or {}
    assets = payload.get("assets") or []
    edges = payload.get("edges") or payload.get("flows") or []
    groups = payload.get("move_groups") or []
    persist = payload.get("persist", True)
    provider = str(payload.get("provider") or "gcp").lower()

    if not assets and not edges:
        return json.dumps(
            {"error": "provide 'assets' (inventory) and/or 'edges' (network flows) to ingest"}
        )

    if not groups and edges:
        try:
            from .eda_vm_network import derive_move_groups

            groups = [g.to_dict() for g in derive_move_groups([_as_flow(e) for e in edges])]
        except Exception:  # noqa: BLE001
            groups = []

    design = discovery_to_world_model(assets, edges, groups, provider=provider)
    out: Dict[str, Any] = {
        "summary": design["summary"],
        "move_groups": groups,
        "canvas_actions": design["canvas_actions"],
    }
    if persist:
        out["persisted"] = apply_to_world_model(
            repo,
            session_id or "",
            design["services"],
            design["connections"],
            description="Imported from migration discovery (assets + network dependencies).",
        )
    return json.dumps(out)
