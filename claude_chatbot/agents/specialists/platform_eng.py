"""Platform Engineering specialist."""

from ._llm_specialist import LLMSpecialist


class PlatformEngineeringSpecialist(LLMSpecialist):
    id = "platform_eng"
    title = "Platform Engineering Agent"
    description = (
        "Developer-platform health, golden-path templates, CI/CD, internal docs."
    )
    capabilities = (
        "platform",
        "developer experience",
        "dx",
        "golden path",
        "template",
        "scaffold",
        "ci",
        "cd",
        "pipeline",
        "backstage",
        "k8s",
        "kubernetes",
    )
    category = "operations"
