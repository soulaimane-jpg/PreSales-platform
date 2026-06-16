"""Cloud Security specialist."""

from ._llm_specialist import LLMSpecialist


class SecuritySpecialist(LLMSpecialist):
    id = "security"
    title = "Cloud Security Agent"
    description = "IAM hygiene, audit-log anomalies, SCC findings, secrets and posture."
    capabilities = (
        "iam",
        "permission",
        "least privilege",
        "audit",
        "scc",
        "vulnerability",
        "cve",
        "posture",
        "secret",
        "key rotation",
        "compromise",
        "exfiltration",
        "security",
    )
    category = "operations"
