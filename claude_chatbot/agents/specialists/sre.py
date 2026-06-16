"""Site Reliability Engineering specialist."""

from ._llm_specialist import LLMSpecialist


class SreSpecialist(LLMSpecialist):
    id = "sre"
    title = "Site Reliability Agent"
    description = (
        "Production health, incident triage, SLO/SLI analysis, deployment correlation."
    )
    capabilities = (
        "incident",
        "latency",
        "error",
        "outage",
        "slo",
        "sli",
        "5xx",
        "deployment",
        "rollback",
        "runbook",
        "reliability",
        "uptime",
    )
    category = "operations"
