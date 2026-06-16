"""Network Reliability specialist."""

from ._llm_specialist import LLMSpecialist


class NetworkSpecialist(LLMSpecialist):
    id = "network"
    title = "Network Reliability Agent"
    description = (
        "DNS, load balancers, edge routing, TLS, IaC drift on network resources."
    )
    capabilities = (
        "dns",
        "load balancer",
        "lb",
        "tls",
        "ssl",
        "cdn",
        "vpc",
        "subnet",
        "firewall",
        "routing",
        "egress",
        "ingress",
        "network",
    )
    category = "operations"
