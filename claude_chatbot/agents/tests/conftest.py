"""Shared pytest fixtures.

Strips ``ANTHROPIC_API_KEY`` from the env so every test exercises the
deterministic offline code paths (heuristic router, mock tool data,
offline synthesizer).  Tests that need a real LLM must opt in
explicitly by setting the env var inside the test body.
"""

from __future__ import annotations

import os

import pytest


@pytest.fixture(autouse=True)
def _no_anthropic_key(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    yield


@pytest.fixture
def fresh_registry():
    from agents.registry import SpecialistRegistry

    return SpecialistRegistry()
