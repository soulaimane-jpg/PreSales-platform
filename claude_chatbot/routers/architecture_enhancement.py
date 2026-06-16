"""Architecture enhancement endpoints (templates, validate, versions, export).

Extracted verbatim from ``main.py`` during the architecture overhaul.
Self-contained: each endpoint lazily imports from ``architecture_enhancements``
(so the module only loads on first use); no other shared state.
"""

from __future__ import annotations

from typing import Dict

from fastapi import APIRouter, Body, HTTPException

router = APIRouter(tags=["architecture-enhancement"])


@router.get("/api/architecture/templates")
async def get_architecture_templates(provider: str = None):
    """List available architecture templates, optionally filtered by provider."""
    try:
        from architecture_enhancements import list_templates

        templates = list_templates(provider)
        return {"templates": templates}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/architecture/templates/{template_id}")
async def get_architecture_template(template_id: str):
    """Get a specific architecture template with full nodes and edges."""
    try:
        from architecture_enhancements import (
            generate_action_tags_from_template,
            get_template,
        )

        tmpl = get_template(template_id)
        if not tmpl:
            raise HTTPException(
                status_code=404, detail=f"Template '{template_id}' not found"
            )
        return {
            "template": tmpl,
            "action_tags": generate_action_tags_from_template(template_id),
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/validate")
async def validate_architecture(request: Dict = Body(...)):
    """Validate an architecture for completeness and correctness."""
    try:
        from architecture_enhancements import ArchitectureValidator

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        provider = request.get("provider", "aws")
        result = ArchitectureValidator.validate(nodes, edges, provider)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/architecture/versions/{session_id}")
async def get_architecture_versions(session_id: str):
    """Get all architecture versions for a session."""
    try:
        from architecture_enhancements import ArchitectureVersioning

        versioning = ArchitectureVersioning()
        versions = versioning.get_versions(session_id)
        return {"session_id": session_id, "versions": versions, "count": len(versions)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/api/architecture/versions/{session_id}/diff")
async def get_architecture_diff(session_id: str, v1: int = 1, v2: int = 2):
    """Get diff between two architecture versions."""
    try:
        from architecture_enhancements import ArchitectureVersioning

        versioning = ArchitectureVersioning()
        diff = versioning.diff(session_id, v1, v2)
        return diff
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/export/terraform")
async def export_terraform(request: Dict = Body(...)):
    """Export architecture to Terraform HCL scaffold."""
    try:
        from architecture_enhancements import ArchitectureExporter

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        provider = request.get("provider", "aws")
        tf_code = ArchitectureExporter.to_terraform(nodes, edges, provider)
        return {"format": "terraform", "provider": provider, "code": tf_code}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/architecture/export/cloudformation")
async def export_cloudformation(request: Dict = Body(...)):
    """Export architecture to CloudFormation YAML scaffold."""
    try:
        from architecture_enhancements import ArchitectureExporter

        nodes = request.get("nodes", [])
        edges = request.get("edges", [])
        cfn_code = ArchitectureExporter.to_cloudformation(nodes, edges)
        return {"format": "cloudformation", "code": cfn_code}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
