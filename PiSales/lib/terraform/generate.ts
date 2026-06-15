// Architecture -> Terraform (GCP) orchestrator.
//
// The architecture canvas is the single source of truth. This module turns the
// live nodes/edges into a best-practice, multi-file Terraform module:
//   versions.tf providers.tf locals.tf variables.tf <category>.tf outputs.tf
//   terraform.tfvars.example README.md
//
// Conventions baked in: name_prefix + environment naming, common labels on
// every resource, private networking, CMEK-ready, prod deletion protection,
// remote GCS state (when a bucket is provided), and least-privilege IAM.

import { comment, tfIdent } from './hcl';
import { TEMPLATE_BY_KEY, normalizeServiceKey } from './gcp-services';
import type {
  GenerateOptions,
  GenerateResult,
  RequiredGenerateOptions,
  ResolvedService,
  ServiceTemplateContext,
  SharedRefs,
  TerraformFile,
  TfArchEdge,
  TfArchNode,
  TfCategory,
} from './types';

const CATEGORY_ORDER: TfCategory[] = [
  'network',
  'security',
  'identity',
  'dns',
  'compute',
  'data',
  'analytics',
  'messaging',
  'integration',
  'monitoring',
  'other',
];

const CATEGORY_TITLES: Record<TfCategory, string> = {
  network: 'Networking (VPC, subnets, NAT, firewall)',
  security: 'Security (KMS, Secret Manager, IAM)',
  identity: 'Identity (Managed Microsoft AD)',
  dns: 'DNS',
  compute: 'Compute',
  data: 'Databases & storage',
  analytics: 'Analytics & ML',
  messaging: 'Messaging',
  integration: 'Integration & edge',
  monitoring: 'Observability',
  other: 'External / unmanaged',
};

function withDefaults(opts?: GenerateOptions): RequiredGenerateOptions {
  return {
    projectId: opts?.projectId || '',
    region: opts?.region || 'us-central1',
    zone: opts?.zone || 'us-central1-a',
    environment: opts?.environment || 'dev',
    namePrefix: (opts?.namePrefix || 'app').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '') || 'app',
    domain: opts?.domain || '',
    stateBucket: opts?.stateBucket || '',
  };
}

/** Resolve raw nodes into unique, categorized, template-aware services. */
function resolveServices(nodes: TfArchNode[]): { services: ResolvedService[]; unmapped: string[] } {
  const used = new Set<string>();
  const services: ResolvedService[] = [];
  const unmapped: string[] = [];

  for (const node of nodes) {
    const raw = node?.data?.serviceKey || node?.id || '';
    const key = normalizeServiceKey(raw);
    const template = TEMPLATE_BY_KEY[key];

    // Unique, terraform-safe local name from the design-unique node id.
    let tfName = tfIdent(node.id || key);
    let n = 2;
    while (used.has(tfName)) tfName = `${tfIdent(node.id || key)}_${n++}`;
    used.add(tfName);

    const label = node?.data?.label || raw || key;
    if (!template) unmapped.push(`${label} (${raw})`);

    services.push({
      node,
      key,
      tfName,
      category: template?.category || 'other',
      label,
    });
  }
  return { services, unmapped };
}

function computeRefs(services: ResolvedService[]): SharedRefs {
  const byKey = (k: string) => services.find((s) => s.key === k);
  const vpc = byKey('vpc');
  const kms = byKey('cloud_kms');
  const iam = byKey('iam');
  return {
    network: vpc ? `google_compute_network.${vpc.tfName}.id` : 'var.network',
    subnetwork: vpc ? `google_compute_subnetwork.${vpc.tfName}_subnet.id` : 'var.subnetwork',
    kmsKey: kms ? `google_kms_crypto_key.${kms.tfName}.id` : '',
    serviceAccount: iam ? `google_service_account.${iam.tfName}.email` : '',
  };
}

function buildAdjacency(services: ResolvedService[], edges: TfArchEdge[]) {
  const byNodeId = new Map<string, ResolvedService>();
  services.forEach((s) => byNodeId.set(s.node.id, s));
  const upstream = new Map<string, ResolvedService[]>();
  const downstream = new Map<string, ResolvedService[]>();
  services.forEach((s) => {
    upstream.set(s.tfName, []);
    downstream.set(s.tfName, []);
  });
  for (const e of edges || []) {
    const src = byNodeId.get(e.source);
    const dst = byNodeId.get(e.target);
    if (!src || !dst || src === dst) continue;
    downstream.get(src.tfName)!.push(dst);
    upstream.get(dst.tfName)!.push(src);
  }
  return { upstream, downstream };
}

function connectionComment(svc: ResolvedService, up: ResolvedService[], down: ResolvedService[]): string {
  const lines = [`${svc.label}  [${svc.key}]`];
  if (up.length) lines.push(`from: ${up.map((s) => s.label).join(', ')}`);
  if (down.length) lines.push(`to:   ${down.map((s) => s.label).join(', ')}`);
  return comment(lines);
}

export function generateTerraform(
  nodes: TfArchNode[],
  edges: TfArchEdge[] = [],
  options?: GenerateOptions,
): GenerateResult {
  const opts = withDefaults(options);
  const warnings: string[] = [];

  const { services, unmapped } = resolveServices(nodes || []);
  const refs = computeRefs(services);
  const { upstream, downstream } = buildAdjacency(services, edges);

  const has = (k: string) => services.some((s) => s.key === k);
  const first = (k: string) => services.find((s) => s.key === k);
  const usesNetworkVar = !has('vpc') && services.length > 0;

  // Collect per-category resource bodies, plus variables/outputs/beta.
  const byCategory = new Map<TfCategory, string[]>();
  const variables: Record<string, string> = {};
  const outputs: Record<string, string> = {};
  let anyBeta = false;

  for (const svc of services) {
    const template = TEMPLATE_BY_KEY[svc.key];
    const up = upstream.get(svc.tfName) || [];
    const down = downstream.get(svc.tfName) || [];
    const header = connectionComment(svc, up, down);

    let body: string;
    if (!template) {
      body = `${header}\n# TODO: unsupported service "${svc.key}" — add a Terraform resource manually.`;
    } else {
      const ctx: ServiceTemplateContext = {
        svc,
        all: services,
        upstream: up,
        downstream: down,
        opts,
        refs,
        has,
        first,
      };
      body = `${header}\n${template.render(ctx)}`;
      if (template.beta) anyBeta = true;
      if (template.variables) Object.assign(variables, template.variables(ctx));
      if (template.outputs) Object.assign(outputs, template.outputs(ctx));
    }

    const cat = svc.category;
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(body);
  }

  if (unmapped.length) {
    warnings.push(`${unmapped.length} service(s) had no GCP template and were scaffolded as TODO: ${unmapped.join('; ')}`);
  }
  if (!opts.projectId) warnings.push('No project_id set — fill it in terraform.tfvars before running plan/apply.');

  const files: TerraformFile[] = [];

  // versions.tf
  files.push({
    name: 'versions.tf',
    language: 'hcl',
    content: renderVersions(opts, anyBeta),
  });

  // providers.tf
  files.push({
    name: 'providers.tf',
    language: 'hcl',
    content: renderProviders(anyBeta),
  });

  // locals.tf
  files.push({
    name: 'locals.tf',
    language: 'hcl',
    content: `locals {
  name_prefix = "\${var.name_prefix}-\${var.environment}"

  common_labels = merge({
    "environment" = var.environment
    "managed-by"  = "terraform"
  }, var.labels)
}`,
  });

  // variables.tf
  files.push({
    name: 'variables.tf',
    language: 'hcl',
    content: renderVariables(opts, variables, usesNetworkVar),
  });

  // category files
  for (const cat of CATEGORY_ORDER) {
    const blocks = byCategory.get(cat);
    if (!blocks || blocks.length === 0) continue;
    const head = comment([CATEGORY_TITLES[cat], 'Generated from the architecture design — edits here are overwritten on Regenerate.']);
    files.push({
      name: `${cat}.tf`,
      language: 'hcl',
      content: `${head}\n\n${blocks.join('\n\n')}\n`,
    });
  }

  // outputs.tf
  const outputValues = Object.values(outputs);
  if (outputValues.length) {
    files.push({
      name: 'outputs.tf',
      language: 'hcl',
      content: `${outputValues.join('\n\n')}\n`,
    });
  }

  // terraform.tfvars.example
  files.push({
    name: 'terraform.tfvars.example',
    language: 'hcl',
    content: renderTfvarsExample(opts, variables),
  });

  // README.md
  files.push({
    name: 'README.md',
    language: 'markdown',
    content: renderReadme(opts, services, unmapped),
  });

  return {
    files,
    warnings,
    stats: {
      services: services.length,
      mapped: services.length - unmapped.length,
      unmapped: unmapped.length,
    },
  };
}

function renderVersions(opts: RequiredGenerateOptions, anyBeta: boolean): string {
  const beta = anyBeta
    ? `\n    google-beta = {\n      source  = "hashicorp/google-beta"\n      version = "~> 5.40"\n    }`
    : '';
  const backend = opts.stateBucket
    ? `\n\n  backend "gcs" {\n    bucket = "${opts.stateBucket}"\n    prefix = "terraform/${opts.environment}"\n  }`
    : `\n\n  # Remote state (recommended): create a GCS bucket and uncomment.\n  # backend "gcs" {\n  #   bucket = "my-tfstate-bucket"\n  #   prefix = "terraform/${opts.environment}"\n  # }`;
  return `terraform {
  required_version = ">= 1.5.0"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.40"
    }${beta}
  }${backend}
}`;
}

function renderProviders(anyBeta: boolean): string {
  const beta = anyBeta
    ? `\n\nprovider "google-beta" {\n  project = var.project_id\n  region  = var.region\n  zone    = var.zone\n}`
    : '';
  return `provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}${beta}`;
}

function renderVariables(
  opts: RequiredGenerateOptions,
  serviceVars: Record<string, string>,
  usesNetworkVar: boolean,
): string {
  const core = `variable "project_id" {
  description = "Target GCP project id."
  type        = string${opts.projectId ? `\n  default     = "${opts.projectId}"` : ''}
}

variable "region" {
  description = "Default GCP region."
  type        = string
  default     = "${opts.region}"
}

variable "zone" {
  description = "Default GCP zone."
  type        = string
  default     = "${opts.zone}"
}

variable "environment" {
  description = "Deployment environment (drives naming, HA and protection)."
  type        = string
  default     = "${opts.environment}"

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be one of dev, staging, prod."
  }
}

variable "name_prefix" {
  description = "Lowercase prefix applied to every resource name."
  type        = string
  default     = "${opts.namePrefix}"
}

variable "labels" {
  description = "Extra labels merged onto every resource."
  type        = map(string)
  default     = {}
}`;

  const netVar = usesNetworkVar
    ? `\n\nvariable "network" {
  description = "Self link/id of an existing VPC network (no VPC node in the design)."
  type        = string
  default     = ""
}

variable "subnetwork" {
  description = "Self link/id of an existing subnetwork."
  type        = string
  default     = ""
}`
    : '';

  const extra = Object.keys(serviceVars)
    .sort()
    .map((k) => serviceVars[k])
    .join('\n\n');

  return `${core}${netVar}${extra ? `\n\n# ---- Service-specific variables ----\n\n${extra}` : ''}`;
}

function renderTfvarsExample(opts: RequiredGenerateOptions, serviceVars: Record<string, string>): string {
  const lines = [
    comment('Copy to terraform.tfvars and fill in. Never commit real secrets.'),
    '',
    `project_id  = "${opts.projectId || 'your-gcp-project-id'}"`,
    `region      = "${opts.region}"`,
    `zone        = "${opts.zone}"`,
    `environment = "${opts.environment}"`,
    `name_prefix = "${opts.namePrefix}"`,
    `labels      = { team = "platform", cost-center = "1234" }`,
  ];
  if ('lb_domain' in serviceVars || 'dns_domain' in serviceVars) {
    lines.push(`dns_domain  = "${opts.domain || 'example.com'}"`);
  }
  if ('ad_domain_name' in serviceVars) {
    lines.push(`ad_domain_name = "${opts.domain ? `corp.${opts.domain}` : 'corp.example.com'}"`);
  }
  if ('alert_email' in serviceVars) {
    lines.push(`alert_email = "ops@${opts.domain || 'example.com'}"`);
  }
  return lines.join('\n') + '\n';
}

function renderReadme(opts: RequiredGenerateOptions, services: ResolvedService[], unmapped: string[]): string {
  const list = services.map((s) => `- \`${s.tfName}\` — ${s.label} (${s.key})`).join('\n') || '- (no services yet)';
  const todo = unmapped.length
    ? `\n## Needs manual work\n\nThese nodes had no GCP template and were scaffolded as TODO comments:\n\n${unmapped.map((u) => `- ${u}`).join('\n')}\n`
    : '';
  return `# Terraform — generated from architecture

> Auto-generated by Diana from the architecture design. The **architecture canvas is the source of truth**; manual edits here are overwritten when you click **Regenerate**.

## Prerequisites

- Terraform >= 1.5, gcloud authenticated (\`gcloud auth application-default login\`)
- A GCP project with billing enabled and the relevant APIs turned on
- (Recommended) a GCS bucket for remote state — see \`versions.tf\`

## Usage

\`\`\`bash
cp terraform.tfvars.example terraform.tfvars   # then edit values
terraform init
terraform fmt
terraform validate
terraform plan
terraform apply
\`\`\`

## Conventions

- Names: \`${opts.namePrefix}-${opts.environment}-<service>\`
- Labels: \`environment\`, \`managed-by=terraform\`, plus \`var.labels\`
- Security: private IPs, Shielded VMs, private GKE + Workload Identity, uniform bucket access, CMEK-ready, prod deletion protection

## Services in this design

${list}
${todo}`;
}
