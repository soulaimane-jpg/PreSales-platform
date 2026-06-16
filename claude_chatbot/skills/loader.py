"""Skill registry + discovery (WS1.2).

Loads ``skills/<id>/SKILL.md`` (YAML frontmatter + markdown body) and provides
**skill discovery** — the matcher that replaces the coordinator's routing call.

* In production, the model reads each skill's ``description`` (written as a
  trigger condition) and picks the skill(s) to engage.
* The deterministic ``discover()`` here scores skills by their ``triggers``
  keyword list — free, reproducible, and used by CI + the eval gate. It mirrors
  the legacy heuristic router so routing accuracy is preserved at parity.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import yaml

logger = logging.getLogger("skills.loader")

_SKILLS_DIR = Path(__file__).resolve().parent


@dataclass
class Skill:
    id: str
    title: str
    description: str
    category: str = "specialist"
    allowed_tools: List[str] = field(default_factory=list)
    triggers: List[str] = field(default_factory=list)
    body: str = ""
    path: Optional[str] = None


def _parse_skill_md(text: str) -> Tuple[Dict[str, Any], str]:
    """Split a SKILL.md into (frontmatter dict, markdown body)."""
    if text.lstrip().startswith("---"):
        # Tolerate a leading blank line before the first '---'.
        stripped = text.lstrip("\n")
        parts = stripped.split("---", 2)
        if len(parts) >= 3:
            meta = yaml.safe_load(parts[1]) or {}
            return (meta if isinstance(meta, dict) else {}), parts[2].lstrip("\n")
    return {}, text


def _load_skill(skill_md: Path) -> Optional[Skill]:
    try:
        meta, body = _parse_skill_md(skill_md.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        logger.warning("failed to load skill %s: %s", skill_md, exc)
        return None
    name = str(meta.get("name") or skill_md.parent.name)
    tools = meta.get("allowed-tools") or meta.get("allowed_tools") or []
    return Skill(
        id=name,
        title=str(meta.get("title") or name),
        description=str(meta.get("description") or "").strip(),
        category=str(meta.get("category") or "specialist"),
        allowed_tools=[str(t) for t in tools],
        triggers=[
            str(t).lower() for t in (meta.get("triggers") or []) if str(t).strip()
        ],
        body=body,
        path=str(skill_md),
    )


class SkillRegistry:
    """Discovers + holds the SKILL.md skills; provides query→skill discovery."""

    def __init__(self, skills_dir: Optional[Path] = None):
        self._dir = Path(skills_dir) if skills_dir else _SKILLS_DIR
        self._skills: Dict[str, Skill] = {}
        self._load_all()

    def _load_all(self) -> None:
        if not self._dir.exists():
            return
        for sub in sorted(self._dir.iterdir()):
            if not sub.is_dir():
                continue
            md = sub / "SKILL.md"
            if md.exists():
                skill = _load_skill(md)
                if skill:
                    self._skills[skill.id] = skill

    def all(self) -> List[Skill]:
        return list(self._skills.values())

    def ids(self) -> List[str]:
        return list(self._skills.keys())

    def get(self, skill_id: str) -> Optional[Skill]:
        return self._skills.get(skill_id)

    def catalog(self) -> List[Dict[str, Any]]:
        """Name + description + tools, for LLM-driven skill discovery."""
        return [
            {
                "id": s.id,
                "title": s.title,
                "description": s.description,
                "category": s.category,
                "allowed_tools": s.allowed_tools,
            }
            for s in self._skills.values()
        ]

    def discover(self, query: str, *, max_skills: int = 4) -> List[str]:
        """Deterministic keyword discovery (mirrors the heuristic router).

        Returns skill ids whose triggers match the query, ranked by hit count
        and capped at ``max_skills``. An empty list means out-of-scope (the
        runtime should ask a clarifying question).
        """
        msg = (query or "").lower()
        scored: List[Tuple[str, int]] = []
        for skill in self._skills.values():
            hits = sum(1 for kw in skill.triggers if kw in msg)
            if hits:
                scored.append((skill.id, hits))
        scored.sort(key=lambda pair: pair[1], reverse=True)
        return [sid for sid, _ in scored[:max_skills]]


# Process-wide singleton (cheap to build; reads 7 small files).
registry = SkillRegistry()


def reset_registry() -> None:
    """Test hook — rebuild the singleton."""
    global registry
    registry = SkillRegistry()
