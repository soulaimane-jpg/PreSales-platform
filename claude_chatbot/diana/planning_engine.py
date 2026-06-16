"""
Diana Planning Engine - Autonomous architecture planning and refinement
Proposes and validates architecture modifications through iterative refinement
"""

import json
import os
from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple

from anthropic import Anthropic

from config.models import model_work
from logging_config import get_logger

logger = get_logger(__name__)


class PlanActionType(Enum):
    ADD_COMPONENT = "add_component"
    REMOVE_COMPONENT = "remove_component"
    ADD_CONNECTION = "add_connection"
    REMOVE_CONNECTION = "remove_connection"
    MODIFY_CONFIG = "modify_config"
    REPLACE_COMPONENT = "replace_component"


@dataclass
class PlanAction:
    """Single action in architecture plan"""

    action_type: PlanActionType
    target_id: Optional[str] = None
    component_type: Optional[str] = None
    component_name: Optional[str] = None
    connection_source: Optional[str] = None
    connection_target: Optional[str] = None
    config_changes: Dict[str, Any] = field(default_factory=dict)
    rationale: str = ""
    priority: int = 1  # 1=highest
    estimated_impact: Dict[str, float] = field(default_factory=dict)


@dataclass
class ArchitecturePlan:
    """Complete architecture modification plan"""

    goal: str
    actions: List[PlanAction]
    expected_outcomes: Dict[str, float]
    confidence: float
    validation_results: Dict[str, Any] = field(default_factory=dict)
    iterations: int = 0


@dataclass
class ValidationResult:
    """Result of plan validation"""

    is_valid: bool
    score: float
    issues: List[str]
    suggestions: List[str]


class DianaPlanner:
    """
    Autonomous architecture planner
    Proposes, validates, and refines architecture modifications
    """

    def __init__(self):
        self.client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
        self.model = model_work()

        # Planning prompts
        self.plan_generation_prompt = """You are Diana, an expert cloud architect creating an architecture improvement plan.

Current Architecture:
{architecture}

Analysis Results:
{analysis}

User Goal: {goal}

Generate a detailed plan to achieve this goal. For each action, specify:
1. Action type (add_component, remove_component, add_connection, remove_connection, modify_config, replace_component)
2. Target component/connection details
3. Rationale for the change
4. Expected impact on cost, availability, and performance

Return JSON with this structure:
{{
  "actions": [
    {{
      "action_type": "add_component",
      "component_type": "service_key",
      "component_name": "Display Name",
      "rationale": "Why this helps",
      "priority": 1,
      "estimated_impact": {{"cost": 50, "availability": 0.01, "latency": -10}}
    }},
    {{
      "action_type": "add_connection",
      "connection_source": "source_id",
      "connection_target": "target_id",
      "rationale": "Why this connection",
      "priority": 2
    }}
  ],
  "expected_outcomes": {{
    "cost_change": 100,
    "availability_change": 0.02,
    "latency_change": -15
  }},
  "confidence": 0.85
}}"""

        self.validation_prompt = """You are Diana, validating an architecture modification plan.

Original Architecture:
{original_architecture}

Proposed Plan:
{plan}

Analysis Results:
{analysis}

Validate this plan by checking:
1. All connections reference existing or to-be-created components
2. No critical dependencies are broken
3. The plan achieves the stated goal
4. No obvious anti-patterns are introduced
5. Cost and availability impacts are reasonable

Return JSON:
{{
  "is_valid": true/false,
  "score": 0.0-1.0,
  "issues": ["list of problems found"],
  "suggestions": ["list of improvements"]
}}"""

        self.refinement_prompt = """You are Diana, refining an architecture plan based on validation feedback.

Original Plan:
{original_plan}

Validation Issues:
{issues}

Suggestions:
{suggestions}

Refine the plan to address these issues. Return the updated plan in the same JSON format."""

    def generate_plan(
        self, architecture: Dict, analysis: Dict, goal: str
    ) -> ArchitecturePlan:
        """Generate an architecture improvement plan"""

        prompt = self.plan_generation_prompt.format(
            architecture=json.dumps(architecture, indent=2)[:3000],
            analysis=json.dumps(analysis, indent=2)[:2000],
            goal=goal,
        )

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=2000,
                messages=[{"role": "user", "content": prompt}],
            )

            # Parse JSON from response
            text = response.content[0].text
            import re

            json_match = re.search(r"\{[\s\S]*\}", text)

            if json_match:
                plan_data = json.loads(json_match.group())

                actions = []
                for action_data in plan_data.get("actions", []):
                    action_type = PlanActionType(
                        action_data.get("action_type", "add_component")
                    )

                    action = PlanAction(
                        action_type=action_type,
                        target_id=action_data.get("target_id"),
                        component_type=action_data.get("component_type"),
                        component_name=action_data.get("component_name"),
                        connection_source=action_data.get("connection_source"),
                        connection_target=action_data.get("connection_target"),
                        config_changes=action_data.get("config_changes", {}),
                        rationale=action_data.get("rationale", ""),
                        priority=action_data.get("priority", 1),
                        estimated_impact=action_data.get("estimated_impact", {}),
                    )
                    actions.append(action)

                return ArchitecturePlan(
                    goal=goal,
                    actions=sorted(actions, key=lambda a: a.priority),
                    expected_outcomes=plan_data.get("expected_outcomes", {}),
                    confidence=plan_data.get("confidence", 0.7),
                )

        except Exception as e:
            logger.info(f"Plan generation error: {e}")

        # Return empty plan on failure
        return ArchitecturePlan(
            goal=goal, actions=[], expected_outcomes={}, confidence=0.0
        )

    def validate_plan(
        self,
        plan: ArchitecturePlan,
        architecture: Dict,
        analysis: Optional[Dict] = None,
    ) -> ValidationResult:
        """Validate an architecture plan"""

        plan_dict = {
            "goal": plan.goal,
            "actions": [
                {
                    "action_type": a.action_type.value,
                    "target_id": a.target_id,
                    "component_type": a.component_type,
                    "component_name": a.component_name,
                    "connection_source": a.connection_source,
                    "connection_target": a.connection_target,
                    "rationale": a.rationale,
                }
                for a in plan.actions
            ],
            "expected_outcomes": plan.expected_outcomes,
        }

        prompt = self.validation_prompt.format(
            original_architecture=json.dumps(architecture, indent=2)[:2000],
            plan=json.dumps(plan_dict, indent=2),
            analysis=json.dumps(analysis or {}, indent=2)[:1500],
        )

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=1000,
                messages=[{"role": "user", "content": prompt}],
            )

            text = response.content[0].text
            import re

            json_match = re.search(r"\{[\s\S]*\}", text)

            if json_match:
                result_data = json.loads(json_match.group())

                return ValidationResult(
                    is_valid=result_data.get("is_valid", False),
                    score=result_data.get("score", 0.5),
                    issues=result_data.get("issues", []),
                    suggestions=result_data.get("suggestions", []),
                )

        except Exception as e:
            logger.info(f"Validation error: {e}")

        return ValidationResult(is_valid=True, score=0.6, issues=[], suggestions=[])

    def refine_plan(
        self, plan: ArchitecturePlan, validation: ValidationResult
    ) -> ArchitecturePlan:
        """Refine plan based on validation feedback"""

        if validation.is_valid and validation.score > 0.8:
            return plan  # No refinement needed

        plan_dict = {
            "goal": plan.goal,
            "actions": [
                {
                    "action_type": a.action_type.value,
                    "target_id": a.target_id,
                    "component_type": a.component_type,
                    "component_name": a.component_name,
                    "connection_source": a.connection_source,
                    "connection_target": a.connection_target,
                    "rationale": a.rationale,
                }
                for a in plan.actions
            ],
            "expected_outcomes": plan.expected_outcomes,
        }

        prompt = self.refinement_prompt.format(
            original_plan=json.dumps(plan_dict, indent=2),
            issues=json.dumps(validation.issues, indent=2),
            suggestions=json.dumps(validation.suggestions, indent=2),
        )

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=2000,
                messages=[{"role": "user", "content": prompt}],
            )

            text = response.content[0].text
            import re

            json_match = re.search(r"\{[\s\S]*\}", text)

            if json_match:
                plan_data = json.loads(json_match.group())

                actions = []
                for action_data in plan_data.get("actions", []):
                    action_type = PlanActionType(
                        action_data.get("action_type", "add_component")
                    )

                    action = PlanAction(
                        action_type=action_type,
                        target_id=action_data.get("target_id"),
                        component_type=action_data.get("component_type"),
                        component_name=action_data.get("component_name"),
                        connection_source=action_data.get("connection_source"),
                        connection_target=action_data.get("connection_target"),
                        config_changes=action_data.get("config_changes", {}),
                        rationale=action_data.get("rationale", ""),
                        priority=action_data.get("priority", 1),
                        estimated_impact=action_data.get("estimated_impact", {}),
                    )
                    actions.append(action)

                refined = ArchitecturePlan(
                    goal=plan.goal,
                    actions=sorted(actions, key=lambda a: a.priority),
                    expected_outcomes=plan_data.get(
                        "expected_outcomes", plan.expected_outcomes
                    ),
                    confidence=plan_data.get("confidence", plan.confidence * 0.9),
                    iterations=plan.iterations + 1,
                )

                return refined

        except Exception as e:
            logger.info(f"Refinement error: {e}")

        return plan

    def plan_and_validate(
        self, architecture: Dict, analysis: Dict, goal: str, max_iterations: int = 3
    ) -> Tuple[ArchitecturePlan, ValidationResult]:
        """Generate, validate, and refine plan iteratively"""

        plan = self.generate_plan(architecture, analysis, goal)

        for iteration in range(max_iterations):
            validation = self.validate_plan(plan, architecture, analysis)

            plan.validation_results = {
                "is_valid": validation.is_valid,
                "score": validation.score,
                "issues": validation.issues,
                "suggestions": validation.suggestions,
            }

            if validation.is_valid and validation.score >= 0.8:
                break

            plan = self.refine_plan(plan, validation)

        return plan, validation

    def convert_plan_to_actions(self, plan: ArchitecturePlan) -> List[Dict[str, Any]]:
        """Convert plan to action tags for Diana's response"""

        actions = []

        for action in plan.actions:
            if action.action_type == PlanActionType.ADD_COMPONENT:
                actions.append(
                    {
                        "type": "service",
                        "key": action.component_type,
                        "label": action.component_name or action.component_type,
                        "cluster": "",
                        "rationale": action.rationale,
                    }
                )

            elif action.action_type == PlanActionType.ADD_CONNECTION:
                actions.append(
                    {
                        "type": "connection",
                        "from": action.connection_source,
                        "to": action.connection_target,
                        "rationale": action.rationale,
                    }
                )

            elif action.action_type == PlanActionType.REMOVE_COMPONENT:
                actions.append(
                    {
                        "type": "remove_service",
                        "id": action.target_id,
                        "rationale": action.rationale,
                    }
                )

            elif action.action_type == PlanActionType.MODIFY_CONFIG:
                actions.append(
                    {
                        "type": "modify_config",
                        "id": action.target_id,
                        "config": action.config_changes,
                        "rationale": action.rationale,
                    }
                )

        return actions

    def generate_improvement_suggestions(
        self, architecture: Dict, analysis: Dict
    ) -> List[Dict[str, Any]]:
        """Generate architecture improvement suggestions"""

        suggestions = []

        # Based on risk analysis
        risk = analysis.get("risk", {})
        spofs = risk.get("spofs", [])

        for spof in spofs[:3]:
            suggestions.append(
                {
                    "type": "reduce_spof",
                    "priority": (
                        "high" if spof.get("severity") == "critical" else "medium"
                    ),
                    "component": spof.get("name"),
                    "suggestion": f"Add redundancy for {spof.get('name')} to reduce single point of failure risk",
                    "expected_improvement": {
                        "availability": "+0.05%",
                        "risk_score": "+15",
                    },
                }
            )

        # Based on cost analysis
        cost = analysis.get("cost", {})
        optimizations = cost.get("optimization_opportunities", [])

        for opt in optimizations[:3]:
            suggestions.append(
                {
                    "type": "cost_optimization",
                    "priority": "medium",
                    "component": opt.get("component_name"),
                    "suggestion": opt.get("recommendation"),
                    "expected_savings": f"${opt.get('potential_savings', 0)}/month",
                }
            )

        # Based on evolution analysis
        evolution = analysis.get("evolution", {})
        events = evolution.get("events", [])

        near_term_events = [e for e in events if e.get("month", 99) <= 6]
        for event in near_term_events[:2]:
            if event.get("severity") in ["warning", "critical"]:
                suggestions.append(
                    {
                        "type": "proactive_scaling",
                        "priority": (
                            "high" if event.get("severity") == "critical" else "medium"
                        ),
                        "timeframe": f"Month {event.get('month')}",
                        "suggestion": event.get("description"),
                        "action": event.get("recommended_action"),
                    }
                )

        return suggestions
