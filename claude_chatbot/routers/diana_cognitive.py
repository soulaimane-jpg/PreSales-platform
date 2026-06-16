"""Diana Cognitive Architecture endpoints.

Extracted verbatim from ``main.py``.  Depends on the shared ``diana_core``
singleton (and ``DIANA_COGNITIVE_AVAILABLE`` flag) from ``core.runtime``.
"""

from __future__ import annotations

from typing import Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from core.runtime import DIANA_COGNITIVE_AVAILABLE, diana_core

router = APIRouter(tags=["diana-cognitive"])


class DianaQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=5000)
    architecture: Optional[Dict] = None
    simulation_results: Optional[Dict] = None
    context: Optional[Dict] = None


class DianaPlanRequest(BaseModel):
    goal: str = Field(..., min_length=1, max_length=2000)
    architecture: Dict
    simulation_results: Optional[Dict] = None
    optimization_target: str = "balanced"  # cost, availability, performance, balanced


class DianaFeedbackRequest(BaseModel):
    architecture: Dict
    outcome_metrics: Dict[str, float]
    feedback_score: float = Field(..., ge=0, le=1)
    metadata: Optional[Dict] = None


@router.post("/diana/query")
async def diana_query(request: DianaQueryRequest):
    """Process query with Diana's cognitive capabilities"""
    if not DIANA_COGNITIVE_AVAILABLE or diana_core is None:
        raise HTTPException(
            status_code=503, detail="Diana Cognitive Core not available"
        )

    try:
        response = diana_core.process_query(
            query=request.query,
            architecture=request.architecture,
            simulation_results=request.simulation_results,
            context=request.context,
        )

        return {
            "query": response.query,
            "response": response.response_text,
            "confidence": response.confidence,
            "reasoning_hops": (
                response.reasoning.total_hops if response.reasoning else 0
            ),
            "sources": response.reasoning.sources if response.reasoning else [],
            "predictions": {
                k: {"value": v.predicted_value, "confidence": v.confidence}
                for k, v in response.predictions.items()
            },
            "recommendations": response.recommendations,
            "insights": response.insights,
            "timestamp": response.timestamp,
        }
    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/diana/plan")
async def diana_generate_plan(request: DianaPlanRequest):
    """Generate architecture improvement plan"""
    if not DIANA_COGNITIVE_AVAILABLE or diana_core is None:
        raise HTTPException(
            status_code=503, detail="Diana Cognitive Core not available"
        )

    try:
        plan, validation = diana_core.generate_architecture_plan(
            goal=request.goal,
            architecture=request.architecture,
            simulation_results=request.simulation_results,
        )

        actions = diana_core.planner.convert_plan_to_actions(plan)

        return {
            "goal": plan.goal,
            "actions": actions,
            "expected_outcomes": plan.expected_outcomes,
            "confidence": plan.confidence,
            "iterations": plan.iterations,
            "validation": {
                "is_valid": validation.is_valid,
                "score": validation.score,
                "issues": validation.issues,
                "suggestions": validation.suggestions,
            },
        }
    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/diana/improve")
async def diana_improve_architecture(request: DianaPlanRequest):
    """Autonomously improve architecture"""
    if not DIANA_COGNITIVE_AVAILABLE or diana_core is None:
        raise HTTPException(
            status_code=503, detail="Diana Cognitive Core not available"
        )

    try:
        result = diana_core.improve_architecture(
            architecture=request.architecture,
            simulation_results=request.simulation_results or {},
            optimization_target=request.optimization_target,
        )
        return result
    except Exception as e:
        import traceback

        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/diana/feedback")
async def diana_record_feedback(request: DianaFeedbackRequest):
    """Record feedback for learning"""
    if not DIANA_COGNITIVE_AVAILABLE or diana_core is None:
        raise HTTPException(
            status_code=503, detail="Diana Cognitive Core not available"
        )

    try:
        diana_core.record_feedback(
            architecture=request.architecture,
            outcome_metrics=request.outcome_metrics,
            feedback_score=request.feedback_score,
            metadata=request.metadata,
        )
        return {"status": "recorded", "message": "Feedback recorded for learning"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/diana/status")
async def diana_status():
    """Check Diana cognitive status"""
    if not DIANA_COGNITIVE_AVAILABLE or diana_core is None:
        return {"available": False, "engines": {}}

    status = diana_core.get_status()
    return {"available": True, "engines": status}
