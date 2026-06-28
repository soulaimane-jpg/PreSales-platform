"""World Model → Terraform HCL generation (Epic G1).

Render the designed architecture (the architecture-state ``services`` /
``connections`` — the same World Model that D1 reads and E3 populates from
discovery) into a coherent ``.tf`` set: ``providers.tf``, ``variables.tf``,
``main.tf`` (one resource per service) and ``outputs.tf``.

Design goals:

* **Always syntactically valid HCL** — known service keys get realistic
  per-type bodies; everything else falls back to a valid resource block with a
  TODO, so the output always parses (semantic completeness is the agent's
  validate→correct loop, G2).
* **Pure + deterministic** — no I/O, no provider calls; trivially testable and
  shared by the REST/agent tool.
"""

from __future__ import annotations

import difflib
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

# serviceKey → Terraform resource type. GCP-first (discovery/design target),
# with AWS/Azure for completeness. Mirrors architecture_enhancements.py.
TERRAFORM_RESOURCE_MAP: Dict[str, str] = {
    # --- GCP ---
    "compute_engine": "google_compute_instance",
    "cloud_run": "google_cloud_run_v2_service",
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
    "cloud_dns": "google_dns_managed_zone",
    "cloud_spanner": "google_spanner_instance",
    "cloud_bigtable": "google_bigtable_instance",
    "cloud_composer": "google_composer_environment",
    "dataproc": "google_dataproc_cluster",
    "dataflow": "google_dataflow_job",
    "app_engine": "google_app_engine_application",
    "cloud_run_jobs": "google_cloud_run_v2_job",
    "alloydb": "google_alloydb_cluster",
    "cloud_tasks": "google_cloud_tasks_queue",
    "cloud_scheduler": "google_cloud_scheduler_job",
    "filestore": "google_filestore_instance",
    "persistent_disk": "google_compute_disk",
    "artifact_registry": "google_artifact_registry_repository",
    "cloud_build": "google_cloudbuild_trigger",
    "cloud_kms": "google_kms_key_ring",
    "cloud_logging": "google_logging_project_sink",
    "cloud_nat": "google_compute_router_nat",
    "cloud_vpn": "google_compute_vpn_gateway",
    "cloud_interconnect": "google_compute_interconnect",
    "apigee": "google_apigee_organization",
    "eventarc": "google_eventarc_trigger",
    "workflows": "google_workflows_workflow",
    "cloud_deploy": "google_clouddeploy_delivery_pipeline",
    "vertex_ai": "google_vertex_ai_endpoint",
    "pubsub_lite": "google_pubsub_lite_topic",
    "certificate_manager": "google_certificate_manager_certificate",
    # --- AWS ---
    "ec2": "aws_instance",
    "lambda": "aws_lambda_function",
    "ecs": "aws_ecs_service",
    "eks": "aws_eks_cluster",
    "rds": "aws_db_instance",
    "aurora": "aws_rds_cluster",
    "dynamodb": "aws_dynamodb_table",
    "s3": "aws_s3_bucket",
    "elasticache": "aws_elasticache_cluster",
    "sqs": "aws_sqs_queue",
    "sns": "aws_sns_topic",
    "cloudfront": "aws_cloudfront_distribution",
    "elb": "aws_lb",
    "fargate": "aws_ecs_service",
    "ecr": "aws_ecr_repository",
    "app_runner": "aws_apprunner_service",
    "step_functions": "aws_sfn_state_machine",
    "documentdb": "aws_docdb_cluster",
    "neptune": "aws_neptune_cluster",
    "redshift": "aws_redshift_cluster",
    "athena": "aws_athena_workgroup",
    "glue": "aws_glue_job",
    "emr": "aws_emr_cluster",
    "kinesis": "aws_kinesis_stream",
    "msk": "aws_msk_cluster",
    "eventbridge": "aws_cloudwatch_event_rule",
    "efs": "aws_efs_file_system",
    "ebs": "aws_ebs_volume",
    "fsx": "aws_fsx_lustre_file_system",
    "route53": "aws_route53_zone",
    "waf": "aws_wafv2_web_acl",
    "shield": "aws_shield_protection",
    "cognito": "aws_cognito_user_pool",
    "secrets_manager": "aws_secretsmanager_secret",
    "kms": "aws_kms_key",
    "sagemaker": "aws_sagemaker_endpoint",
    "cloudwatch": "aws_cloudwatch_metric_alarm",
    "cloudtrail": "aws_cloudtrail",
    "memorydb": "aws_memorydb_cluster",
    "transit_gateway": "aws_ec2_transit_gateway",
    "global_accelerator": "aws_globalaccelerator_accelerator",
    # --- Azure ---
    "azure_vm": "azurerm_linux_virtual_machine",
    "azure_functions": "azurerm_linux_function_app",
    "aks": "azurerm_kubernetes_cluster",
    "azure_sql": "azurerm_mssql_database",
    "cosmos_db": "azurerm_cosmosdb_account",
    "blob_storage": "azurerm_storage_account",
    "azure_cache": "azurerm_redis_cache",
    "azure_vmss": "azurerm_linux_virtual_machine_scale_set",
    "azure_container_apps": "azurerm_container_app",
    "azure_container_instances": "azurerm_container_group",
    "azure_app_service": "azurerm_linux_web_app",
    "azure_postgresql": "azurerm_postgresql_flexible_server",
    "azure_mysql": "azurerm_mysql_flexible_server",
    "azure_sql_managed_instance": "azurerm_mssql_managed_instance",
    "synapse": "azurerm_synapse_workspace",
    "azure_databricks": "azurerm_databricks_workspace",
    "azure_data_factory": "azurerm_data_factory",
    "event_hub": "azurerm_eventhub",
    "service_bus": "azurerm_servicebus_namespace",
    "azure_event_grid": "azurerm_eventgrid_topic",
    "azure_cdn": "azurerm_cdn_profile",
    "azure_front_door": "azurerm_cdn_frontdoor_profile",
    "azure_application_gateway": "azurerm_application_gateway",
    "azure_lb": "azurerm_lb",
    "azure_dns": "azurerm_dns_zone",
    "azure_api_management": "azurerm_api_management",
    "azure_virtual_network": "azurerm_virtual_network",
    "azure_firewall": "azurerm_firewall",
    "azure_waf": "azurerm_web_application_firewall_policy",
    "azure_key_vault": "azurerm_key_vault",
    "azure_files": "azurerm_storage_share",
    "azure_ml": "azurerm_machine_learning_workspace",
    "azure_openai": "azurerm_cognitive_account",
    "azure_monitor": "azurerm_monitor_action_group",
    "azure_log_analytics": "azurerm_log_analytics_workspace",
    "azure_container_registry": "azurerm_container_registry",
}

# Keys that exist across multiple clouds resolve to a provider-specific type,
# checked before the flat map so e.g. ``api_gateway``/``vpc`` don't wrongly map
# to one provider regardless of context.
_PROVIDER_OVERRIDES: Dict[str, Dict[str, str]] = {
    "gcp": {
        "api_gateway": "google_api_gateway_api",
        "vpc": "google_compute_network",
        "batch": "google_batch_job",
        "backup": "google_backup_dr_backup_plan",
        "iam": "google_project_iam_member",
        "load_balancer": "google_compute_url_map",
        "dns": "google_dns_managed_zone",
        "cdn": "google_compute_backend_service",
    },
    "aws": {
        "api_gateway": "aws_apigatewayv2_api",
        "vpc": "aws_vpc",
        "batch": "aws_batch_job_definition",
        "backup": "aws_backup_vault",
        "iam": "aws_iam_role",
        "load_balancer": "aws_lb",
        "dns": "aws_route53_zone",
        "cdn": "aws_cloudfront_distribution",
    },
    "azure": {
        "api_gateway": "azurerm_api_management",
        "vpc": "azurerm_virtual_network",
        "batch": "azurerm_batch_account",
        "backup": "azurerm_backup_policy_vm",
        "iam": "azurerm_role_assignment",
        "load_balancer": "azurerm_lb",
        "dns": "azurerm_dns_zone",
        "cdn": "azurerm_cdn_profile",
    },
}

_PROVIDER_OF_PREFIX = {"google_": "gcp", "aws_": "aws", "azurerm_": "azure"}


def _slug_dash(value: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", str(value or "").lower()).strip("-")
    return s or "resource"


def _tf_name(value: str) -> str:
    """A valid HCL local name: [a-z0-9_], must not start with a digit."""
    s = re.sub(r"[^a-z0-9_]+", "_", str(value or "").lower()).strip("_")
    if not s:
        s = "resource"
    if s[0].isdigit():
        s = f"r_{s}"
    return s


def _resolve_resource_type(service_key: str, provider: str) -> Tuple[str, bool]:
    """Map a service key to a Terraform resource type.

    Resolution order: a provider-specific override (for keys that exist across
    clouds, e.g. ``api_gateway``/``vpc``), then the flat map, then the same two
    with trailing ``_<suffix>`` segments stripped (so the discovery convention
    ``compute_engine_web_01`` resolves to ``compute_engine``). Anything still
    unresolved returns the honest ``terraform_data`` built-in placeholder
    (``resolved=False``), so the agent's validate→correct loop (G2) substitutes
    the real type instead of a misleading compute instance.
    """
    key = str(service_key or "").lower()
    overrides = _PROVIDER_OVERRIDES.get(provider, {})

    def _lookup(candidate: str) -> Optional[str]:
        return overrides.get(candidate) or TERRAFORM_RESOURCE_MAP.get(candidate)

    hit = _lookup(key)
    if hit:
        return hit, True
    parts = key.split("_")
    while len(parts) > 1:
        parts = parts[:-1]
        hit = _lookup("_".join(parts))
        if hit:
            return hit, True
    # Honest, provider-agnostic placeholder (a built-in needing no provider) for
    # an uncatalogued service — never a misleading compute instance.
    return "terraform_data", False


def _gcp_body(rtype: str, name: str, dash: str, cluster: str) -> Optional[str]:
    label = f'\n\n  labels = {{\n    cluster = "{_slug_dash(cluster) or "default"}"\n  }}' if cluster else ""
    if rtype == "google_compute_instance":
        return (
            f'  name         = "{dash}"\n'
            f"  machine_type = var.machine_type\n"
            f"  zone         = var.zone\n\n"
            f"  boot_disk {{\n    initialize_params {{\n      image = \"debian-cloud/debian-12\"\n    }}\n  }}\n\n"
            f'  network_interface {{\n    network = "default"\n    access_config {{}}\n  }}{label}'
        )
    if rtype == "google_cloud_run_v2_service":
        return (
            f'  name     = "{dash}"\n  location = var.region\n\n'
            f'  template {{\n    containers {{\n      image = "us-docker.pkg.dev/cloudrun/container/hello"\n    }}\n  }}'
        )
    if rtype == "google_sql_database_instance":
        return (
            f'  name             = "{dash}"\n'
            f'  database_version = "POSTGRES_15"\n'
            f"  region           = var.region\n\n"
            f'  settings {{\n    tier = "db-f1-micro"\n  }}\n\n'
            f"  deletion_protection = true"
        )
    if rtype == "google_storage_bucket":
        return f'  name     = "{dash}-${{var.project_id}}"\n  location = var.region'
    if rtype == "google_container_cluster":
        return f'  name               = "{dash}"\n  location           = var.region\n  initial_node_count = 1'
    if rtype == "google_redis_instance":
        return f'  name           = "{dash}"\n  memory_size_gb = 1\n  region         = var.region'
    if rtype == "google_pubsub_topic":
        return f'  name = "{dash}"'
    if rtype == "google_bigquery_dataset":
        return f'  dataset_id = "{_tf_name(name)}"\n  location   = var.region'
    if rtype == "google_secret_manager_secret":
        return f'  secret_id = "{dash}"\n\n  replication {{\n    auto {{}}\n  }}'
    return None


def _resource_body(rtype: str, name: str, service: Dict[str, Any], provider: str) -> str:
    dash = _slug_dash(name)
    cluster = str(service.get("cluster") or "")
    if rtype == "terraform_data":
        svc_key = str(service.get("serviceKey") or service.get("key") or name)
        spec = str(service.get("spec") or "").strip()
        spec_line = f"\n  # Spec: {spec}" if spec else ""
        return (
            f'  # Unmapped service "{svc_key}" — no built-in {provider} Terraform\n'
            f"  # resource type is known for this key; the agent's generate→validate→\n"
            f"  # correct loop (G2) should substitute the real resource.{spec_line}\n"
            f'  input = "{svc_key}"'
        )
    if provider == "gcp":
        body = _gcp_body(rtype, name, dash, cluster)
        if body is not None:
            return body
    label = str(service.get("label") or service.get("key") or name)
    spec = str(service.get("spec") or "").strip()
    spec_line = f"\n  # Spec: {spec}" if spec else ""
    return (
        f"  # World Model service \"{service.get('key', name)}\" "
        f'(label: "{label}", cluster: "{cluster or "n/a"}").{spec_line}\n'
        f"  # TODO: complete required arguments for {rtype}."
    )


def _provider_block(provider: str) -> str:
    if provider == "aws":
        return (
            "terraform {\n  required_version = \">= 1.5\"\n  required_providers {\n"
            "    aws = {\n      source  = \"hashicorp/aws\"\n      version = \"~> 5.0\"\n    }\n  }\n}\n\n"
            'provider "aws" {\n  region = var.region\n}\n'
        )
    if provider == "azure":
        return (
            "terraform {\n  required_version = \">= 1.5\"\n  required_providers {\n"
            "    azurerm = {\n      source  = \"hashicorp/azurerm\"\n      version = \"~> 3.0\"\n    }\n  }\n}\n\n"
            'provider "azurerm" {\n  features {}\n}\n'
        )
    return (
        "terraform {\n  required_version = \">= 1.5\"\n  required_providers {\n"
        "    google = {\n      source  = \"hashicorp/google\"\n      version = \"~> 5.0\"\n    }\n  }\n}\n\n"
        'provider "google" {\n  project = var.project_id\n  region  = var.region\n}\n'
    )


def _variables_block(provider: str) -> str:
    if provider == "aws":
        return (
            'variable "region" {\n  type    = string\n  default = "us-east-1"\n}\n\n'
            'variable "instance_type" {\n  type    = string\n  default = "t3.micro"\n}\n'
        )
    if provider == "azure":
        return (
            'variable "location" {\n  type    = string\n  default = "eastus"\n}\n\n'
            'variable "resource_group_name" {\n  type        = string\n  description = "Existing resource group."\n}\n'
        )
    return (
        'variable "project_id" {\n  type        = string\n  description = "GCP project ID."\n}\n\n'
        'variable "region" {\n  type    = string\n  default = "us-central1"\n}\n\n'
        'variable "zone" {\n  type    = string\n  default = "us-central1-a"\n}\n\n'
        'variable "machine_type" {\n  type    = string\n  default = "e2-standard-2"\n}\n'
    )


def generate_terraform(
    services: Optional[Sequence[Dict[str, Any]]] = None,
    connections: Optional[Sequence[Dict[str, Any]]] = None,
    *,
    provider: str = "gcp",
) -> Dict[str, Any]:
    """Render World Model ``services``/``connections`` into a ``.tf`` set.

    Returns ``{files, resources, summary, unresolved}`` where ``files`` maps a
    filename → HCL string and ``resources`` lists ``{address, type, name,
    service_key, label, resolved}``.
    """
    services = list(services or [])
    connections = list(connections or [])
    provider = (provider or "gcp").lower()
    if provider not in {"gcp", "aws", "azure"}:
        provider = "gcp"

    resources: List[Dict[str, Any]] = []
    blocks: List[str] = []
    outputs: List[str] = []
    unresolved: List[str] = []
    used_names: set = set()

    for svc in services:
        if not isinstance(svc, dict):
            continue
        key = str(svc.get("key") or svc.get("serviceKey") or svc.get("id") or "")
        if not key:
            continue
        service_key = str(svc.get("serviceKey") or key)
        rtype, resolved = _resolve_resource_type(service_key, provider)

        name = _tf_name(key)
        suffix = 2
        while name in used_names:
            name = f"{_tf_name(key)}_{suffix}"
            suffix += 1
        used_names.add(name)

        if not resolved:
            unresolved.append(key)

        body = _resource_body(rtype, name, svc, provider)
        blocks.append(f'resource "{rtype}" "{name}" {{\n{body}\n}}')
        address = f"{rtype}.{name}"
        resources.append(
            {
                "address": address,
                "type": rtype,
                "name": name,
                "service_key": service_key,
                "label": str(svc.get("label") or key),
                "resolved": resolved,
            }
        )
        outputs.append(f'output "{name}_id" {{\n  value = {address}.id\n}}')

    # Connections are documented as a dependency comment block (provider-specific
    # wiring is left to the agent's validate→refine loop).
    conn_lines = []
    for conn in connections:
        if isinstance(conn, dict) and conn.get("from") and conn.get("to"):
            lbl = f"  # {conn['from']} -> {conn['to']}"
            if conn.get("label"):
                lbl += f" ({conn['label']})"
            conn_lines.append(lbl)
    conn_comment = (
        "# Dependencies (from the World Model):\n" + "\n".join(conn_lines) + "\n\n"
        if conn_lines
        else ""
    )

    main_tf = conn_comment + ("\n\n".join(blocks) + "\n" if blocks else "# No services in the World Model.\n")

    files = {
        "providers.tf": _provider_block(provider),
        "variables.tf": _variables_block(provider),
        "main.tf": main_tf,
        "outputs.tf": ("\n\n".join(outputs) + "\n") if outputs else "# No outputs.\n",
    }

    return {
        "files": files,
        "resources": resources,
        "unresolved": unresolved,
        "summary": {
            "provider": provider,
            "resource_count": len(resources),
            "connection_count": len(conn_lines),
            "unresolved_count": len(unresolved),
        },
    }


def combined_hcl(files: Dict[str, str]) -> str:
    """Concatenate a ``.tf`` file map into one document (stable order)."""
    order = ["providers.tf", "variables.tf", "main.tf", "outputs.tf"]
    keys = order + [k for k in files if k not in order]
    parts = [f"# === {k} ===\n{files[k].rstrip()}" for k in keys if k in files]
    return "\n\n".join(parts) + "\n"


def diff_text(old: str, new: str, *, fromfile: str = "current", tofile: str = "proposed") -> str:
    """Unified plain-text diff between two HCL documents."""
    old_lines = (old or "").splitlines(keepends=True)
    new_lines = (new or "").splitlines(keepends=True)
    return "".join(
        difflib.unified_diff(old_lines, new_lines, fromfile=fromfile, tofile=tofile)
    )
