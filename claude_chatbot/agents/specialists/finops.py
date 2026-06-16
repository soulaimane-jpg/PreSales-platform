"""FinOps specialist."""

from ._llm_specialist import LLMSpecialist


class FinOpsSpecialist(LLMSpecialist):
    id = "finops"
    title = "FinOps Agent"
    description = (
        "Cost optimisation, anomaly detection, commitment planning across GCP."
    )
    capabilities = (
        "cost",
        "spend",
        "billing",
        "budget",
        "savings",
        "rightsizing",
        "commitments",
        "anomaly",
        "forecast",
        "fin-ops",
        "finops",
    )
    category = "operations"
