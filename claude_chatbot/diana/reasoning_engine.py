"""
Diana Reasoning Engine - Multi-hop reasoning over architecture knowledge graph
Uses Graph RAG for retrieval and LLM for reasoning
"""

import json
import os
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

from anthropic import Anthropic

from config.models import model_work
from logging_config import get_logger

logger = get_logger(__name__)

try:
    from graphrag.retrieval import get_vector_retriever_from_env

    GRAPHRAG_AVAILABLE = True
except ImportError:
    GRAPHRAG_AVAILABLE = False
    get_vector_retriever_from_env = None


@dataclass
class ReasoningStep:
    step_number: int
    query: str
    retrieved_context: List[str]
    reasoning: str
    confidence: float
    sources: List[str] = field(default_factory=list)


@dataclass
class ReasoningResult:
    query: str
    final_answer: str
    reasoning_chain: List[ReasoningStep]
    total_hops: int
    confidence: float
    sources: List[str]
    architecture_insights: List[Dict[str, Any]] = field(default_factory=list)


class DianaReasoningEngine:
    """
    Multi-hop reasoning engine for architecture analysis
    Combines Graph RAG retrieval with LLM reasoning
    """

    def __init__(self):
        self.client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
        self.model = model_work()

        # Initialize retriever if available
        self.retriever = None
        if GRAPHRAG_AVAILABLE and get_vector_retriever_from_env:
            try:
                self.retriever = get_vector_retriever_from_env()
            except Exception as e:
                logger.warning(f"⚠️ GraphRAG retriever unavailable: {e}")

        # Reasoning prompts
        self.decomposition_prompt = """You are an expert cloud architect analyzing a query.
Break down this query into sub-questions that need to be answered to fully address it.
Return a JSON array of sub-questions.

Query: {query}

Architecture Context:
{context}

Return JSON array of 2-4 sub-questions that will help answer the main query."""

        self.reasoning_prompt = """You are Diana, an expert cloud architecture AI assistant.
Using the retrieved context and previous reasoning steps, provide analysis.

Main Query: {main_query}
Current Sub-question: {sub_query}

Retrieved Context:
{context}

Previous Reasoning Steps:
{previous_steps}

Provide your analysis for this sub-question. Be specific and cite sources where applicable."""

        self.synthesis_prompt = """You are Diana, synthesizing the final answer from multi-hop reasoning.

Original Query: {query}

Reasoning Chain:
{reasoning_chain}

Architecture Analysis:
{architecture_analysis}

Synthesize a comprehensive final answer that:
1. Directly addresses the original query
2. Incorporates insights from all reasoning steps
3. Provides specific recommendations
4. Notes any uncertainties or areas needing more information"""

    def retrieve_context(self, query: str, k: int = 5) -> Tuple[List[str], List[str]]:
        """Retrieve relevant context from knowledge graph"""
        if not self.retriever:
            return [], []

        try:
            chunks = self.retriever.retrieve(query, top_k=k)
            contexts = []
            sources = []

            for chunk in chunks:
                text = chunk.get("text", "") if isinstance(chunk, dict) else str(chunk)
                source = (
                    chunk.get("metadata", {}).get("source", "unknown")
                    if isinstance(chunk, dict)
                    else "unknown"
                )
                contexts.append(text)
                sources.append(source)

            return contexts, sources
        except Exception as e:
            logger.info(f"Retrieval error: {e}")
            return [], []

    def decompose_query(
        self, query: str, architecture_context: Optional[Dict] = None
    ) -> List[str]:
        """Decompose complex query into sub-questions"""
        context_str = (
            json.dumps(architecture_context, indent=2)
            if architecture_context
            else "No architecture provided"
        )

        prompt = self.decomposition_prompt.format(
            query=query, context=context_str[:2000]  # Limit context size
        )

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=1000,
                messages=[{"role": "user", "content": prompt}],
            )

            # Parse JSON array from response
            text = response.content[0].text
            # Extract JSON array
            import re

            json_match = re.search(r"\[[\s\S]*\]", text)
            if json_match:
                sub_questions = json.loads(json_match.group())
                return sub_questions if isinstance(sub_questions, list) else [query]

            return [query]  # Fallback to original query

        except Exception as e:
            logger.info(f"Decomposition error: {e}")
            return [query]

    def reason_step(
        self,
        main_query: str,
        sub_query: str,
        previous_steps: List[ReasoningStep],
        architecture_context: Optional[Dict] = None,
    ) -> ReasoningStep:
        """Perform one reasoning step"""

        # Retrieve relevant context
        contexts, sources = self.retrieve_context(sub_query, k=3)

        # Add architecture context if available
        if architecture_context:
            arch_context = f"Current Architecture: {json.dumps(architecture_context, indent=2)[:1500]}"
            contexts.insert(0, arch_context)

        # Format previous steps
        prev_steps_str = (
            "\n".join(
                [
                    f"Step {s.step_number}: {s.reasoning[:200]}..."
                    for s in previous_steps
                ]
            )
            if previous_steps
            else "No previous steps"
        )

        prompt = self.reasoning_prompt.format(
            main_query=main_query,
            sub_query=sub_query,
            context=(
                "\n---\n".join(contexts[:5])
                if contexts
                else "No relevant context found"
            ),
            previous_steps=prev_steps_str,
        )

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=1500,
                messages=[{"role": "user", "content": prompt}],
            )

            reasoning = response.content[0].text

            # Estimate confidence based on context availability
            confidence = 0.9 if contexts else 0.6

            return ReasoningStep(
                step_number=len(previous_steps) + 1,
                query=sub_query,
                retrieved_context=contexts,
                reasoning=reasoning,
                confidence=confidence,
                sources=sources,
            )

        except Exception as e:
            logger.info(f"Reasoning step error: {e}")
            return ReasoningStep(
                step_number=len(previous_steps) + 1,
                query=sub_query,
                retrieved_context=[],
                reasoning=f"Error in reasoning: {str(e)}",
                confidence=0.0,
                sources=[],
            )

    def synthesize_answer(
        self,
        query: str,
        reasoning_chain: List[ReasoningStep],
        architecture_analysis: Optional[Dict] = None,
    ) -> str:
        """Synthesize final answer from reasoning chain"""

        chain_str = "\n\n".join(
            [
                f"**Step {s.step_number} - {s.query}**\n{s.reasoning}"
                for s in reasoning_chain
            ]
        )

        analysis_str = (
            json.dumps(architecture_analysis, indent=2)
            if architecture_analysis
            else "No analysis available"
        )

        prompt = self.synthesis_prompt.format(
            query=query,
            reasoning_chain=chain_str,
            architecture_analysis=analysis_str[:2000],
        )

        try:
            response = self.client.messages.create(
                model=self.model,
                max_tokens=2000,
                messages=[{"role": "user", "content": prompt}],
            )

            return response.content[0].text

        except Exception:
            # Fallback to concatenating reasoning
            return f"Based on my analysis:\n\n{chain_str}"

    def reason(
        self,
        query: str,
        architecture: Optional[Dict] = None,
        simulation_results: Optional[Dict] = None,
        max_hops: int = 3,
    ) -> ReasoningResult:
        """
        Perform multi-hop reasoning to answer a query

        Args:
            query: The main question to answer
            architecture: Current architecture nodes/edges
            simulation_results: Results from ATLAS simulation
            max_hops: Maximum reasoning steps

        Returns:
            ReasoningResult with full reasoning chain
        """

        # Combine context
        context = {}
        if architecture:
            context["architecture"] = architecture
        if simulation_results:
            context["simulation"] = simulation_results

        # Decompose query into sub-questions
        sub_questions = self.decompose_query(query, context)

        # Perform reasoning for each sub-question
        reasoning_chain: List[ReasoningStep] = []
        all_sources: List[str] = []

        for sub_q in sub_questions[:max_hops]:
            step = self.reason_step(
                main_query=query,
                sub_query=sub_q,
                previous_steps=reasoning_chain,
                architecture_context=context,
            )
            reasoning_chain.append(step)
            all_sources.extend(step.sources)

        # Synthesize final answer
        final_answer = self.synthesize_answer(
            query=query,
            reasoning_chain=reasoning_chain,
            architecture_analysis=simulation_results,
        )

        # Calculate overall confidence
        avg_confidence = (
            sum(s.confidence for s in reasoning_chain) / len(reasoning_chain)
            if reasoning_chain
            else 0.5
        )

        # Extract architecture insights
        insights = self._extract_insights(reasoning_chain, simulation_results)

        return ReasoningResult(
            query=query,
            final_answer=final_answer,
            reasoning_chain=reasoning_chain,
            total_hops=len(reasoning_chain),
            confidence=avg_confidence,
            sources=list(set(all_sources)),
            architecture_insights=insights,
        )

    def _extract_insights(
        self, reasoning_chain: List[ReasoningStep], simulation_results: Optional[Dict]
    ) -> List[Dict[str, Any]]:
        """Extract actionable insights from reasoning"""
        insights = []

        # Extract from simulation results
        if simulation_results:
            if simulation_results.get("risk", {}).get("spofs"):
                for spof in simulation_results["risk"]["spofs"][:3]:
                    insights.append(
                        {
                            "type": "risk",
                            "severity": spof.get("severity", "medium"),
                            "component": spof.get("name", "Unknown"),
                            "message": f"Single point of failure identified: {spof.get('name')}",
                            "action": f"Add redundancy for {spof.get('name')}",
                        }
                    )

            if simulation_results.get("cost", {}).get("optimization_opportunities"):
                for opt in simulation_results["cost"]["optimization_opportunities"][:3]:
                    insights.append(
                        {
                            "type": "cost",
                            "severity": "info",
                            "component": opt.get("component_name", "Unknown"),
                            "message": opt.get("recommendation", ""),
                            "action": f"Could save ${opt.get('potential_savings', 0)}/month",
                        }
                    )

        return insights

    async def reason_async(
        self,
        query: str,
        architecture: Optional[Dict] = None,
        simulation_results: Optional[Dict] = None,
        max_hops: int = 3,
    ) -> ReasoningResult:
        """Async version of reason method"""
        # For now, just wrap sync version
        # TODO: Implement true async with anthropic async client
        return self.reason(query, architecture, simulation_results, max_hops)
