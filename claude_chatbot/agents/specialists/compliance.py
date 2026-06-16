"""Compliance & Governance specialist."""

from ._llm_specialist import LLMSpecialist


class ComplianceSpecialist(LLMSpecialist):
    id = "compliance"
    title = "Compliance & Governance Agent"
    description = (
        "Control-framework evidence (SOC 2 / ISO / HIPAA), policy drift, audit prep."
    )
    capabilities = (
        "soc2",
        "soc 2",
        "iso",
        "hipaa",
        "pci",
        "compliance",
        "audit",
        "policy",
        "governance",
        "evidence",
        "control",
    )
    category = "operations"
