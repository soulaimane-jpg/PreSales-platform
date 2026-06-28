"""Reusable Diana helper utilities.

Extracted verbatim from ``main.py`` during the architecture overhaul.  These are
the provider-agnostic building blocks used by the Diana chat/generation
endpoints (and the marketing ``/chat`` + agent-ui endpoints): text/JSON
compaction, service-key canonicalization, GraphRAG / world-model context
retrieval, architecture scoring and the deterministic draft builder.

The async, Claude-backed ``_build_ai_draft`` orchestrator remains co-located
with the Diana endpoints in ``main.py`` and imports these helpers.
"""

from __future__ import annotations

import json
import os
import re
import uuid
from typing import Any, Dict, List, Optional

from catalog import ALL_SERVICES
from graphrag.retrieval import get_vector_retriever_from_env
from logging_config import get_logger

logger = get_logger(__name__)


def _normalize_provider(raw: Optional[str]) -> str:
    p = (raw or "").strip().lower()
    if p in {"gcp", "aws", "azure"}:
        return p
    if "aws" in p or "amazon" in p:
        return "aws"
    if "azure" in p or "microsoft" in p:
        return "azure"
    return "gcp"


def _truncate_text(text: Any, max_chars: int) -> str:
    s = str(text or "")
    if max_chars <= 0:
        return ""
    if len(s) <= max_chars:
        return s
    if max_chars <= 1:
        return "…"
    return s[: max_chars - 1] + "…"


def _compact_json(obj: Any, max_chars: int) -> str:
    try:
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    except Exception:
        raw = str(obj)
    return _truncate_text(raw, max_chars)


def _trim_messages(
    messages: List[Dict[str, str]],
    *,
    max_messages: int = 14,
    max_chars_per_message: int = 1400,
) -> List[Dict[str, str]]:
    if not messages:
        return []
    cleaned: List[Dict[str, str]] = []
    for m in messages:
        role = str((m or {}).get("role") or "user")
        if role not in {"user", "assistant"}:
            continue
        content = _truncate_text((m or {}).get("content") or "", max_chars_per_message)
        if not content.strip():
            continue
        cleaned.append({"role": role, "content": content})
    if len(cleaned) <= max_messages:
        return cleaned
    return cleaned[-max_messages:]


def _compact_simulation_summary(simulation_results: Any, max_chars: int = 1200) -> str:
    if not simulation_results or not isinstance(simulation_results, dict):
        return "[Simulation not run]"
    try:
        risk = simulation_results.get("risk") or {}
        cost = simulation_results.get("cost") or {}
        evolution = simulation_results.get("evolution") or {}
        performance = simulation_results.get("performance") or {}
        compact = {
            "risk": {
                "spof_count": risk.get("spof_count"),
                "redundancy_gaps_count": len(risk.get("redundancy_gaps") or []),
                "top_recommendations": (risk.get("recommendations") or [])[:3],
            },
            "cost": {
                "budget_constraint": cost.get("budget_constraint"),
                "estimated_range": cost.get("estimated_range"),
                "top_optimizations": (cost.get("optimization_opportunities") or [])[:3],
            },
            "evolution": {
                "growth_rate": evolution.get("growth_rate"),
                "top_scaling_recommendations": (
                    evolution.get("scaling_recommendations") or []
                )[:3],
            },
            "performance": {
                "latency_target": performance.get("latency_target"),
                "throughput_target": performance.get("throughput_target"),
                "top_capacity_recommendations": (
                    performance.get("capacity_recommendations") or []
                )[:3],
            },
        }
        return _compact_json(compact, max_chars)
    except Exception:
        return _truncate_text(str(simulation_results), max_chars)


def _log_prompt_stats(
    label: str, system_prompt: str, messages: List[Dict[str, str]]
) -> None:
    if str(os.getenv("DIANA_PROMPT_DEBUG") or "").strip() != "1":
        return
    try:
        sys_chars = len(system_prompt or "")
        msg_chars = sum(
            len(str((m or {}).get("content") or "")) for m in (messages or [])
        )
        total_chars = sys_chars + msg_chars
        est_tokens = max(1, total_chars // 4)
        logger.info(
            f"🧮 prompt[{label}] messages={len(messages or [])} sys_chars={sys_chars} msg_chars={msg_chars} total_chars={total_chars} est_tokens~={est_tokens}"
        )
    except Exception:
        return


def _sse(payload: Dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _normalize_key(value: str) -> str:
    return (value or "").strip().lower().replace("-", "_").replace(" ", "_")


def _extract_json_from_text(text: str) -> Optional[Dict]:
    if not text:
        return None

    fenced = re.search(r"```json\s*([\s\S]*?)\s*```", text, re.IGNORECASE)
    if fenced:
        try:
            return json.loads(fenced.group(1).strip())
        except Exception:
            pass

    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        try:
            return json.loads(match.group(0))
        except Exception:
            return None

    return None


_SERVICE_KEY_INDEX_CACHE: Dict[int, Dict[str, str]] = {}


def _get_service_key_index(services: Dict) -> Dict[str, str]:
    cache_key = id(services)
    cached = _SERVICE_KEY_INDEX_CACHE.get(cache_key)
    if cached is not None:
        return cached

    index: Dict[str, str] = {}
    for k in (services or {}).keys():
        nk = _normalize_key(str(k))
        if nk and nk not in index:
            index[nk] = str(k)

    _SERVICE_KEY_INDEX_CACHE[cache_key] = index
    return index


def _canonicalize_service_key(
    raw_key: str,
    services: Optional[Dict] = None,
    provider: Optional[str] = None,
    *,
    keep_unknown: bool = False,
) -> Optional[str]:
    if not raw_key:
        return None

    services = services or ALL_SERVICES
    index = _get_service_key_index(services)

    raw = str(raw_key).strip()
    if raw in services:
        return raw

    key = _normalize_key(raw)
    if key in index:
        return index[key]

    aliases = {
        "cloud_load_balancing": ["load_balancer"],
        "load_balancing": ["load_balancer"],
        "lb": [
            "Elastic-Load-Balancing",
            "azure_load_balancer",
            "load_balancer",
        ],
        "s3": ["Simple-Storage-Service"],
        "elb": ["Elastic-Load-Balancing"],
        "cloudrun": ["cloud_run"],
        "cloudsql": ["cloud_sql"],
        "cloudstorage": ["cloud_storage"],
        "gcs": ["cloud_storage"],
        "pub_sub": ["pubsub"],
        "pub/sub": ["pubsub"],
        "cloudkms": ["cloud_kms"],
        "vpc": ["Virtual-Private-Cloud", "vpc"],
    }

    if key == "kms" and "cloud_kms" in services and "KMS" not in services:
        return "cloud_kms"

    for cand in aliases.get(key, []):
        if not cand:
            continue
        if cand in services:
            return cand
        cand_norm = _normalize_key(cand)
        if cand_norm in index:
            return index[cand_norm]

    if keep_unknown and re.fullmatch(r"[a-z][a-z0-9_]{1,63}", key or ""):
        # Convention-based breadth: a well-formed but uncatalogued key is a real
        # (if unlisted) service, not a hallucination — GCP/AWS/Azure expose far
        # more services than the static catalog enumerates. Keep it (rendered
        # with a generic icon) instead of silently dropping it.
        return key

    return None


def _get_graphrag_context(query: str, top_k: int = 5, max_chars: int = 2400) -> str:
    try:
        retriever = get_vector_retriever_from_env()
        if retriever is None:
            return ""

        chunks = retriever.retrieve(query, top_k=top_k)
        if not chunks:
            return ""

        parts = []
        for c in chunks[:top_k]:
            meta = (c or {}).get("metadata") or {}
            source = meta.get("source") or meta.get("file_name") or "unknown"
            text = str((c or {}).get("text") or "").strip()
            if not text:
                continue
            if len(text) > 800:
                text = text[:800] + "…"
            parts.append(f"[{source}]\n{text}")

        out = "\n\n".join(parts).strip()
        if not out:
            return ""
        return out[:max_chars]
    except Exception:
        return ""


def _get_world_model_snapshot(
    query: str, max_entities: int = 12, max_chars: int = 2400
) -> str:
    """Return a compact snapshot of the in-memory NetworkX graph neighborhood.

    Neo4j has been removed (Qdrant handles vector retrieval); the graph +
    world-model features run on the process-local NetworkX store populated via
    graphrag ingestion. Best-effort: returns an empty string if nothing relevant
    has been ingested in this server process.
    """

    try:
        from graphrag.api import _get_graph_store

        graph = _get_graph_store()
        found = graph.search_entities(query, limit=max_entities)
        if not found:
            return ""

        entities_out = []
        for e in found:
            ent_type = str(e.type or "Entity")
            name = str(e.name or e.id or "")
            if name:
                entities_out.append(f"- {ent_type}: {name}")

        rels_out = []
        seen = set()
        for i in range(len(found) - 1):
            for pth in graph.paths_between(
                found[i].id, found[i + 1].id, max_hops=2, limit=2
            ):
                for r in pth.relationships:
                    key = (r.from_id, r.type, r.to_id)
                    if key in seen:
                        continue
                    seen.add(key)
                    rels_out.append(f"- ({r.from_id}) -[{r.type}]-> ({r.to_id})")

        if not entities_out and not rels_out:
            return ""

        out = "World model entities:\n" + "\n".join(entities_out[:max_entities])
        if rels_out:
            out += "\n\nWorld model relations:\n" + "\n".join(
                rels_out[: max_entities * 2]
            )
        return out[:max_chars]
    except Exception:
        return ""


def _extract_service_keys(current_architecture: Optional[Dict]) -> set:
    if not current_architecture:
        return set()
    shapes = current_architecture.get("shapes", []) or []
    keys = set()
    for shape in shapes:
        if shape.get("type") != "cloud-icon":
            continue
        cloud_icon = shape.get("cloudIcon") or {}
        key = cloud_icon.get("name") or shape.get("text")
        if key:
            keys.add(_normalize_key(str(key)))
    return keys


def _score_architecture(service_keys: set) -> Dict:
    keys = {_normalize_key(str(k)) for k in (service_keys or set())}

    def has(*names: str) -> bool:
        return any(n in keys for n in names)

    security = 50
    reliability = 50
    cost = 50
    performance = 50

    # Track the concrete signals that moved each category score (so the UI can
    # show *why* — feature importance) and how many of the capabilities we look
    # for were actually assessable (coverage -> an honest confidence, instead of
    # a hardcoded constant).
    drivers: List[Dict[str, Any]] = []
    capability_checks = 0  # beneficial capabilities the heuristic looks for
    capabilities_present = 0  # how many of those were actually found

    def signal(category: str, label: str, delta: int) -> None:
        drivers.append({"category": category, "label": label, "delta": int(delta)})

    def capability(present: bool) -> bool:
        nonlocal capability_checks, capabilities_present
        capability_checks += 1
        if present:
            capabilities_present += 1
        return present

    # Secrets management (GCP / AWS / Azure equivalents)
    if capability(
        has(
            "secret_manager",
            "secrets_manager",
            "aws_secrets_manager",
            "key_vault",
            "azure_key_vault",
        )
    ):
        security += 12
        signal("security", "Secrets manager present", +12)
    else:
        security -= 12
        signal("security", "No secrets manager", -12)

    # Encryption key management
    if capability(has("cloud_kms", "kms", "aws_kms", "key_vault", "azure_key_vault")):
        security += 10
        signal("security", "Encryption key management (KMS)", +10)
    else:
        security -= 8
        signal("security", "No managed encryption keys (KMS)", -8)

    # Edge protection / WAF
    if capability(
        has(
            "cloud_armor",
            "waf",
            "aws_waf",
            "azure_waf",
            "front_door",
            "azure_front_door",
        )
    ):
        security += 8
        signal("security", "Edge protection / WAF present", +8)

    # Centralized logging
    if capability(
        has(
            "cloud_logging",
            "cloudwatch",
            "amazon_cloudwatch",
            "azure_monitor",
            "log_analytics",
            "stackdriver",
        )
    ):
        reliability += 8
        signal("reliability", "Centralized logging present", +8)
    else:
        reliability -= 10
        signal("reliability", "No centralized logging", -10)

    # Monitoring / alerting
    if capability(
        has(
            "cloud_monitoring",
            "cloudwatch",
            "amazon_cloudwatch",
            "azure_monitor",
            "application_insights",
        )
    ):
        reliability += 8
        signal("reliability", "Monitoring / alerting present", +8)
    else:
        reliability -= 10
        signal("reliability", "No monitoring / alerting", -10)

    # Load balancing for failover
    if capability(
        has(
            "cloud_load_balancing",
            "load_balancer",
            "elb",
            "elastic_load_balancing",
            "azure_lb",
            "application_gateway",
        )
    ):
        reliability += 6
        signal("reliability", "Load balancing for failover", +6)

    # Caching layer
    if capability(
        has(
            "memorystore",
            "elasticache",
            "azure_cache",
            "redis",
            "azure_cache_for_redis",
        )
    ):
        performance += 6
        cost += 4  # offloads repeated reads from paid database capacity
        signal("performance", "Caching layer present", +6)
        signal("cost", "Caching offloads paid DB reads", +4)

    # CDN
    if capability(has("cloud_cdn", "cloudfront", "amazon_cloudfront", "azure_cdn")):
        performance += 6
        cost += 4  # cached egress is cheaper than origin egress
        signal("performance", "CDN present", +6)
        signal("cost", "CDN reduces origin egress cost", +4)

    # Scale-to-zero compute avoids paying for idle capacity
    if capability(
        has(
            "cloud_run",
            "cloud_functions",
            "lambda",
            "aws_lambda",
            "azure_functions",
            "azure_container_apps",
            "fargate",
        )
    ):
        cost += 8
        signal("cost", "Scale-to-zero compute (no idle spend)", +8)

    # Always-on VM fleets without autoscaling signal cost less efficient.
    # This is an anti-pattern signal, not a capability we score coverage on.
    if has("compute_engine", "ec2", "azure_vm") and not has(
        "instance_group", "auto_scaling", "autoscaler", "vm_scale_sets"
    ):
        cost -= 6
        signal("cost", "Always-on VMs without autoscaling", -6)

    def clamp(v: int) -> int:
        return max(0, min(100, v))

    security = clamp(security)
    reliability = clamp(reliability)
    cost = clamp(cost)
    performance = clamp(performance)
    overall = clamp(round((security + reliability + cost + performance) / 4))

    # Confidence reflects how much evidence the heuristic had: an almost-empty
    # canvas exercises few capability checks (mostly default penalties) -> low
    # confidence; a canvas that lets us assess most capabilities -> high.
    coverage = (capabilities_present / capability_checks) if capability_checks else 0.0
    confidence = round(0.4 + 0.5 * coverage, 2)  # 0.40 (no evidence) .. 0.90 (full)

    # Surface the highest-impact signals first (feature importance).
    drivers.sort(key=lambda d: abs(d["delta"]), reverse=True)

    return {
        "overall": overall,
        "categories": {
            "security": security,
            "reliability": reliability,
            "cost": cost,
            "performance": performance,
        },
        "confidence": confidence,
        "drivers": drivers,
    }


def _build_draft(current_architecture: Optional[Dict], provider: str = "gcp") -> Dict:
    shapes = list((current_architecture or {}).get("shapes", []) or [])
    connections = list((current_architecture or {}).get("connections", []) or [])
    service_keys = _extract_service_keys({"shapes": shapes, "connections": connections})

    provider = _normalize_provider(provider)

    max_x = 150
    for shape in shapes:
        try:
            max_x = max(max_x, int(shape.get("x", 0)))
        except Exception:
            continue

    proposed_services = []
    findings = []

    def propose(service_key: str, finding: Dict):
        if service_key not in service_keys:
            proposed_services.append(service_key)
            findings.append(finding)

    propose(
        "cloud_logging",
        {
            "id": "obs-logging",
            "category": "reliability",
            "severity": "high",
            "title": "Add centralized logging",
            "description": "Centralized logs are essential for debugging, auditability, and incident response.",
        },
    )
    propose(
        "cloud_monitoring",
        {
            "id": "obs-monitoring",
            "category": "reliability",
            "severity": "high",
            "title": "Add monitoring and alerting",
            "description": "Metrics + alerting help detect failures early and enforce SLOs.",
        },
    )
    propose(
        "secret_manager",
        {
            "id": "sec-secrets",
            "category": "security",
            "severity": "high",
            "title": "Add Secret Manager",
            "description": "Store and access credentials with least privilege and audit trails.",
        },
    )
    propose(
        "cloud_kms",
        {
            "id": "sec-kms",
            "category": "security",
            "severity": "medium",
            "title": "Add Cloud KMS (CMEK option)",
            "description": "Enable controlled encryption and key rotation for sensitive workloads.",
        },
    )

    has_internet_entry = any(
        k in service_keys
        for k in {"cloud_load_balancing", "load_balancer", "api_gateway", "apigee"}
    )
    if has_internet_entry:
        propose(
            "cloud_armor",
            {
                "id": "sec-waf",
                "category": "security",
                "severity": "medium",
                "title": "Add Cloud Armor (WAF/DDoS)",
                "description": "If the system is internet-facing, edge protection reduces exposure.",
            },
        )

    operations = []
    new_shapes = []
    for idx, service_key in enumerate(proposed_services):
        service_info = ALL_SERVICES.get(
            service_key,
            {
                "name": service_key.replace("_", " ").title(),
                "category": "General",
                "icon": f"{service_key}.svg",
            },
        )

        is_external = service_info.get("external", False)
        icon_file = service_info.get("icon", f"{service_key}.svg")
        service_provider = _normalize_provider(
            service_info.get("provider")
            if isinstance(service_info.get("provider"), str)
            else provider
        )
        icon_path = None
        if is_external:
            icon_path = f"/logo-cloud/{icon_file}"
        elif service_provider == "gcp":
            icon_path = f"/logo-cloud/gcp_svg/{icon_file}"
        elif service_provider == "aws":
            icon_path = f"/logo-cloud/aws/{icon_file}"
        else:
            icon_path = f"/logo-cloud/azure/{icon_file}"

        shape_id = f"diana-draft-{service_key}-{uuid.uuid4().hex[:8]}"
        shape = {
            "id": shape_id,
            "type": "cloud-icon",
            "x": max_x + 220,
            "y": 150 + (idx * 180),
            "width": 140,
            "height": 120,
            "cloudIcon": {
                "name": service_key,
                "category": service_info.get("category", "General"),
                "provider": "external" if is_external else service_provider,
                "path": icon_path,
            },
            "text": service_info.get("name", service_key.replace("_", " ").title()),
            "isNew": True,
        }
        operations.append({"op": "add_shape", "shape": shape})
        new_shapes.append(shape)

    after = {
        "shapes": shapes + new_shapes,
        "connections": connections,
    }

    score = _score_architecture(service_keys.union(set(proposed_services)))

    present = []
    future = []

    if "cloud_logging" in proposed_services or "cloud_monitoring" in proposed_services:
        present.append(
            "Improved observability (faster incident detection and troubleshooting)."
        )
        future.append("Define SLOs and alert thresholds to avoid noisy paging.")

    if "secret_manager" in proposed_services:
        present.append("Reduced credential sprawl by centralizing secrets.")
        future.append(
            "Plan secret rotation and least-privilege IAM policies for access."
        )

    if "cloud_kms" in proposed_services:
        present.append("Introduced a path to customer-managed encryption keys (CMEK).")
        future.append(
            "Decide which datasets/buckets/databases need CMEK vs Google-managed keys."
        )

    if "cloud_armor" in proposed_services:
        present.append(
            "Reduced exposure for internet-facing workloads via edge protection."
        )
        future.append("Tune WAF rules and rate limits based on traffic patterns.")

    return {
        "findings": findings,
        "operations": operations,
        "after": after,
        "impact": {
            "present": present,
            "future": future,
        },
        "score": score,
    }
