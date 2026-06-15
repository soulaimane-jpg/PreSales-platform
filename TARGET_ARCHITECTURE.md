# PiSales Presales Platform — Target Architecture ("One Diana")

**Audience:** technical stakeholders · **Status:** design target for the post-convergence platform
**Companion docs:** `SYSTEM_ARCHITECTURE.md` (current default architecture), `HOW_IT_WORKS.md` (current narrative), `CONVERGENCE_PROGRESS.md` (live build status).

> This document describes where the platform is going, not where it is today. It is the design target for the *Architecture Convergence & Retrieval Upgrade*: a single Diana runtime, skill-driven context, and governed retrieval. Sections describe the converged system as the intended steady state. Items not yet built are tagged **[planned]**. The current default behaviour — two Diana "brains" behind off-by-default flags — is documented in `SYSTEM_ARCHITECTURE.md` §16.

---

## 1. Executive summary

The target platform collapses today's two Diana implementations into **one runtime** and replaces always-on, push-everything context with **skill-driven, pull-on-demand** context. The shape:

- **One Diana runtime.** A single `DianaRuntime` (raw Anthropic Messages-API loop) serves every entry point — Designer canvas, Cloud-Ops, RFP work, Q&A. The legacy `CloudArchitectureAgent` tool-loop and the multi-agent Coordinator both fold into it.
- **Skills are the unit of context.** Behaviour lives in skills. A skill bundles a prompt, a set of tools, and a reachable retrieval corpus. Diana loads skills on demand mid-turn via a `load_skill` tool — there is no separate routing call.
- **A task tree.** Diana sees four top-level skills by default — **Operations**, **Design**, **Q&A**, and **Terraform** (IaC) — and drills into sub-skills via two-step progressive disclosure.
- **State and knowledge are pulled, not pushed.** The World Model, cost/availability prediction, and retrieval are all tools the agent calls when a task needs them. Only lightweight Diana Memory stays auto-injected.
- **Retrieval is governed and hybrid.** Dense + BM25 → reciprocal-rank fusion → rerank, with contextual chunking at ingest, scoped to the active skill's corpus.

What this buys: a leaner context window per turn, a single code path to maintain, and a system where adding a capability means adding a skill — not wiring a new brain.

---

## 2. What changes from today (v1 → target)

| Concern | Today (v1, default) | Target |
|---------|---------------------|--------|
| Diana implementations | Two brains (legacy tool-loop + multi-agent Coordinator) + a Cognitive Core | One `DianaRuntime` |
| Task selection | Up-front router LLM call picks specialists | In-loop `load_skill` — the agent's own judgment, no router |
| Specialization unit | 7 specialists + 20 tools, mostly always available | Skills (prompt + tools + retrieval corpus), loaded on demand |
| Tool exposure | Broad tool set present each turn | Tools registered dynamically when their skill loads |
| Cross-domain work | Coordinator fans out to specialists in parallel | Main agent loads multiple skills in its own context; subagents only for narrow offloaded subtasks |
| World Model | Snapshot auto-injected into every turn | Tool the agent calls to inspect architecture state |
| Cost/availability prediction | `learning_engine` inside the Cognitive Core | Registered tool (`predict_cost`, `predict_availability`) |
| Multi-hop reasoning | `reasoning_engine` inside the Cognitive Core | Runtime-native (main agent decomposes, retrieves per hop, synthesizes) |
| Retrieval | Dense-only, global, always-on per turn | Governed hybrid, skill-scoped, retrieval-as-a-tool |
| Proposal writing | Generated from scratch | Fills approved `.docx` templates in place, returned as Word tracked changes |
| Infrastructure-as-code | — (no IaC generation) | Terraform skill renders the World Model to `.tf`, with validate/plan and drift detection |

Diana Memory is the one capability unchanged: it stays auto-injected for continuity.

---

## 3. System architecture

![Target system architecture: Browser → Nginx → Next.js / direct → FastAPI backend hosting DianaRuntime, the skill tree, and subagents, over PostgreSQL, Redis, Neo4j+BM25, and external providers](diagrams/system-architecture.svg)

The frontend (Next.js 15 / React 19), Nginx routing, and the data backends (PostgreSQL 16, Redis 7, Neo4j + APOC, GCS) are unchanged from v1 — see `SYSTEM_ARCHITECTURE.md` §2–3, §8–11. The change is entirely inside the backend: one runtime where there were two brains plus a Cognitive Core.

---

## 4. The unified Diana runtime

Diana runs as one component: `DianaRuntime` (`runtime/diana_runtime.py`). Every entry point resolves to a single Messages-API loop; the v1 split between the legacy `CloudArchitectureAgent` and the multi-agent Coordinator is gone, both folded in.

**Substrate: raw Anthropic Messages API, not the Claude Agent SDK.** The SDK spawns the Node Claude Code CLI as a subprocess per run, which fits poorly with a concurrent FastAPI backend and the slim container image. The Messages-API loop reuses the tool-calling logic proven in v1's `agent.py`.

**Turn lifecycle:**

1. **Assemble base context** — system prompt, Diana Memory (auto-injected), and the four top-level skill descriptions.
2. **Load skills** — Diana calls `load_skill` to enter a task mode (Operations / Design / Q&A / Terraform), then again to enter a sub-skill. Each load registers that skill's tools and opens its retrieval corpus (§5).
3. **Run the tool loop** — Claude calls the now-registered tools (including retrieval, World Model, prediction). Work that spans domains is handled by loading more than one skill into the same context — not by fanning out. The agent may spawn a subagent for a narrow, bounded subtask (§6) to keep its own context clean.
4. **Stream** — answer and (for Design) canvas actions stream back over SSE, unchanged from v1.

Per-run **budget caps** (token and dollar ceilings, graceful partial abort) bound every turn.

---

## 5. Agent Skills — the core model

The skills model is adopted from LangChain's multi-agent skills pattern: **prompt-driven specializations an agent loads on demand**, with progressive disclosure to keep the context window lean, and the three extended patterns — dynamic tool registration, hierarchical skills, and reference-aware skills. (Reference: LangChain docs, *Multi-agent → Skills*.)

### 5.1 A skill is the unit of context

Each skill (`skills/<id>/SKILL.md`) bundles three things, loaded together:

- a **prompt** (the specialization),
- a set of **tools** registered when the skill loads (dynamic tool registration), and
- a **reachable retrieval corpus** — the skill defines which knowledge the agent can search (§7).

It also references on-demand **assets** — proposal templates, the cloud-icon catalog, runbooks (reference awareness). Loading the skill makes them reachable; nothing is pulled until used.

### 5.2 The task tree

Diana sees four top-level skills by default. Loading one reveals its sub-skills (two-step progressive disclosure): the first `load_skill` opens a mode and surfaces its sub-skill descriptions + shared tools; the second registers a specific sub-skill's tools and retrieval scope.

![Skill tree: DianaRuntime exposes four modes — Operations (FinOps, SRE, Network, Security, Compliance, Platform Engineering), Design (architecture/canvas, RFP analysis, proposal generation), Q&A (knowledge-bank, web, cloud-facts), and Terraform (generate from World Model, validate & plan, drift detection) — each sub-skill registering its own tools and retrieval scope](diagrams/skill-tree.svg)

### 5.3 In-loop loading replaces the router

In v1 a separate LLM call routes each turn to specialists. In the target there is no router: the runtime exposes `load_skill` as a tool and Diana decides, mid-loop, which skill to enter based on the task. Routing becomes the agent's own judgment, recorded per turn for tracing and evals.

### 5.4 Architecture design from discovery inputs

The Architecture/canvas design sub-skill starts from real customer discovery data, not a blank canvas. Its inputs are the migration-discovery artifacts a presales engagement collects:

- **Asset inventory** exports (e.g. GCP Migration Center asset reports, `.xlsx`) — machines, specs, OS, and licensing.
- **Performance data** (`.xlsx`) — utilization, for right-sizing the target.
- **Network-dependency** exports (`.csv` / `.xlsx`) and the **derived dependency graph** (service edges, VM-to-VM pairs, connectivity degree) — what talks to what, which drives move-group / wave planning and the target topology.
- **Licensing & TCO** decks (`.pptx`) — commercial context for the design.

The `Sent to DACO/` folder is a worked example: a ~320k-row VM network-flow capture plus an EDA pass (`eda_vm_network.py`) that filters out tooling noise (patch/EDR/monitoring agents) and surfaces application-affinity clusters — MDM, PAM, IAM, EPM, ServiceNow — as candidate move-groups.

From these inputs the sub-skill draws the target architecture on the React-Flow canvas — services, clusters, connections — grounded by skill-scoped retrieval over reference architectures and the team's patterns. The drawn architecture is captured in the **World Model**, which becomes the single handoff point downstream: the proposal writer narrates it (§5.5) and the Terraform skill renders it to IaC (§5.6).

![Design-to-IaC pipeline: discovery inputs (asset inventory, performance data, network dependencies, licensing/TCO) feed the Design skill, which draws the target architecture on the canvas and captures it in the World Model; the World Model then feeds both the proposal writer and the Terraform skill](diagrams/design-pipeline.svg)

### 5.5 Proposal generation (template-fill via tracked changes)

The Proposal-generation sub-skill does not write proposals from a blank page. The team's proposals follow approved Word templates, so the sub-skill **fills an existing template in place** and returns it as a reviewable diff — the same surgical, edit-only model as a code diff.

**Templates and placeholders.** Templates are standardized as `.docx` (legacy `.doc` is migrated once with Save As; there is no runtime converter). Placeholders use a **hybrid convention**: a **yellow highlight** marks each region to fill, and the **text inside the highlight is the instruction** — e.g. a short data field (`Client name`) or a generative section (`Executive summary of the proposed solution`). Existing yellow-marked templates work as-is. A `.docx` is zipped Open XML, and a yellow highlight is just `<w:highlight w:val="yellow"/>` on a run — straightforward to detect.

**Two tools the sub-skill registers** (per the one-registry / dynamic-registration model in §6):

- **`extract_template_placeholders(path)`** — returns the ordered placeholders `{id, label, surrounding context, location}`. It detects yellow-highlighted runs and **coalesces contiguous highlighted runs into one logical placeholder** (Word fragments text across runs arbitrarily), reading the inner text as the instruction.
- **`apply_proposal_edits(path, edits[])`** — for each `{placeholder_id, new_text}`, writes the replacement as **Word tracked changes** (a `w:ins` revision for the new text, a `w:del` for the retired placeholder), **preserving the placeholder run's formatting** (it reuses the run's `rPr`, minus the highlight). The output is a review-ready `.docx`.

**Flow.** RFP analysis (the sibling sub-skill) supplies requirements and structured fields → for each placeholder the agent **generates grounded content** (skill-scoped retrieval over company boilerplate and past proposals, §7) → `apply_proposal_edits` produces the tracked-changes document → a human opens it in Word and **accepts or rejects each change**.

![Proposal fill flow: a .docx template with yellow placeholders → extract placeholders → generate content per placeholder (grounded by RFP analysis + GraphRAG) → apply edits as Word tracked changes → review and accept/reject in Word](diagrams/proposal-fill.svg)

**Implementation note [planned].** `python-docx` parses the template and exposes runs and highlight color; tracked-change revisions are inserted with raw `lxml` on the document part, since `python-docx` has no native revisions API. The inserted text drops the highlight and inherits the placeholder's formatting.

### 5.6 Terraform / IaC generation [planned]

The Terraform skill turns the Designer's output into infrastructure-as-code. Its input is the **World Model** — the entities-and-relations snapshot the Design skill produced (§5.4), exposed as an on-demand tool (§9). The skill reads that snapshot and emits Terraform, closing the loop from discovery → canvas → deployable IaC.

Sub-skills:

- **Generate from World Model** — call the World Model tool, map each entity/relation to Terraform resources and modules, and write a coherent `.tf` set (provider config, variables, resources, outputs).
- **Validate & plan** — run `terraform fmt` / `validate` / `plan` through a tool (real CLI, or mock under the §6 kill-switch/`ToolResult` contract when no backend is wired) and feed results back to the agent for correction.
- **Drift detection** — compare the World Model against existing `.tf` (or remote state) and report what diverged.

Because Terraform files are plain text, updates are surfaced as a literal **text diff** (the same edit-only review model as the proposal writer in §5.5, but native here — no Open XML machinery needed). The skill's retrieval scope is IaC-oriented: module conventions, provider docs, and the team's existing Terraform patterns.

**Linkage.** This is the natural consumer of the World-Model-as-tool decision: Design produces the architecture, the World Model captures its state, and the Terraform skill renders it as IaC — each step a skill or tool, no separate engine.

---

## 6. Tool registry and subagents

**One registry.** All tools live in a single registry; there is no separate legacy-vs-agents tool set. A tool is exposed to a turn only when the active skill registers it, so each turn carries a small, relevant tool surface instead of the full catalog.

**Tool contract (unchanged from v1).** Every tool is wrapped with an env kill-switch (`TOOL_*_ENABLED`), a timeout, and a uniform `ToolResult` envelope (`ok` / `not_configured` / `error`). Missing credentials degrade to deterministic mock data flagged `mock: true` rather than crashing — so flows stay demoable. Real tools (7 GCP + 3 GitHub) and connector/mock tools coexist behind the same contract.

**Skills reduce subagents; they do not map to them.** A cross-domain turn is handled by the main agent loading more than one skill into its own context — not by spawning an agent per domain. This is the point of the skills model: it folds the v1 Coordinator's multi-specialist fan-out back into a single context, so most turns need no subagents at all.

**Subagents are for narrow, bounded offload tasks.** The main agent spawns a subagent only to keep its own context clean while delegating a discrete piece of work — reading and analyzing code, summarizing a long conversation history, or running a retrieval and returning just the answer. A subagent does one small task and returns; it is not a domain specialist and does not carry a skill tree. Used this way, subagents are an occasional context-management tool, not the primary execution structure.

---

## 7. Governed hybrid retrieval

Retrieval is **a tool the agent calls**, scoped by the active skill. The skill defines which corpora are reachable (Design → design corpora, Operations → ops runbooks, Q&A → the knowledge bank, Terraform → IaC modules/provider docs); the agent invokes a search/retrieve tool when it needs grounding, rather than every turn pre-loading a dense-only snapshot.

The retrieval pipeline is governed and hybrid:

![Governed hybrid retrieval: a query fans into dense (Jina) and BM25, fused by RRF, reranked by ZeroEntropy into top-k chunks; ingest runs documents through contextual chunking, embedding, then Neo4j graph+vectors and a BM25 index](diagrams/retrieval-pipeline.svg)

- **Hybrid** — dense + BM25, fused with reciprocal-rank fusion.
- **Rerank** — a ZeroEntropy cross-encoder (`zerank-2`) reorders fused candidates.
- **Contextual chunking** — chunks are contextualized at ingest for better recall.
- **Skill-scoped namespaces** — the active skill bounds which corpora a query can hit.
- **Untrusted content as data** — retrieved and web content is wrapped as non-authoritative data and scanned for override patterns (injection guards, §8).
- **[planned]** ACL / PII governance on the retrieval path; recall@k wired into the eval gate against a live corpus.

---

## 8. Safety, budgets, and guards

- **Prompt-injection guards** — retrieved and web content is wrapped as non-authoritative data and scanned for override patterns before it reaches the model.
- **Per-run budget caps** — hard token and dollar ceilings per run with graceful partial abort, so a runaway turn cannot exhaust the budget.
- **Tool kill-switches and timeouts** — every tool has an env switch and a timeout; disabled or uncredentialed tools return `not_configured` or mock data, never a crash.
- **Keyless cloud credentials** — GCP creds resolve Secret Manager → Workload Identity / ADC, falling back to a local key file only when `ENV=local`.

---

## 9. Knowledge and state

| Capability | Role in target | Access pattern |
|------------|----------------|----------------|
| **GraphRAG** (Neo4j vectors + BM25) | Grounding corpus, skill-scoped | Retrieval-as-a-tool (§7) |
| **World Model** | Structured snapshot of the designed/current architecture | **Tool** — agent calls it on demand; the handoff point from Design (§5.4) to the proposal writer (§5.5) and Terraform skill (§5.6) |
| **Cost/availability prediction** | Quantitative estimates | **Tool** (`predict_cost`, `predict_availability`); keeps heuristic fallback in the slim image |
| **Diana Memory** | Per-user session continuity | **Auto-injected** — the one push-not-pull exception (lightweight, continuity-critical) |
| **Architecture session state** | Canvas state across turns | Swappable repository (filesystem default, Postgres opt-in) |

**The Cognitive Core dissolves.** Its three engines redistribute rather than persist as a layer:

- **Multi-hop reasoning** → runtime-native: the main agent decomposes a question into sub-questions and works them in its own loop, calling the retrieval tool per hop (and offloading a hop to a retrieve-and-return subagent when it wants to keep its context clean), then synthesizes.
- **Learning / prediction** (XGBoost/DoWhy) → registered tools; model artifacts stay, the interface becomes a tool.
- **Planner** → folds into the Design skill (its prompt + canvas-action tools + a plan-validate tool).

---

## 10. Data stores and deployment

Unchanged from v1. Six containers on one `app-network` bridge:

![Deployment: six containers on one app-network bridge — nginx (:8088/:8444), pisales Next.js (:3000), backend FastAPI (:8000) hosting DianaRuntime, postgres (:5432), redis (:6379), neo4j (:7474/:7687)](diagrams/deployment.svg)

PostgreSQL holds identity/tenancy/RBAC, product data, Designer architectures, presales/CRM tables, and run/tool audit (`agent_runs`, `specialist_invocations`, `tool_invocations`, `agent_feedback`). Model selection stays a single tiered source of truth (`MODEL_TIER_FAST/WORK/FRONTIER` in `config/models.py` + `PiSales/lib/ai/models.ts`). Build modes: slim (default; prediction falls back to heuristics) and cognitive (adds XGBoost/DoWhy/pandas).

---

## 11. Quality / eval gate

The eval harness (`evals/`) is the acceptance gate that lets each piece of the target flip on. It scores skill-discovery/routing parity, a recall@k retrieval scaffold, and an LLM-as-judge for answer quality, and runs as a gate in `scripts/verify.sh`. Per-tool calls and per-run cost are traced (`tool_invocations`). A change ships only when it holds parity on this gate — nothing legacy is retired until its replacement proves out.

---

## 12. Migration and compatibility

The convergence is additive and reversible. The public HTTP surface (~70 legacy endpoints + `/api/agents/*`) is preserved; each is repointed at `DianaRuntime` behind a flag, with the legacy path restorable by flipping the flag off. Output shapes are kept identical so parity is verifiable on the eval gate.

Retirement order, gated on parity proof against a running stack:

1. Route endpoints through `DianaRuntime` (flag on), keeping legacy output shapes.
2. Replace the router with `load_skill` discovery.
3. Dissolve the `solutions_architect` → `CloudArchitectureAgent` bridge into the Design skill **[planned]**.
4. Unify the tool registry and move World Model / prediction / retrieval to tools **[planned]**.
5. Retire the standalone Cognitive Core once reasoning/prediction/planning are redistributed **[planned]**.

---

## 13. File map (target)

| Concern | Path |
|---------|------|
| Unified runtime | `claude_chatbot/runtime/diana_runtime.py` |
| Budget caps | `claude_chatbot/runtime/budget.py` |
| Skills (prompt + tools + corpus) | `claude_chatbot/skills/<id>/SKILL.md`, `skills/loader.py` |
| Tool registry + tools | `claude_chatbot/agents/registry.py`, `agents/tools/`, `agents/base.py` |
| Hybrid retrieval | `claude_chatbot/graphrag/{bm25_index,fusion,hybrid_retriever,reranker,contextualizer}.py`, `retrieval.py` |
| Injection guards | `claude_chatbot/guards/injection.py` |
| Model tiers | `claude_chatbot/config/models.py`, `PiSales/lib/ai/models.ts` |
| GCP creds | `claude_chatbot/config/gcp_credentials.py` |
| Architecture state repo | `claude_chatbot/repositories/architecture_state.py` |
| World Model | `claude_chatbot/worldmodel/` |
| Proposal template-fill [planned] | Design skill: `extract_template_placeholders` / `apply_proposal_edits` tools |
| Terraform / IaC [planned] | Terraform skill: World Model → `.tf` generation, validate/plan, drift detection |
| Eval gate | `claude_chatbot/evals/`, `scripts/verify.sh` |
| Live build status | `CONVERGENCE_PROGRESS.md` |