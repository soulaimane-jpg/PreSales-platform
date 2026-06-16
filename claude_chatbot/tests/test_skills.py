"""WS1.2 — Agent Skills registry + discovery tests (offline)."""

from __future__ import annotations

from skills.loader import SkillRegistry

EXPECTED_IDS = {
    "finops",
    "sre",
    "network",
    "security",
    "compliance",
    "platform_eng",
    "solutions_architect",
}


def test_all_seven_skills_load():
    reg = SkillRegistry()
    assert set(reg.ids()) == EXPECTED_IDS


def test_skill_frontmatter_is_populated():
    reg = SkillRegistry()
    for skill in reg.all():
        assert skill.description, f"{skill.id} missing description"
        assert skill.triggers, f"{skill.id} missing triggers"
        assert skill.body.strip(), f"{skill.id} missing instructions body"
        # All but the Solutions Architect (which reuses Diana's loop) list tools.
        if skill.id != "solutions_architect":
            assert skill.allowed_tools, f"{skill.id} missing allowed-tools"


def test_discovery_picks_right_skill():
    reg = SkillRegistry()
    assert "finops" in reg.discover("What did we spend on BigQuery last month?")
    assert "sre" in reg.discover("Why is our GKE pod CPU spiking?")
    assert "network" in reg.discover("Is the load balancer dropping TLS sessions?")
    assert "security" in reg.discover("Are there any over-privileged IAM bindings?")
    assert "compliance" in reg.discover("How do I evidence SOC 2 CC6.1?")
    assert "platform_eng" in reg.discover(
        "Bootstrap a new service from the golden path"
    )
    assert "solutions_architect" in reg.discover("Design a multi-region architecture")
    # Out-of-scope -> no skill (runtime would clarify).
    assert reg.discover("Tell me a joke") == []


def test_discovery_matches_golden_set_at_parity():
    from evals import metrics
    from evals.schema import load_routing_cases

    reg = SkillRegistry()
    cases = load_routing_cases()
    assert cases, "golden routing set should be non-empty"
    accuracy = metrics.mean(
        (
            1.0
            if metrics.routing_passed(c.expected, reg.discover(c.query), c.mode)
            else 0.0
        )
        for c in cases
    )
    # Skill discovery must be at least as accurate as the legacy coordinator.
    assert accuracy >= 0.9, f"skill discovery accuracy {accuracy} below parity"
