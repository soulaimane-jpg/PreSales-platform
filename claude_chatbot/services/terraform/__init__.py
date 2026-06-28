"""Terraform / IaC skill (Epic G).

Render the World Model to deployable IaC and close the loop:

* :func:`generate_terraform` (G1) — World Model ``services``/``connections`` →
  a ``.tf`` set (providers/variables/resources/outputs).
* :func:`validate_hcl` / :func:`run_terraform_cli` (G2) — offline structural
  validation + opt-in terraform CLI.
* :func:`detect_drift` (G3) — desired (World Model) vs current (``.tf``) diff.
* :func:`execute_terraform` — the op-dispatched ``terraform`` agent tool.
"""

from __future__ import annotations

from .drift import detect_drift
from .generator import (
    TERRAFORM_RESOURCE_MAP,
    combined_hcl,
    diff_text,
    generate_terraform,
)
from .tool import execute_terraform
from .validator import run_terraform_cli, terraform_cli_available, validate_hcl

__all__ = [
    "generate_terraform",
    "combined_hcl",
    "diff_text",
    "TERRAFORM_RESOURCE_MAP",
    "validate_hcl",
    "run_terraform_cli",
    "terraform_cli_available",
    "detect_drift",
    "execute_terraform",
]
