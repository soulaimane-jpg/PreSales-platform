"""Migration-discovery ingest + analysis (Epic E).

Public API:

* :func:`parse_asset_inventory`, :func:`parse_network_dependencies` (E1) —
  parse discovery artifacts into structured records.
* :func:`derive_move_groups` (E2) — application-affinity clusters / waves.
* :func:`discovery_to_world_model`, :func:`apply_to_world_model` (E3) — map the
  discovery to the target topology + persist it to the World Model.
"""

from __future__ import annotations

from .eda_vm_network import (
    build_graph,
    cluster_by_affinity,
    derive_move_groups,
    drop_tooling_noise,
    is_tooling_noise,
    summarize,
)
from .models import Asset, FlowEdge, MoveGroup, ParseResult
from .parsers import parse_asset_inventory, parse_network_dependencies
from .world_model_mapping import (
    apply_to_world_model,
    discovery_to_world_model,
    execute_ingest_discovery,
)

__all__ = [
    "Asset",
    "FlowEdge",
    "MoveGroup",
    "ParseResult",
    "parse_asset_inventory",
    "parse_network_dependencies",
    "build_graph",
    "cluster_by_affinity",
    "derive_move_groups",
    "drop_tooling_noise",
    "is_tooling_noise",
    "summarize",
    "discovery_to_world_model",
    "apply_to_world_model",
    "execute_ingest_discovery",
]
