"""Discovery-artifact parsers (Epic E1).

Parse the artifacts a presales/migration engagement collects into the structured
records the Design skill consumes:

* :func:`parse_asset_inventory` — an asset-inventory ``.xlsx`` (e.g. a GCP
  Migration Center export): machines with CPU/memory/storage/OS/licensing.
* :func:`parse_network_dependencies` — a network-dependency capture
  (``.csv``/``.xlsx``): directed host-to-host flows with port/protocol/process.

Both accept a filesystem path, raw ``bytes`` or a file-like object (so the
upload router can pass the request body without touching disk), detect columns
by **normalized header aliases** (real exports vary in column naming), and
report malformed rows in :class:`ParseResult.errors` instead of crashing.
"""

from __future__ import annotations

import csv
import io
import os
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple, Union

from .models import Asset, FlowEdge, ParseResult

Source = Union[str, bytes, bytearray, "os.PathLike[str]", io.IOBase]

# --- header aliasing ---------------------------------------------------------

_ASSET_ALIASES: Dict[str, Tuple[str, ...]] = {
    "name": ("machinename", "machine", "vmname", "vm", "name", "hostname", "host",
             "servername", "server", "computername", "instancename", "instance"),
    "os": ("os", "operatingsystem", "osname", "ostype", "platform", "guestos"),
    "cpu_cores": ("cpu", "cpus", "vcpu", "vcpus", "cores", "corecount", "cpucores",
                  "cpucount", "numberofcores", "processorcount", "numcpu"),
    "memory": ("memory", "memorymb", "memorygb", "memorymib", "ram", "ramgb",
               "rammb", "totalmemory", "memorybytes", "memorysizemb"),
    "storage": ("storage", "storagegb", "storagemb", "disk", "diskgb", "diskspace",
                "totaldisk", "capacity", "provisionedstoragegb", "storagebytes",
                "disksizegb"),
    "ip": ("ip", "ipaddress", "ipaddresses", "ipaddr", "primaryip", "privateip",
           "ipv4", "ipv4address"),
    "licensing": ("license", "licenses", "licensing", "licensetype", "sku"),
    "role": ("role", "approle", "application", "applicationname", "tag", "tags",
             "workload", "function", "appgroup", "group"),
}

_FLOW_ALIASES: Dict[str, Tuple[str, ...]] = {
    "source": ("source", "src", "sourceip", "srcip", "sourcehost", "srchost",
               "client", "clientip", "from", "fromip", "sourcename", "sourcevm"),
    "target": ("target", "dst", "dest", "destination", "destip", "dstip", "destinationip",
               "desthost", "server", "serverip", "to", "toip", "targetname", "targetvm"),
    "port": ("port", "destport", "destinationport", "dstport", "serverport", "targetport"),
    "protocol": ("protocol", "proto", "ipprotocol", "transport"),
    "process": ("process", "processname", "service", "servicename", "application",
                "appname", "agent", "program"),
    "bytes": ("bytes", "totalbytes", "bytestransferred", "databytes", "volume"),
    "connections": ("connections", "count", "connectioncount", "flows", "flowcount",
                    "sessions", "hits"),
}


def _norm(header: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(header or "").lower())


def _map_headers(headers: Sequence[Any], aliases: Dict[str, Tuple[str, ...]]) -> Dict[str, int]:
    """Map logical field -> column index using normalized header aliases.

    First exact-alias match wins; falls back to substring containment so
    ``"Memory (MB)"`` still maps to ``memory``.
    """
    normed = [_norm(h) for h in headers]
    mapping: Dict[str, int] = {}
    for field_name, names in aliases.items():
        idx = next((i for i, h in enumerate(normed) if h in names), None)
        if idx is None:
            idx = next(
                (i for i, h in enumerate(normed)
                 if h and any(h == n or h.startswith(n) for n in names)),
                None,
            )
        if idx is not None:
            mapping[field_name] = idx
    return mapping


# --- value coercion ----------------------------------------------------------

def _num(val: Any) -> Optional[float]:
    if val is None:
        return None
    if isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace(",", "")
    if not s:
        return None
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    return float(m.group()) if m else None


def _to_gb(val: Any, header_norm: str) -> Optional[float]:
    """Coerce a memory/storage cell to GB, using the header's unit hint."""
    n = _num(val)
    if n is None:
        return None
    if "byte" in header_norm:
        n = n / (1024 ** 3)
    elif "mb" in header_norm or "mib" in header_norm:
        n = n / 1024
    elif "tb" in header_norm or "tib" in header_norm:
        n = n * 1024
    # else: assume already GB (or unit-less GB-scale)
    return round(n, 2)


def _split_ips(val: Any) -> List[str]:
    if val is None:
        return []
    return [p.strip() for p in re.split(r"[;,/\s]+", str(val)) if p.strip()]


def _is_xlsx_bytes(data: bytes) -> bool:
    # XLSX is a zip container; .xls (OLE) and CSV are not.
    return data[:4] == b"PK\x03\x04"


# --- row extraction (unify xlsx + csv to list-of-rows) -----------------------

def _read_xlsx_rows(source: Source, max_rows: int) -> List[List[Any]]:
    import openpyxl  # local import: only when an xlsx is actually parsed

    if isinstance(source, (bytes, bytearray)):
        handle: Any = io.BytesIO(bytes(source))
    else:
        handle = source
    wb = openpyxl.load_workbook(handle, data_only=True, read_only=True)
    try:
        ws = wb.worksheets[0]
        rows: List[List[Any]] = []
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i >= max_rows:
                break
            rows.append(list(row))
        return rows
    finally:
        wb.close()


def _read_csv_rows(source: Source, max_rows: int) -> List[List[Any]]:
    if isinstance(source, (bytes, bytearray)):
        text = bytes(source).decode("utf-8-sig", errors="replace")
    elif hasattr(source, "read"):
        raw = source.read()  # type: ignore[union-attr]
        text = raw.decode("utf-8-sig", errors="replace") if isinstance(raw, (bytes, bytearray)) else str(raw)
    else:
        with open(source, "r", encoding="utf-8-sig", errors="replace", newline="") as fh:  # type: ignore[arg-type]
            text = fh.read()
    reader = csv.reader(io.StringIO(text))
    rows: List[List[Any]] = []
    for i, row in enumerate(reader):
        if i >= max_rows:
            break
        rows.append(list(row))
    return rows


def _looks_like_xlsx(source: Source, filename: Optional[str]) -> bool:
    name = (filename or (source if isinstance(source, str) else "") or "").lower()
    if name.endswith((".xlsx", ".xlsm")):
        return True
    if name.endswith(".csv"):
        return False
    if isinstance(source, (bytes, bytearray)):
        return _is_xlsx_bytes(bytes(source[:4]))
    return False


def _header_row(rows: List[List[Any]]) -> int:
    """Index of the first non-empty row (some exports have leading blanks)."""
    for i, row in enumerate(rows):
        if any(str(c).strip() for c in row if c is not None):
            return i
    return 0


# --- public API --------------------------------------------------------------

def parse_asset_inventory(source: Source, *, filename: Optional[str] = None,
                          max_rows: int = 100_000) -> ParseResult:
    """Parse an asset-inventory ``.xlsx`` into :class:`Asset` records.

    Detects columns by normalized header aliases (machine name, OS, CPU cores,
    memory, storage, IPs, licensing, role). Memory/storage are normalized to GB
    using the column's unit hint. Rows without a machine name, and rows that
    raise while coercing, are reported in ``errors`` — never fatal.
    """
    result = ParseResult(kind="assets")
    try:
        if _looks_like_xlsx(source, filename):
            rows = _read_xlsx_rows(source, max_rows)
        else:
            # Asset inventories are normally xlsx; tolerate csv too.
            rows = _read_csv_rows(source, max_rows)
    except Exception as exc:  # noqa: BLE001
        result.warnings.append(f"could not read workbook: {exc}")
        return result

    if not rows:
        result.warnings.append("file is empty")
        return result

    hidx = _header_row(rows)
    headers = rows[hidx]
    result.columns = [str(h).strip() for h in headers if h is not None]
    col = _map_headers(headers, _ASSET_ALIASES)
    if "name" not in col:
        col["name"] = 0
        result.warnings.append("no machine-name column detected; using the first column")

    mem_hdr = _norm(headers[col["memory"]]) if "memory" in col else ""
    sto_hdr = _norm(headers[col["storage"]]) if "storage" in col else ""

    def cell(row: List[Any], key: str) -> Any:
        i = col.get(key)
        return row[i] if i is not None and i < len(row) else None

    for n, row in enumerate(rows[hidx + 1:], start=hidx + 2):
        if not any(str(c).strip() for c in row if c is not None):
            continue
        try:
            name = str(cell(row, "name") or "").strip()
            if not name:
                result.errors.append({"row": n, "error": "missing machine name"})
                continue
            cpu = _num(cell(row, "cpu_cores"))
            asset = Asset(
                name=name,
                os=str(cell(row, "os") or "").strip(),
                cpu_cores=int(round(cpu)) if cpu is not None else None,
                memory_gb=_to_gb(cell(row, "memory"), mem_hdr),
                storage_gb=_to_gb(cell(row, "storage"), sto_hdr),
                ip_addresses=_split_ips(cell(row, "ip")),
                licensing=str(cell(row, "licensing") or "").strip(),
                role=str(cell(row, "role") or "").strip(),
                source_row=n,
            )
            result.records.append(asset)
        except Exception as exc:  # noqa: BLE001
            result.errors.append({"row": n, "error": str(exc)})
    return result


def parse_network_dependencies(source: Source, *, filename: Optional[str] = None,
                               max_rows: int = 1_000_000) -> ParseResult:
    """Parse a network-dependency capture (``.csv``/``.xlsx``) into :class:`FlowEdge`.

    Detects source/target/port/protocol/process/bytes/connections columns by
    alias. Rows missing a source or target endpoint are reported in ``errors``.
    """
    result = ParseResult(kind="network")
    try:
        if _looks_like_xlsx(source, filename):
            rows = _read_xlsx_rows(source, max_rows)
        else:
            rows = _read_csv_rows(source, max_rows)
    except Exception as exc:  # noqa: BLE001
        result.warnings.append(f"could not read capture: {exc}")
        return result

    if not rows:
        result.warnings.append("file is empty")
        return result

    hidx = _header_row(rows)
    headers = rows[hidx]
    result.columns = [str(h).strip() for h in headers if h is not None]
    col = _map_headers(headers, _FLOW_ALIASES)
    if "source" not in col or "target" not in col:
        result.warnings.append(
            "could not detect source/target columns; expected headers like "
            "'source'/'destination' (or src/dst, client/server)"
        )
        return result

    def cell(row: List[Any], key: str) -> Any:
        i = col.get(key)
        return row[i] if i is not None and i < len(row) else None

    for n, row in enumerate(rows[hidx + 1:], start=hidx + 2):
        if not any(str(c).strip() for c in row if c is not None):
            continue
        try:
            src = str(cell(row, "source") or "").strip()
            tgt = str(cell(row, "target") or "").strip()
            if not src or not tgt:
                result.errors.append({"row": n, "error": "missing source or target"})
                continue
            port = _num(cell(row, "port"))
            nbytes = _num(cell(row, "bytes"))
            conns = _num(cell(row, "connections"))
            edge = FlowEdge(
                source=src,
                target=tgt,
                port=int(port) if port is not None else None,
                protocol=str(cell(row, "protocol") or "").strip(),
                process=str(cell(row, "process") or "").strip(),
                bytes=int(nbytes) if nbytes is not None else None,
                connections=int(conns) if conns is not None else None,
                source_row=n,
            )
            result.records.append(edge)
        except Exception as exc:  # noqa: BLE001
            result.errors.append({"row": n, "error": str(exc)})
    return result
