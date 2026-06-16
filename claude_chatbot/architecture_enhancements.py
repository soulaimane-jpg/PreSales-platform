"""
Architecture Enhancements for Diana AI
- LT1: Architecture Validation Layer
- LT2: Template-based Architecture Generation
- LT3: Multi-region Architecture Support
- LT4: Architecture Diff/Versioning
- LT5: Export Capabilities (Terraform/CloudFormation)
"""

import hashlib
import json
import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional

# =============================================================================
# LT1: ARCHITECTURE VALIDATION LAYER
# =============================================================================


class ArchitectureValidator:
    """Post-generation validation for architecture quality and correctness."""

    REQUIRED_LAYERS = {
        "edge": [
            "cdn",
            "load_balancing",
            "load_balancer",
            "cloudfront",
            "alb",
            "nlb",
            "elb",
            "azure_front_door",
            "azure_cdn",
            "azure_lb",
            "cloud_cdn",
            "cloud_load_balancing",
            "route53",
            "cloud_dns",
            "waf",
            "aws_waf",
            "azure_waf",
            "cloud_armor",
            "shield",
        ],
        "compute": [
            "cloud_run",
            "compute_engine",
            "gke",
            "cloud_functions",
            "ec2",
            "ecs",
            "fargate",
            "eks",
            "lambda",
            "app_runner",
            "azure_vm",
            "azure_functions",
            "azure_app_service",
            "azure_container_apps",
            "aks",
        ],
        "data": [
            "cloud_sql",
            "cloud_spanner",
            "alloydb",
            "bigquery",
            "cloud_storage",
            "firestore",
            "memorystore",
            "bigtable",
            "pubsub",
            "rds",
            "aurora",
            "dynamodb",
            "s3",
            "elasticache",
            "redis",
            "sqs",
            "sns",
            "azure_sql",
            "cosmos_db",
            "blob_storage",
            "azure_cache",
            "azure_service_bus",
        ],
        "security_ops": [
            "cloud_monitoring",
            "cloud_logging",
            "secret_manager",
            "cloud_kms",
            "cloudwatch",
            "cloudtrail",
            "secrets_manager",
            "kms",
            "cognito",
            "azure_monitor",
            "azure_key_vault",
            "azure_ad",
        ],
    }

    @staticmethod
    def validate(
        nodes: List[Dict], edges: List[Dict], provider: str = "aws"
    ) -> Dict[str, Any]:
        """
        Validate architecture completeness and correctness.
        Returns a report with issues, warnings, and score.
        """
        issues = []
        warnings = []
        info = []

        node_keys = set()
        node_labels = {}
        for n in nodes:
            key = n.get("id") or n.get("data", {}).get("key", "")
            label = n.get("data", {}).get("label", key)
            node_keys.add(key)
            node_labels[key] = label

        edge_sources = set()
        edge_targets = set()
        for e in edges:
            src = e.get("source", "")
            tgt = e.get("target", "")
            edge_sources.add(src)
            edge_targets.add(tgt)

        connected_nodes = edge_sources | edge_targets

        # CHECK 1: Orphan nodes (no connections)
        orphans = node_keys - connected_nodes
        # Security/observability nodes are allowed to be unconnected
        security_obs_keywords = [
            "monitor",
            "log",
            "trace",
            "kms",
            "secret",
            "iam",
            "armor",
            "waf",
            "shield",
            "guard",
            "cloudwatch",
            "cloudtrail",
            "key_vault",
            "azure_ad",
            "cognito",
        ]
        for orphan in orphans:
            orphan_lower = orphan.lower()
            is_security = any(kw in orphan_lower for kw in security_obs_keywords)
            if is_security:
                info.append(
                    f"Security/Ops node '{node_labels.get(orphan, orphan)}' has no connections (acceptable)"
                )
            else:
                issues.append(
                    f"Orphan node: '{node_labels.get(orphan, orphan)}' has no connections"
                )

        # CHECK 2: Dangling edges (reference non-existent nodes)
        for e in edges:
            src = e.get("source", "")
            tgt = e.get("target", "")
            if src and src not in node_keys:
                issues.append(f"Edge references non-existent source: '{src}'")
            if tgt and tgt not in node_keys:
                issues.append(f"Edge references non-existent target: '{tgt}'")

        # CHECK 3: Layer coverage
        provider_lower = (provider or "").lower()
        for (
            layer_name,
            service_keywords,
        ) in ArchitectureValidator.REQUIRED_LAYERS.items():
            layer_found = False
            for key in node_keys:
                key_lower = key.lower()
                if any(kw in key_lower for kw in service_keywords):
                    layer_found = True
                    break
            if not layer_found:
                warnings.append(
                    f"Missing {layer_name} layer: No services found for {layer_name}"
                )

        # CHECK 4: Provider consistency
        providers_seen = set()
        for n in nodes:
            p = n.get("data", {}).get("provider", "")
            if p:
                providers_seen.add(p.lower())
        if len(providers_seen) > 1 and "multi" not in provider_lower:
            info.append(f"Multi-cloud detected: {', '.join(providers_seen)}")

        # CHECK 5: Minimum node count
        if len(nodes) < 3:
            issues.append(f"Architecture too simple: only {len(nodes)} nodes")
        elif len(nodes) < 6:
            warnings.append(f"Architecture may be incomplete: only {len(nodes)} nodes")

        # CHECK 6: Connections ratio
        if len(nodes) > 0:
            ratio = len(edges) / len(nodes)
            if ratio < 0.5:
                warnings.append(
                    f"Low connectivity: {len(edges)} edges for {len(nodes)} nodes (ratio: {ratio:.1f})"
                )

        # Calculate score (0-100)
        score = 100
        score -= len(issues) * 15
        score -= len(warnings) * 5
        score = max(0, min(100, score))

        return {
            "valid": len(issues) == 0,
            "score": score,
            "issues": issues,
            "warnings": warnings,
            "info": info,
            "stats": {
                "nodes": len(nodes),
                "edges": len(edges),
                "orphan_nodes": len(orphans),
                "providers": list(providers_seen),
            },
        }


# =============================================================================
# LT2: TEMPLATE-BASED ARCHITECTURE GENERATION
# =============================================================================

ARCHITECTURE_TEMPLATES: Dict[str, Dict[str, Any]] = {
    "ecommerce_aws": {
        "name": "E-Commerce (AWS)",
        "description": "Scalable e-commerce platform with microservices on AWS",
        "provider": "aws",
        "nodes": [
            {
                "key": "cloudfront_cdn",
                "label": "CloudFront CDN",
                "provider": "aws",
                "cluster": "Edge Layer",
                "spec": "Global CDN with WAF integration",
                "message": "Content delivery and DDoS protection",
            },
            {
                "key": "route53_dns",
                "label": "Route 53",
                "provider": "aws",
                "cluster": "Edge Layer",
                "spec": "DNS with health checks",
                "message": "DNS routing and failover",
            },
            {
                "key": "waf_protection",
                "label": "AWS WAF",
                "provider": "aws",
                "cluster": "Edge Layer",
                "spec": "Web Application Firewall",
                "message": "SQL injection, XSS protection",
            },
            {
                "key": "alb_main",
                "label": "Application Load Balancer",
                "provider": "aws",
                "cluster": "Edge Layer",
                "spec": "ALB with path-based routing",
                "message": "Routes traffic to microservices",
            },
            {
                "key": "ecs_auth",
                "label": "Auth Service (ECS)",
                "provider": "aws",
                "cluster": "Compute Layer",
                "spec": "2 vCPU, 4GB RAM, Fargate",
                "message": "User authentication and authorization",
            },
            {
                "key": "ecs_catalog",
                "label": "Product Service (ECS)",
                "provider": "aws",
                "cluster": "Compute Layer",
                "spec": "2 vCPU, 4GB RAM, Fargate",
                "message": "Product catalog management",
            },
            {
                "key": "ecs_orders",
                "label": "Order Service (ECS)",
                "provider": "aws",
                "cluster": "Compute Layer",
                "spec": "4 vCPU, 8GB RAM, Fargate",
                "message": "Order processing and management",
            },
            {
                "key": "ecs_payment",
                "label": "Payment Service (ECS)",
                "provider": "aws",
                "cluster": "Compute Layer",
                "spec": "2 vCPU, 4GB RAM, Fargate, PCI DSS",
                "message": "Payment processing (PCI compliant)",
            },
            {
                "key": "ecs_notification",
                "label": "Notification Service (ECS)",
                "provider": "aws",
                "cluster": "Compute Layer",
                "spec": "1 vCPU, 2GB RAM, Fargate",
                "message": "Email/SMS/Push notifications",
            },
            {
                "key": "cognito_auth",
                "label": "Cognito",
                "provider": "aws",
                "cluster": "Security Layer",
                "spec": "User pools with MFA",
                "message": "User identity and access management",
            },
            {
                "key": "rds_orders",
                "label": "RDS PostgreSQL (Orders)",
                "provider": "aws",
                "cluster": "Data Layer",
                "spec": "db.r6g.large, Multi-AZ",
                "message": "Order data with strong consistency",
            },
            {
                "key": "dynamodb_catalog",
                "label": "DynamoDB (Catalog)",
                "provider": "aws",
                "cluster": "Data Layer",
                "spec": "On-demand capacity, DAX cache",
                "message": "Product catalog with high-speed reads",
            },
            {
                "key": "elasticache_sessions",
                "label": "ElastiCache Redis",
                "provider": "aws",
                "cluster": "Data Layer",
                "spec": "cache.r6g.large, cluster mode",
                "message": "Session cache and rate limiting",
            },
            {
                "key": "sqs_orders",
                "label": "SQS Order Queue",
                "provider": "aws",
                "cluster": "Data Layer",
                "spec": "Standard queue with DLQ",
                "message": "Async order processing",
            },
            {
                "key": "sns_notifications",
                "label": "SNS Topics",
                "provider": "aws",
                "cluster": "Data Layer",
                "spec": "Multi-protocol delivery",
                "message": "Fan-out notifications",
            },
            {
                "key": "s3_assets",
                "label": "S3 Static Assets",
                "provider": "aws",
                "cluster": "Data Layer",
                "spec": "Standard tier with lifecycle",
                "message": "Product images and static content",
            },
            {
                "key": "secrets_manager",
                "label": "Secrets Manager",
                "provider": "aws",
                "cluster": "Security Layer",
                "spec": "Automatic rotation",
                "message": "API keys and database credentials",
            },
            {
                "key": "kms_encryption",
                "label": "KMS",
                "provider": "aws",
                "cluster": "Security Layer",
                "spec": "CMK with auto-rotation",
                "message": "Encryption at rest for all data stores",
            },
            {
                "key": "cloudwatch_monitoring",
                "label": "CloudWatch",
                "provider": "aws",
                "cluster": "Observability",
                "spec": "Metrics, Logs, Alarms",
                "message": "Full-stack monitoring and alerting",
            },
        ],
        "edges": [
            {"from": "cloudfront_cdn", "to": "alb_main", "label": "HTTPS"},
            {"from": "route53_dns", "to": "cloudfront_cdn", "label": "DNS"},
            {"from": "waf_protection", "to": "cloudfront_cdn", "label": "Filter"},
            {"from": "alb_main", "to": "ecs_auth", "label": "/auth/*"},
            {"from": "alb_main", "to": "ecs_catalog", "label": "/products/*"},
            {"from": "alb_main", "to": "ecs_orders", "label": "/orders/*"},
            {"from": "alb_main", "to": "ecs_payment", "label": "/payments/*"},
            {"from": "ecs_auth", "to": "cognito_auth", "label": "Auth"},
            {"from": "ecs_auth", "to": "elasticache_sessions", "label": "Sessions"},
            {"from": "ecs_catalog", "to": "dynamodb_catalog", "label": "Read/Write"},
            {"from": "ecs_catalog", "to": "s3_assets", "label": "Images"},
            {"from": "ecs_orders", "to": "rds_orders", "label": "SQL"},
            {"from": "ecs_orders", "to": "sqs_orders", "label": "Queue"},
            {"from": "ecs_payment", "to": "rds_orders", "label": "Transactions"},
            {"from": "sqs_orders", "to": "ecs_notification", "label": "Trigger"},
            {"from": "ecs_notification", "to": "sns_notifications", "label": "Send"},
            {"from": "cloudfront_cdn", "to": "s3_assets", "label": "Origin"},
        ],
        "estimated_cost": "$4,500 - $8,000/month",
    },
    "web_app_gcp": {
        "name": "Web Application (GCP)",
        "description": "Scalable web application with serverless compute on GCP",
        "provider": "gcp",
        "nodes": [
            {
                "key": "cloud_cdn",
                "label": "Cloud CDN",
                "provider": "gcp",
                "cluster": "Edge Layer",
                "spec": "Global CDN",
                "message": "Content delivery",
            },
            {
                "key": "cloud_load_balancing",
                "label": "Cloud Load Balancing",
                "provider": "gcp",
                "cluster": "Edge Layer",
                "spec": "Global HTTP(S) LB",
                "message": "Traffic distribution",
            },
            {
                "key": "cloud_armor",
                "label": "Cloud Armor",
                "provider": "gcp",
                "cluster": "Edge Layer",
                "spec": "WAF rules",
                "message": "DDoS and WAF protection",
            },
            {
                "key": "cloud_run_api",
                "label": "Cloud Run (API)",
                "provider": "gcp",
                "cluster": "Compute Layer",
                "spec": "2 vCPU, 4GB RAM, auto-scale to 100",
                "message": "REST API backend",
            },
            {
                "key": "cloud_run_web",
                "label": "Cloud Run (Web)",
                "provider": "gcp",
                "cluster": "Compute Layer",
                "spec": "1 vCPU, 2GB RAM, auto-scale to 50",
                "message": "Web frontend serving",
            },
            {
                "key": "cloud_sql",
                "label": "Cloud SQL (PostgreSQL)",
                "provider": "gcp",
                "cluster": "Data Layer",
                "spec": "db-custom-4-16384, HA",
                "message": "Primary relational database",
            },
            {
                "key": "memorystore",
                "label": "Memorystore Redis",
                "provider": "gcp",
                "cluster": "Data Layer",
                "spec": "Standard tier, 4GB",
                "message": "Caching and sessions",
            },
            {
                "key": "cloud_storage",
                "label": "Cloud Storage",
                "provider": "gcp",
                "cluster": "Data Layer",
                "spec": "Standard, multi-region",
                "message": "Static assets and uploads",
            },
            {
                "key": "pubsub",
                "label": "Pub/Sub",
                "provider": "gcp",
                "cluster": "Data Layer",
                "spec": "Exactly-once delivery",
                "message": "Async messaging",
            },
            {
                "key": "secret_manager",
                "label": "Secret Manager",
                "provider": "gcp",
                "cluster": "Security",
                "spec": "Auto-rotation",
                "message": "Secrets management",
            },
            {
                "key": "cloud_monitoring",
                "label": "Cloud Monitoring",
                "provider": "gcp",
                "cluster": "Observability",
                "spec": "Custom dashboards, alerts",
                "message": "Monitoring and alerting",
            },
        ],
        "edges": [
            {"from": "cloud_cdn", "to": "cloud_load_balancing", "label": "HTTPS"},
            {"from": "cloud_armor", "to": "cloud_load_balancing", "label": "Filter"},
            {"from": "cloud_load_balancing", "to": "cloud_run_api", "label": "/api/*"},
            {"from": "cloud_load_balancing", "to": "cloud_run_web", "label": "/*"},
            {"from": "cloud_run_api", "to": "cloud_sql", "label": "SQL"},
            {"from": "cloud_run_api", "to": "memorystore", "label": "Cache"},
            {"from": "cloud_run_api", "to": "pubsub", "label": "Events"},
            {"from": "cloud_run_api", "to": "cloud_storage", "label": "Files"},
            {"from": "cloud_cdn", "to": "cloud_storage", "label": "Static"},
        ],
        "estimated_cost": "$2,000 - $4,000/month",
    },
    "data_pipeline_gcp": {
        "name": "Data Pipeline (GCP)",
        "description": "Real-time and batch data pipeline on GCP",
        "provider": "gcp",
        "nodes": [
            {
                "key": "pubsub_ingest",
                "label": "Pub/Sub (Ingest)",
                "provider": "gcp",
                "cluster": "Ingestion",
                "spec": "Real-time events",
                "message": "Event ingestion",
            },
            {
                "key": "dataflow_stream",
                "label": "Dataflow (Streaming)",
                "provider": "gcp",
                "cluster": "Processing",
                "spec": "4 workers, auto-scale",
                "message": "Real-time processing",
            },
            {
                "key": "dataflow_batch",
                "label": "Dataflow (Batch)",
                "provider": "gcp",
                "cluster": "Processing",
                "spec": "8 workers, scheduled",
                "message": "Batch ETL processing",
            },
            {
                "key": "cloud_storage_raw",
                "label": "Cloud Storage (Raw)",
                "provider": "gcp",
                "cluster": "Storage",
                "spec": "Standard tier",
                "message": "Raw data lake",
            },
            {
                "key": "bigquery",
                "label": "BigQuery",
                "provider": "gcp",
                "cluster": "Analytics",
                "spec": "On-demand, partitioned",
                "message": "Data warehouse",
            },
            {
                "key": "looker",
                "label": "Looker",
                "provider": "gcp",
                "cluster": "Analytics",
                "spec": "BI platform",
                "message": "Business intelligence dashboards",
            },
            {
                "key": "cloud_monitoring",
                "label": "Cloud Monitoring",
                "provider": "gcp",
                "cluster": "Observability",
                "spec": "Pipeline metrics",
                "message": "Pipeline health monitoring",
            },
        ],
        "edges": [
            {"from": "pubsub_ingest", "to": "dataflow_stream", "label": "Stream"},
            {"from": "dataflow_stream", "to": "bigquery", "label": "Load"},
            {"from": "cloud_storage_raw", "to": "dataflow_batch", "label": "Read"},
            {"from": "dataflow_batch", "to": "bigquery", "label": "Load"},
            {"from": "bigquery", "to": "looker", "label": "Query"},
        ],
        "estimated_cost": "$3,000 - $6,000/month",
    },
    "microservices_azure": {
        "name": "Microservices (Azure)",
        "description": "Container-based microservices on Azure with AKS",
        "provider": "azure",
        "nodes": [
            {
                "key": "azure_front_door",
                "label": "Azure Front Door",
                "provider": "azure",
                "cluster": "Edge Layer",
                "spec": "Global LB + CDN + WAF",
                "message": "Global traffic management",
            },
            {
                "key": "aks_cluster",
                "label": "AKS Cluster",
                "provider": "azure",
                "cluster": "Compute Layer",
                "spec": "3 node pool, D4s_v3, auto-scale",
                "message": "Kubernetes orchestration",
            },
            {
                "key": "azure_functions_events",
                "label": "Azure Functions",
                "provider": "azure",
                "cluster": "Compute Layer",
                "spec": "Consumption plan",
                "message": "Event-driven processing",
            },
            {
                "key": "azure_sql",
                "label": "Azure SQL",
                "provider": "azure",
                "cluster": "Data Layer",
                "spec": "Business Critical, geo-replicated",
                "message": "Primary relational database",
            },
            {
                "key": "cosmos_db",
                "label": "Cosmos DB",
                "provider": "azure",
                "cluster": "Data Layer",
                "spec": "Multi-region, session consistency",
                "message": "NoSQL for high-throughput reads",
            },
            {
                "key": "azure_cache",
                "label": "Azure Cache for Redis",
                "provider": "azure",
                "cluster": "Data Layer",
                "spec": "Premium P1, clustered",
                "message": "Distributed caching",
            },
            {
                "key": "azure_service_bus",
                "label": "Service Bus",
                "provider": "azure",
                "cluster": "Data Layer",
                "spec": "Premium tier, partitioned",
                "message": "Async messaging between services",
            },
            {
                "key": "azure_key_vault",
                "label": "Key Vault",
                "provider": "azure",
                "cluster": "Security",
                "spec": "Premium, HSM-backed",
                "message": "Secrets and key management",
            },
            {
                "key": "azure_monitor",
                "label": "Azure Monitor",
                "provider": "azure",
                "cluster": "Observability",
                "spec": "Log Analytics + App Insights",
                "message": "Full-stack monitoring",
            },
        ],
        "edges": [
            {"from": "azure_front_door", "to": "aks_cluster", "label": "HTTPS"},
            {"from": "aks_cluster", "to": "azure_sql", "label": "SQL"},
            {"from": "aks_cluster", "to": "cosmos_db", "label": "NoSQL"},
            {"from": "aks_cluster", "to": "azure_cache", "label": "Cache"},
            {"from": "aks_cluster", "to": "azure_service_bus", "label": "Events"},
            {
                "from": "azure_service_bus",
                "to": "azure_functions_events",
                "label": "Trigger",
            },
        ],
        "estimated_cost": "$5,000 - $9,000/month",
    },
}


def get_template(template_id: str) -> Optional[Dict]:
    """Get a specific architecture template."""
    return ARCHITECTURE_TEMPLATES.get(template_id)


def list_templates(provider: str = None) -> List[Dict]:
    """List available architecture templates, optionally filtered by provider."""
    results = []
    for tid, tmpl in ARCHITECTURE_TEMPLATES.items():
        if provider and tmpl.get("provider", "").lower() != provider.lower():
            continue
        results.append(
            {
                "id": tid,
                "name": tmpl["name"],
                "description": tmpl["description"],
                "provider": tmpl["provider"],
                "node_count": len(tmpl["nodes"]),
                "estimated_cost": tmpl.get("estimated_cost", "N/A"),
            }
        )
    return results


def generate_action_tags_from_template(
    template_id: str, customizations: Dict = None
) -> str:
    """Generate action tag string from a template for direct use by Diana."""
    tmpl = ARCHITECTURE_TEMPLATES.get(template_id)
    if not tmpl:
        return ""

    actions = []
    actions.append(
        f'<action>{{"type": "clear", "message": "Building {tmpl["name"]} architecture"}}</action>'
    )
    actions.append(
        f'<action>{{"type": "thinking", "message": "Setting up {tmpl["name"]}"}}</action>'
    )

    # Group nodes by cluster
    clusters_seen = set()
    for node in tmpl["nodes"]:
        cluster = node.get("cluster", "Default")
        if cluster not in clusters_seen:
            clusters_seen.add(cluster)
            actions.append(
                f'<action>{{"type": "cluster", "name": "{cluster}", "message": "Setting up {cluster}"}}</action>'
            )
        actions.append(
            f'<action>{{"type": "service", "key": "{node["key"]}", "label": "{node["label"]}", '
            f'"provider": "{node["provider"]}", "cluster": "{cluster}", '
            f'"spec": "{node.get("spec", "")}", "message": "{node.get("message", "")}"}}</action>'
        )

    for edge in tmpl["edges"]:
        actions.append(
            f'<action>{{"type": "connection", "from": "{edge["from"]}", "to": "{edge["to"]}", '
            f'"label": "{edge.get("label", "")}", "message": "{edge["from"]} to {edge["to"]}"}}</action>'
        )

    actions.append(
        f'<action>{{"type": "complete", "message": "{tmpl["name"]} architecture ready!"}}</action>'
    )

    return "\n".join(actions)


# =============================================================================
# LT3: MULTI-REGION SUPPORT
# =============================================================================

REGION_MAP = {
    "aws": {
        "us": "us-east-1",
        "eu": "eu-west-1",
        "asia": "ap-southeast-1",
        "us-west": "us-west-2",
        "eu-central": "eu-central-1",
    },
    "gcp": {
        "us": "us-central1",
        "eu": "europe-west1",
        "asia": "asia-southeast1",
        "us-west": "us-west1",
        "eu-central": "europe-west3",
    },
    "azure": {
        "us": "eastus",
        "eu": "westeurope",
        "asia": "southeastasia",
        "us-west": "westus2",
        "eu-central": "germanywestcentral",
    },
}


def detect_multi_region_requirement(message: str) -> Optional[List[str]]:
    """Detect if user needs multi-region architecture and which regions."""
    msg_lower = message.lower()
    regions_needed = []

    region_keywords = {
        "us": ["united states", "us ", "us-", "north america", "usa"],
        "eu": ["europe", "eu ", "eu-", "gdpr", "european"],
        "asia": ["asia", "apac", "singapore", "tokyo", "mumbai", "asia-pacific"],
    }

    if any(
        w in msg_lower
        for w in [
            "global",
            "worldwide",
            "multi-region",
            "multi region",
            "international",
        ]
    ):
        return ["us", "eu", "asia"]

    for region, keywords in region_keywords.items():
        if any(kw in msg_lower for kw in keywords):
            regions_needed.append(region)

    return regions_needed if len(regions_needed) > 1 else None


# =============================================================================
# LT4: ARCHITECTURE DIFF / VERSIONING
# =============================================================================


class ArchitectureVersioning:
    """Track architecture changes across iterations."""

    def __init__(self, storage_dir: str = None):
        self.storage_dir = storage_dir or os.path.join(
            os.path.dirname(__file__), "architecture_versions"
        )
        os.makedirs(self.storage_dir, exist_ok=True)

    def _get_version_path(self, session_id: str) -> str:
        safe_id = re.sub(r"[^a-zA-Z0-9._-]", "_", session_id)
        return os.path.join(self.storage_dir, f"{safe_id}_versions.json")

    def save_version(
        self,
        session_id: str,
        nodes: List[Dict],
        edges: List[Dict],
        description: str = "",
        trigger: str = "user",
    ) -> Dict:
        """Save a new version of the architecture."""
        path = self._get_version_path(session_id)

        versions = []
        if os.path.exists(path):
            try:
                with open(path, "r") as f:
                    versions = json.load(f)
            except Exception:
                versions = []

        version_number = len(versions) + 1
        version = {
            "version": version_number,
            "timestamp": datetime.now().isoformat(),
            "trigger": trigger,
            "description": description,
            "nodes": nodes,
            "edges": edges,
            "node_count": len(nodes),
            "edge_count": len(edges),
            "checksum": hashlib.md5(
                json.dumps({"nodes": nodes, "edges": edges}, sort_keys=True).encode()
            ).hexdigest()[:12],
        }

        versions.append(version)
        # Keep last 50 versions
        versions = versions[-50:]

        with open(path, "w") as f:
            json.dump(versions, f, indent=2)

        return version

    def get_versions(self, session_id: str) -> List[Dict]:
        """Get all versions for a session."""
        path = self._get_version_path(session_id)
        if not os.path.exists(path):
            return []
        try:
            with open(path, "r") as f:
                return json.load(f)
        except Exception:
            return []

    def get_version(self, session_id: str, version_number: int) -> Optional[Dict]:
        """Get a specific version."""
        versions = self.get_versions(session_id)
        for v in versions:
            if v.get("version") == version_number:
                return v
        return None

    def diff(self, session_id: str, v1: int, v2: int) -> Dict:
        """Compute diff between two versions."""
        ver1 = self.get_version(session_id, v1)
        ver2 = self.get_version(session_id, v2)

        if not ver1 or not ver2:
            return {"error": f"Version {v1 if not ver1 else v2} not found"}

        nodes1 = {
            n.get("id", n.get("data", {}).get("key", "")): n
            for n in ver1.get("nodes", [])
        }
        nodes2 = {
            n.get("id", n.get("data", {}).get("key", "")): n
            for n in ver2.get("nodes", [])
        }

        edges1 = {
            f"{e.get('source', '')}→{e.get('target', '')}": e
            for e in ver1.get("edges", [])
        }
        edges2 = {
            f"{e.get('source', '')}→{e.get('target', '')}": e
            for e in ver2.get("edges", [])
        }

        added_nodes = [nodes2[k] for k in set(nodes2) - set(nodes1)]
        removed_nodes = [nodes1[k] for k in set(nodes1) - set(nodes2)]
        added_edges = [edges2[k] for k in set(edges2) - set(edges1)]
        removed_edges = [edges1[k] for k in set(edges1) - set(edges2)]

        return {
            "from_version": v1,
            "to_version": v2,
            "added_nodes": added_nodes,
            "removed_nodes": removed_nodes,
            "added_edges": added_edges,
            "removed_edges": removed_edges,
            "summary": (
                f"v{v1} → v{v2}: "
                f"+{len(added_nodes)} nodes, -{len(removed_nodes)} nodes, "
                f"+{len(added_edges)} edges, -{len(removed_edges)} edges"
            ),
        }


# =============================================================================
# LT5: EXPORT CAPABILITIES (TERRAFORM / CLOUDFORMATION)
# =============================================================================


class ArchitectureExporter:
    """Export architectures to Infrastructure as Code formats."""

    # Service to Terraform resource mapping
    TERRAFORM_RESOURCE_MAP = {
        # AWS
        "ec2": "aws_instance",
        "ecs": "aws_ecs_service",
        "fargate": "aws_ecs_service",
        "eks": "aws_eks_cluster",
        "lambda": "aws_lambda_function",
        "rds": "aws_db_instance",
        "aurora": "aws_rds_cluster",
        "dynamodb": "aws_dynamodb_table",
        "s3": "aws_s3_bucket",
        "elasticache": "aws_elasticache_cluster",
        "redis": "aws_elasticache_replication_group",
        "sqs": "aws_sqs_queue",
        "sns": "aws_sns_topic",
        "cloudfront": "aws_cloudfront_distribution",
        "alb": "aws_lb",
        "nlb": "aws_lb",
        "elb": "aws_lb",
        "api_gateway": "aws_apigatewayv2_api",
        "cognito": "aws_cognito_user_pool",
        "waf": "aws_wafv2_web_acl",
        "kms": "aws_kms_key",
        "secrets_manager": "aws_secretsmanager_secret",
        "cloudwatch": "aws_cloudwatch_dashboard",
        "route53": "aws_route53_zone",
        "app_runner": "aws_apprunner_service",
        "step_functions": "aws_sfn_state_machine",
        "eventbridge": "aws_cloudwatch_event_bus",
        "kinesis": "aws_kinesis_stream",
        # GCP
        "cloud_run": "google_cloud_run_v2_service",
        "compute_engine": "google_compute_instance",
        "gke": "google_container_cluster",
        "cloud_sql": "google_sql_database_instance",
        "cloud_storage": "google_storage_bucket",
        "bigquery": "google_bigquery_dataset",
        "pubsub": "google_pubsub_topic",
        "cloud_functions": "google_cloudfunctions2_function",
        "memorystore": "google_redis_instance",
        "cloud_cdn": "google_compute_backend_service",
        "cloud_load_balancing": "google_compute_url_map",
        "cloud_armor": "google_compute_security_policy",
        "firestore": "google_firestore_database",
        "secret_manager": "google_secret_manager_secret",
        "cloud_monitoring": "google_monitoring_dashboard",
        # Azure
        "azure_vm": "azurerm_linux_virtual_machine",
        "azure_app_service": "azurerm_linux_web_app",
        "azure_functions": "azurerm_linux_function_app",
        "aks": "azurerm_kubernetes_cluster",
        "azure_sql": "azurerm_mssql_database",
        "cosmos_db": "azurerm_cosmosdb_account",
        "blob_storage": "azurerm_storage_account",
        "azure_cache": "azurerm_redis_cache",
        "azure_service_bus": "azurerm_servicebus_namespace",
        "azure_front_door": "azurerm_cdn_frontdoor_profile",
        "azure_key_vault": "azurerm_key_vault",
        "azure_monitor": "azurerm_log_analytics_workspace",
    }

    # CloudFormation resource mapping
    CFN_RESOURCE_MAP = {
        "ec2": "AWS::EC2::Instance",
        "ecs": "AWS::ECS::Service",
        "fargate": "AWS::ECS::Service",
        "eks": "AWS::EKS::Cluster",
        "lambda": "AWS::Lambda::Function",
        "rds": "AWS::RDS::DBInstance",
        "aurora": "AWS::RDS::DBCluster",
        "dynamodb": "AWS::DynamoDB::Table",
        "s3": "AWS::S3::Bucket",
        "elasticache": "AWS::ElastiCache::CacheCluster",
        "sqs": "AWS::SQS::Queue",
        "sns": "AWS::SNS::Topic",
        "cloudfront": "AWS::CloudFront::Distribution",
        "alb": "AWS::ElasticLoadBalancingV2::LoadBalancer",
        "api_gateway": "AWS::ApiGatewayV2::Api",
        "cognito": "AWS::Cognito::UserPool",
        "waf": "AWS::WAFv2::WebACL",
        "kms": "AWS::KMS::Key",
        "secrets_manager": "AWS::SecretsManager::Secret",
        "cloudwatch": "AWS::CloudWatch::Dashboard",
        "route53": "AWS::Route53::HostedZone",
    }

    @staticmethod
    def _extract_base_service(key: str) -> str:
        """Extract the base service name from a suffixed key (e.g., 'ec2_web' -> 'ec2')."""
        known = sorted(
            ArchitectureExporter.TERRAFORM_RESOURCE_MAP.keys(), key=len, reverse=True
        )
        key_lower = key.lower()
        for base in known:
            if key_lower == base or key_lower.startswith(f"{base}_"):
                return base
        return key_lower

    @staticmethod
    def to_terraform(
        nodes: List[Dict], edges: List[Dict], provider: str = "aws"
    ) -> str:
        """Generate Terraform HCL scaffold from architecture nodes and edges."""
        lines = []
        lines.append("# ============================================")
        lines.append("# Terraform Configuration - Generated by Diana AI")
        lines.append(f"# Provider: {provider.upper()}")
        lines.append(f"# Generated: {datetime.now().isoformat()}")
        lines.append("# ============================================")
        lines.append("# NOTE: This is a scaffold. Review and customize")
        lines.append("# resource configurations before applying.")
        lines.append("# ============================================\n")

        # Provider block
        provider_lower = provider.lower()
        if provider_lower == "aws":
            lines.append(
                'terraform {\n  required_providers {\n    aws = {\n      source  = "hashicorp/aws"\n      version = "~> 5.0"\n    }\n  }\n}\n'
            )
            lines.append(
                'provider "aws" {\n  region = "us-east-1"  # TODO: Update region\n}\n'
            )
        elif provider_lower == "gcp":
            lines.append(
                'terraform {\n  required_providers {\n    google = {\n      source  = "hashicorp/google"\n      version = "~> 5.0"\n    }\n  }\n}\n'
            )
            lines.append(
                'provider "google" {\n  project = "YOUR_PROJECT_ID"  # TODO: Update\n  region  = "us-central1"\n}\n'
            )
        elif provider_lower == "azure":
            lines.append(
                'terraform {\n  required_providers {\n    azurerm = {\n      source  = "hashicorp/azurerm"\n      version = "~> 3.0"\n    }\n  }\n}\n'
            )
            lines.append('provider "azurerm" {\n  features {}\n}\n')

        # Resource blocks
        for node in nodes:
            key = node.get("id") or node.get("data", {}).get("key", "unknown")
            label = node.get("data", {}).get("label", key)
            spec = node.get("data", {}).get("spec", "")
            message = node.get("data", {}).get("message", "")
            cluster = node.get("data", {}).get("cluster", "")

            base_service = ArchitectureExporter._extract_base_service(key)
            tf_resource = ArchitectureExporter.TERRAFORM_RESOURCE_MAP.get(base_service)

            if not tf_resource:
                lines.append(f"# TODO: No Terraform mapping for '{key}' ({label})")
                lines.append(f"# Cluster: {cluster}, Spec: {spec}\n")
                continue

            safe_name = re.sub(r"[^a-zA-Z0-9_]", "_", key)
            lines.append(f"# {label} - {cluster}")
            if message:
                lines.append(f"# {message}")
            if spec:
                lines.append(f"# Spec: {spec}")
            lines.append(f'resource "{tf_resource}" "{safe_name}" {{')
            lines.append(f"  # TODO: Configure {label}")
            lines.append("  tags = {")
            lines.append(f'    Name        = "{label}"')
            lines.append('    Environment = "production"')
            lines.append('    ManagedBy   = "terraform"')
            lines.append(f'    Cluster     = "{cluster}"')
            lines.append("  }")
            lines.append("}\n")

        # Output block
        lines.append("# ============================================")
        lines.append("# Outputs")
        lines.append("# ============================================\n")
        for node in nodes[:5]:
            key = node.get("id") or node.get("data", {}).get("key", "unknown")
            safe_name = re.sub(r"[^a-zA-Z0-9_]", "_", key)
            base_service = ArchitectureExporter._extract_base_service(key)
            tf_resource = ArchitectureExporter.TERRAFORM_RESOURCE_MAP.get(base_service)
            if tf_resource:
                lines.append(f'output "{safe_name}_id" {{')
                lines.append(f"  value = {tf_resource}.{safe_name}.id")
                lines.append("}\n")

        return "\n".join(lines)

    @staticmethod
    def to_cloudformation(nodes: List[Dict], edges: List[Dict]) -> str:
        """Generate CloudFormation YAML scaffold from architecture nodes and edges."""
        lines = []
        lines.append("AWSTemplateFormatVersion: '2010-09-09'")
        lines.append(
            f"Description: Architecture generated by Diana AI - {datetime.now().strftime('%Y-%m-%d')}"
        )
        lines.append("")
        lines.append("# NOTE: This is a scaffold. Review and customize")
        lines.append("# resource configurations before deploying.")
        lines.append("")
        lines.append("Parameters:")
        lines.append("  Environment:")
        lines.append("    Type: String")
        lines.append("    Default: production")
        lines.append("    AllowedValues: [production, staging, development]")
        lines.append("")
        lines.append("Resources:")

        for node in nodes:
            key = node.get("id") or node.get("data", {}).get("key", "unknown")
            label = node.get("data", {}).get("label", key)
            spec = node.get("data", {}).get("spec", "")
            cluster = node.get("data", {}).get("cluster", "")

            base_service = ArchitectureExporter._extract_base_service(key)
            cfn_type = ArchitectureExporter.CFN_RESOURCE_MAP.get(base_service)

            logical_id = re.sub(r"[^a-zA-Z0-9]", "", key.title().replace("_", ""))

            if not cfn_type:
                lines.append(
                    f"  # TODO: No CloudFormation mapping for '{key}' ({label})"
                )
                continue

            lines.append("")
            lines.append(f"  # {label} - {cluster}")
            lines.append(f"  {logical_id}:")
            lines.append(f"    Type: {cfn_type}")
            lines.append("    Properties:")
            lines.append(f"      # TODO: Configure {label}")
            lines.append(f"      # Spec: {spec}")
            lines.append("      Tags:")
            lines.append("        - Key: Name")
            lines.append(f"          Value: {label}")
            lines.append("        - Key: Environment")
            lines.append("          Value: !Ref Environment")
            lines.append("        - Key: Cluster")
            lines.append(f"          Value: {cluster}")

        lines.append("")
        lines.append("Outputs:")
        for node in nodes[:5]:
            key = node.get("id") or node.get("data", {}).get("key", "unknown")
            logical_id = re.sub(r"[^a-zA-Z0-9]", "", key.title().replace("_", ""))
            base_service = ArchitectureExporter._extract_base_service(key)
            cfn_type = ArchitectureExporter.CFN_RESOURCE_MAP.get(base_service)
            if cfn_type:
                lines.append(f"  {logical_id}Id:")
                lines.append(f"    Value: !Ref {logical_id}")
                lines.append("    Export:")
                lines.append(f"      Name: !Sub ${{AWS::StackName}}-{logical_id}")

        return "\n".join(lines)
