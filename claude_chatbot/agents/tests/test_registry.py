from agents.registry import registry


def test_seven_specialists_present():
    ids = registry.ids()
    assert ids == [
        "finops",
        "sre",
        "network",
        "security",
        "compliance",
        "platform_eng",
        "solutions_architect",
    ]


def test_every_specialist_has_a_class():
    for sid in registry.ids():
        assert registry.get(sid) is not None, f"{sid} not built"


def test_tools_index_contains_real_and_mock():
    names = set(registry.tools().keys())
    # Real GCP tools
    for n in (
        "gcp.billing",
        "gcp.monitoring",
        "gcp.logging",
        "gcp.audit",
        "gcp.iam",
        "gcp.asset",
        "gcp.scc",
    ):
        assert n in names
    # GitHub tools
    for n in ("github.repo", "github.prs", "github.actions"):
        assert n in names
    # Mock tools
    for n in (
        "dns",
        "runbooks",
        "tickets",
        "secrets",
        "posture",
        "deployments",
        "container_orch",
        "internal_docs",
        "tracing",
        "iac_state",
    ):
        assert n in names


def test_catalog_contains_capabilities():
    catalog = registry.catalog()
    assert len(catalog) == 7
    finops = next(c for c in catalog if c["id"] == "finops")
    assert "billing" in finops["capabilities"]
    assert finops["available"] is True
