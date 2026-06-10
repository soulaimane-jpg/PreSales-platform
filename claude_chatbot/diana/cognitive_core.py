"""
Diana Cognitive Core - Orchestrates reasoning, learning, and planning
The main entry point for Diana's cognitive capabilities
"""

import os
import json
from typing import Dict, List, Optional, Any, Tuple
from dataclasses import dataclass, field
from datetime import datetime

from .reasoning_engine import DianaReasoningEngine, ReasoningResult
from .learning_engine import DianaLearningEngine, PredictionResult
from .planning_engine import DianaPlanner, ArchitecturePlan, ValidationResult


@dataclass
class CognitiveResponse:
    """Complete cognitive response from Diana"""
    query: str
    response_text: str
    reasoning: Optional[ReasoningResult] = None
    predictions: Dict[str, PredictionResult] = field(default_factory=dict)
    plan: Optional[ArchitecturePlan] = None
    recommendations: List[Dict[str, Any]] = field(default_factory=list)
    insights: List[Dict[str, Any]] = field(default_factory=list)
    confidence: float = 0.8
    timestamp: str = field(default_factory=lambda: datetime.now().isoformat())


class DianaCognitiveCore:
    """
    Main orchestrator for Diana's cognitive architecture
    Combines reasoning, learning, and planning for comprehensive analysis
    """
    
    def __init__(self, data_dir: str = "./diana_data"):
        self.data_dir = data_dir
        os.makedirs(data_dir, exist_ok=True)
        
        # Initialize engines
        self.reasoning_engine = DianaReasoningEngine()
        self.learning_engine = DianaLearningEngine(
            data_dir=os.path.join(data_dir, "learning")
        )
        self.planner = DianaPlanner()
        
        print("✅ Diana Cognitive Core initialized")
    
    def process_query(
        self,
        query: str,
        architecture: Optional[Dict] = None,
        simulation_results: Optional[Dict] = None,
        context: Optional[Dict] = None
    ) -> CognitiveResponse:
        """
        Process a user query with full cognitive capabilities
        
        Args:
            query: User's question or request
            architecture: Current architecture {nodes, edges}
            simulation_results: Results from ATLAS simulation
            context: Additional context (project info, etc.)
            
        Returns:
            CognitiveResponse with reasoning, predictions, and recommendations
        """
        
        nodes = architecture.get('nodes', []) if architecture else []
        edges = architecture.get('edges', []) if architecture else []
        
        # 1. Multi-hop reasoning
        reasoning_result = self.reasoning_engine.reason(
            query=query,
            architecture=architecture,
            simulation_results=simulation_results,
            max_hops=3
        )
        
        # 2. Learning-based predictions
        predictions = {}
        if nodes:
            predictions['cost'] = self.learning_engine.predict_cost(nodes, edges)
            predictions['availability'] = self.learning_engine.predict_availability(nodes, edges)
        
        # 3. Get recommendations
        recommendations = []
        if nodes:
            recommendations = self.learning_engine.get_recommendations(nodes, edges)
        
        # 4. Extract insights
        insights = reasoning_result.architecture_insights
        
        # 5. Calculate confidence
        confidence = self._calculate_confidence(
            reasoning_result,
            predictions,
            bool(simulation_results)
        )
        
        return CognitiveResponse(
            query=query,
            response_text=reasoning_result.final_answer,
            reasoning=reasoning_result,
            predictions=predictions,
            recommendations=recommendations,
            insights=insights,
            confidence=confidence
        )
    
    def generate_architecture_plan(
        self,
        goal: str,
        architecture: Dict,
        simulation_results: Optional[Dict] = None
    ) -> Tuple[ArchitecturePlan, ValidationResult]:
        """
        Generate a validated architecture improvement plan
        
        Args:
            goal: What the user wants to achieve
            architecture: Current architecture {nodes, edges}
            simulation_results: Analysis results from ATLAS
            
        Returns:
            Tuple of (plan, validation_result)
        """
        
        analysis = simulation_results or {}
        
        plan, validation = self.planner.plan_and_validate(
            architecture=architecture,
            analysis=analysis,
            goal=goal,
            max_iterations=3
        )
        
        return plan, validation
    
    def improve_architecture(
        self,
        architecture: Dict,
        simulation_results: Dict,
        optimization_target: str = "balanced"
    ) -> Dict[str, Any]:
        """
        Autonomously improve an architecture based on analysis
        
        Args:
            architecture: Current architecture
            simulation_results: ATLAS analysis results
            optimization_target: "cost", "availability", "performance", or "balanced"
            
        Returns:
            Dictionary with suggested improvements and new architecture
        """
        
        # Generate goal based on target
        goals = {
            "cost": "Reduce monthly cost while maintaining acceptable availability",
            "availability": "Maximize availability and reduce single points of failure",
            "performance": "Minimize latency and improve throughput",
            "balanced": "Improve overall architecture quality balancing cost, availability, and performance"
        }
        
        goal = goals.get(optimization_target, goals["balanced"])
        
        # Add context from analysis
        risk = simulation_results.get('risk', {})
        cost = simulation_results.get('cost', {})
        
        if risk.get('spofs'):
            goal += f". Address {len(risk['spofs'])} identified single points of failure"
        
        if cost.get('waste_detected', 0) > 100:
            goal += f". Potential savings of ${cost['waste_detected']:.0f}/month identified"
        
        # Generate and validate plan
        plan, validation = self.generate_architecture_plan(
            goal=goal,
            architecture=architecture,
            simulation_results=simulation_results
        )
        
        # Convert to actions
        actions = self.planner.convert_plan_to_actions(plan)
        
        # Get additional suggestions
        suggestions = self.planner.generate_improvement_suggestions(
            architecture=architecture,
            analysis=simulation_results
        )
        
        return {
            'goal': goal,
            'plan': {
                'actions': actions,
                'expected_outcomes': plan.expected_outcomes,
                'confidence': plan.confidence,
                'iterations': plan.iterations
            },
            'validation': {
                'is_valid': validation.is_valid,
                'score': validation.score,
                'issues': validation.issues,
                'suggestions': validation.suggestions
            },
            'additional_suggestions': suggestions
        }
    
    def analyze_and_respond(
        self,
        message: str,
        architecture: Optional[Dict] = None,
        simulation_results: Optional[Dict] = None,
        intent: str = "general"
    ) -> str:
        """
        High-level method to analyze and generate response
        
        Args:
            message: User message
            architecture: Current architecture
            simulation_results: ATLAS analysis
            intent: "general", "optimize", "analyze", "plan"
            
        Returns:
            Formatted response string
        """
        
        if intent == "optimize" and architecture:
            # Run improvement workflow
            improvement = self.improve_architecture(
                architecture=architecture,
                simulation_results=simulation_results or {},
                optimization_target="balanced"
            )
            
            response_parts = [
                f"## Architecture Improvement Plan\n",
                f"**Goal:** {improvement['goal']}\n",
                f"**Confidence:** {improvement['plan']['confidence']*100:.0f}%\n\n",
                "### Proposed Changes:\n"
            ]
            
            for i, action in enumerate(improvement['plan']['actions'], 1):
                action_type = action.get('type', 'unknown')
                if action_type == 'service':
                    response_parts.append(
                        f"{i}. **Add {action.get('label')}** ({action.get('key')})\n"
                        f"   - {action.get('rationale', 'Improves architecture')}\n"
                    )
                elif action_type == 'connection':
                    response_parts.append(
                        f"{i}. **Connect** {action.get('from')} → {action.get('to')}\n"
                        f"   - {action.get('rationale', 'Required dependency')}\n"
                    )
            
            if improvement['additional_suggestions']:
                response_parts.append("\n### Additional Suggestions:\n")
                for sugg in improvement['additional_suggestions'][:3]:
                    response_parts.append(
                        f"- **{sugg.get('suggestion', '')}**\n"
                    )
            
            return "".join(response_parts)
        
        else:
            # General query processing
            response = self.process_query(
                query=message,
                architecture=architecture,
                simulation_results=simulation_results
            )
            
            return response.response_text
    
    def record_feedback(
        self,
        architecture: Dict,
        outcome_metrics: Dict[str, float],
        feedback_score: float,
        metadata: Optional[Dict] = None
    ):
        """Record feedback for learning"""
        nodes = architecture.get('nodes', [])
        edges = architecture.get('edges', [])
        
        self.learning_engine.record_example(
            nodes=nodes,
            edges=edges,
            outcome_metrics=outcome_metrics,
            feedback_score=feedback_score,
            metadata=metadata
        )
    
    def _calculate_confidence(
        self,
        reasoning: ReasoningResult,
        predictions: Dict[str, PredictionResult],
        has_simulation: bool
    ) -> float:
        """Calculate overall confidence score"""
        
        confidence_factors = []
        
        # Reasoning confidence
        if reasoning:
            confidence_factors.append(reasoning.confidence)
        
        # Prediction confidence
        for pred in predictions.values():
            confidence_factors.append(pred.confidence)
        
        # Boost if we have simulation data
        if has_simulation:
            confidence_factors.append(0.9)
        
        if not confidence_factors:
            return 0.5
        
        return sum(confidence_factors) / len(confidence_factors)
    
    def get_status(self) -> Dict[str, Any]:
        """Get status of cognitive engines"""
        return {
            'reasoning_engine': {
                'available': True,
                'retriever_available': self.reasoning_engine.retriever is not None
            },
            'learning_engine': {
                'available': True,
                'examples_count': len(self.learning_engine.examples),
                'patterns_count': len(self.learning_engine.patterns),
                'models_trained': any(
                    m is not None for m in self.learning_engine.models.values()
                )
            },
            'planner': {
                'available': True
            }
        }


# Singleton instance
diana_core = DianaCognitiveCore()
