"""Discovery data models (Epic E).

Structured records produced from migration-discovery artifacts (asset inventory,
performance data, network-dependency captures) and the move-groups derived from
them. Kept as plain dataclasses with ``to_dict`` so they serialize cleanly into
tool results / JSON API responses and feed the World Model handoff (E3).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional


@dataclass
class Asset:
    """A machine/VM from an asset-inventory export (E1)."""

    name: str
    os: str = ""
    cpu_cores: Optional[int] = None
    memory_gb: Optional[float] = None
    storage_gb: Optional[float] = None
    ip_addresses: List[str] = field(default_factory=list)
    licensing: str = ""
    role: str = ""
    source_row: Optional[int] = None
    extra: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "os": self.os,
            "cpu_cores": self.cpu_cores,
            "memory_gb": self.memory_gb,
            "storage_gb": self.storage_gb,
            "ip_addresses": list(self.ip_addresses),
            "licensing": self.licensing,
            "role": self.role,
            "source_row": self.source_row,
        }


@dataclass
class FlowEdge:
    """A directed network flow between two hosts from a dependency capture (E1)."""

    source: str
    target: str
    port: Optional[int] = None
    protocol: str = ""
    process: str = ""
    bytes: Optional[int] = None
    connections: Optional[int] = None
    source_row: Optional[int] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "source": self.source,
            "target": self.target,
            "port": self.port,
            "protocol": self.protocol,
            "process": self.process,
            "bytes": self.bytes,
            "connections": self.connections,
            "source_row": self.source_row,
        }


@dataclass
class MoveGroup:
    """An application-affinity cluster of hosts proposed as a migration wave (E2)."""

    id: str
    name: str
    members: List[str] = field(default_factory=list)
    wave: int = 1
    rationale: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "members": list(self.members),
            "wave": self.wave,
            "rationale": self.rationale,
            "size": len(self.members),
        }


@dataclass
class ParseResult:
    """Outcome of parsing one artifact: records plus per-row error reporting.

    Malformed rows are collected in ``errors`` (``{"row": int, "error": str}``)
    rather than aborting the parse, so a single bad row never loses the file.
    """

    kind: str
    records: List[Any] = field(default_factory=list)
    errors: List[Dict[str, Any]] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)
    columns: List[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return bool(self.records)

    def summary(self) -> Dict[str, Any]:
        return {
            "kind": self.kind,
            "parsed": len(self.records),
            "errors": len(self.errors),
            "warnings": len(self.warnings),
            "columns": list(self.columns),
        }

    def to_dict(self) -> Dict[str, Any]:
        return {
            "kind": self.kind,
            "summary": self.summary(),
            "records": [
                r.to_dict() if hasattr(r, "to_dict") else r for r in self.records
            ],
            "errors": list(self.errors),
            "warnings": list(self.warnings),
        }
