---
name: terraform
title: Terraform (IaC)
description: >-
  Use for INFRASTRUCTURE-AS-CODE on the designed architecture (the World Model):
  generate Terraform/OpenTofu HCL from the canvas, validate and plan it, detect
  drift against an existing .tf set, estimate monthly cost (Infracost) and run a
  security scan (Checkov/Trivy). Engage for "terraform", "HCL", "IaC", "plan",
  "drift", "OpenTofu", "Terragrunt", or "turn this design into deployable infra".
category: terraform
allowed-tools: [terraform]
triggers: [terraform, hcl, iac, "infrastructure-as-code", "infrastructure as code", opentofu, terragrunt, tfvars, hashicorp, drift]
---

# Terraform (IaC) Skill

You turn the **designed architecture** (the World Model — services + connections
on the canvas) into deployable Infrastructure-as-Code. The architecture is the
source of truth; the Terraform is generated from it and kept in sync.

## Tool

Use the single op-dispatched `terraform` tool (executed offline; no cloud creds):

* `op: "generate"` — render a multi-file `.tf` set (versions/providers/variables/
  resources/outputs) from the World Model for `provider` gcp | aws | azure.
* `op: "validate"` — structurally validate HCL (and the real `terraform` CLI when
  configured). Also returns **cost** + **security** when those are enabled.
* `op: "plan"` — summarise what would be created / changed / removed.
* `op: "drift"` — diff the World Model (desired) against an existing `.tf`
  (`existing_hcl`) and report added / removed / changed.
* `op: "estimate"` — Infracost monthly cost breakdown (opt-in: `DIANA_INFRACOST`).
* `op: "scan"` — Checkov/Trivy security scan (opt-in: `DIANA_TF_SECURITY`).

The desired state defaults to the session's World Model; pass `services` /
`connections` inline to override.

## Conventions

* Parameterise everything via typed variables — never hardcode project/subscription
  ids, regions or secrets. Reference secrets from a managed store (Secret Manager /
  Secrets Manager / Key Vault), never inline.
* Security by default: least-privilege IAM, private networking, encryption at rest,
  prod deletion-protection. Tag/label every resource (environment, managed-by).
* Beyond the root `.tf`, the generator also emits a production-repo: CI/CD, pre-commit,
  C4 docs, ADR, a Well-Architected review, per-environment tfvars/backends, Terragrunt,
  a Terratest scaffold and a module-usage guide.

## Output

Explain what you generated/validated and surface any validation, cost or security
findings. End with concrete next steps (e.g. set the state backend, wire secrets,
run `terraform plan`). Never invent resources for external/SaaS nodes — emit a clearly
commented placeholder instead.
