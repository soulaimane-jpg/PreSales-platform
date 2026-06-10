# Multi-Agent Cloud Operations

A 7-specialist agent system that turns Diana into a **Coordinator** routing
each user turn to FinOps, SRE, Network, Security, Compliance, Platform
Engineering and Solutions Architect specialists.  The system lives entirely
behind `/api/agents/*` and the new `/platform/cloud-ops` UI; **none** of the
~70 existing Diana endpoints are modified.

> Implementation tracking: `.windsurf/plans/multi-agent-cloud-ops-3d1629.md`

---

## 1. Architecture at a glance

```
user turn ─▶ Coordinator (Claude Sonnet 4, JSON router)
             │
             ├─ FinOps          (gcp.billing, gcp.monitoring, github.prs)
             ├─ SRE             (gcp.logging, gcp.monitoring, tracing*, deployments*, runbooks*)
             ├─ Network         (gcp.logging, github.repo, github.prs, dns*, iac_state*)
             ├─ Security        (gcp.iam, gcp.audit, gcp.scc, posture*, secrets*, tickets*)
             ├─ Compliance      (gcp.audit, gcp.iam, gcp.asset, internal_docs*, tickets*)
             ├─ Platform Eng.   (github.repo, github.prs, github.actions, container_orch*, internal_docs*)
             └─ Solutions Arch. (Diana's current tool loop — verbatim)
             │
             ▼
         Synthesizer (Claude) merges N replies → one attributed answer
             │
             ▼
         SSE stream to UI  (event types: route.decision, specialist.*, synthesis.*, run.*)
```

`*` = ships as deterministic mock; swap for a real connector in a small follow-up PR.

---

## 2. Where things live

| Concern                     | Path                                                |
|-----------------------------|-----------------------------------------------------|
| Agent package               | `claude_chatbot/agents/`                            |
| Coordinator                 | `claude_chatbot/agents/coordinator.py`              |
| Specialist base + adapter   | `claude_chatbot/agents/specialists/`                |
| Tool layer                  | `claude_chatbot/agents/tools/`                      |
| Prompts (versionable)       | `claude_chatbot/agents/prompts/*.md`                |
| Persistence / audit         | `claude_chatbot/agents/persistence.py`              |
| SQL migration               | `claude_chatbot/migrations/005_agents.sql`          |
| FastAPI router              | `claude_chatbot/api/agents_routes.py`               |
| Mounted in                  | `claude_chatbot/main.py`  (block right after `worldmodel_api_router`) |
| Next.js UI                  | `PiSales/app/(platform)/platform/cloud-ops/`        |
| SSE client + types          | `PiSales/lib/agents/`                               |
| Next.js proxies             | `PiSales/app/api/agents/`                           |
| Sidebar entry               | `PiSales/app/(platform)/layout.tsx` (`'cloud-ops'` section) |

---

## 3. HTTP surface

| Method | Path                                  | Purpose                                                       |
|--------|---------------------------------------|---------------------------------------------------------------|
| GET    | `/api/agents`                         | Specialist + tool catalog                                     |
| GET    | `/api/agents/integrations/catalog`    | Recommended operational provider list (real vs mock per tool) |
| POST   | `/api/agents/chat`                    | Non-streaming turn                                            |
| POST   | `/api/agents/chat/stream`             | SSE — primary UI path                                         |
| GET    | `/api/agents/runs`                    | Recent run summaries (tenant-scoped)                          |
| GET    | `/api/agents/runs/{run_id}`           | Full audit trail (route + every specialist + tool calls)      |
| POST   | `/api/agents/feedback`                | Per-run 1–5 + free text                                       |
| POST   | `/api/agents/direct/{specialist_id}`  | Bypass router (QA, legacy compat)                             |

SSE event types (canonical strings in `agents/streaming.py`):

```
route.decision          { run_id, specialists, reasoning, confidence }
clarification.requested { run_id, question }
specialist.started      { run_id, specialist_id, title }
specialist.tool         { run_id, specialist_id, tool, input, status, latency_ms, mock }
specialist.delta        { run_id, specialist_id, text }
specialist.complete     { run_id, specialist_id, text, tokens, tools_used, duration_ms }
synthesis.delta         { run_id, text }
synthesis.complete      { run_id, text, attributions }
run.complete            { run_id, total_ms, status, cost_usd, total_tokens }
run.error               { message }
```

---

## 4. Adding a new specialist

1. Add an entry to `_CATALOG` in `agents/registry.py` (id, title, capabilities, tool names).
2. Create `agents/specialists/<id>.py` — extend `LLMSpecialist`, set `id/title/description/capabilities`.
3. Write the prompt: `agents/prompts/<id>.md`.  Always end with a
   `## Recommendation` + `## Confidence` + `## Sources` block so the
   synthesizer can attribute.
4. Wire the class into `SpecialistRegistry._build_specialists` (`cls_by_id`).
5. Add the new id to `PiSales/app/(platform)/platform/cloud-ops/components/SpecialistBadge.tsx` so the UI gets a colour + icon.
6. Add a couple of routing tests in `agents/tests/test_routing.py`.

---

## 5. Adding a new tool

1. Subclass `agents.base.Tool` in `agents/tools/<name>.py`.
2. Declare `name` (dotted, e.g. `gcp.scheduler`), `description`,
   `input_schema`, `requires_integration`, `is_mock` (if mock).
3. Implement `_run(self, tenant_id, inputs)` — return a `ToolResult`
   with `status="ok"` and either a dict or `data=...`.  No raises.
4. Register the class in `agents/tools/__init__.py::_ALL_TOOL_CLASSES`.
5. Add it to whichever specialist entries in `_CATALOG` should be able
   to call it.

The base class wraps your `_run` with kill-switch (env var), timeout
(`AGENTS_TOOL_TIMEOUT_S`), structured error envelope and streaming
``specialist.tool`` events for free.

---

## 6. Env vars

```
AGENTS_ENABLED=1                          # master kill-switch
AGENTS_DEFAULT_MODEL=claude-sonnet-4-20250514
AGENTS_COORDINATOR_MODEL=…                # optional override
AGENTS_SYNTHESIZER_MODEL=…                # optional override
AGENTS_MAX_FANOUT=4
AGENTS_SPECIALIST_TIMEOUT_S=30
AGENTS_TOOL_TIMEOUT_S=10
AGENTS_MAX_TOOL_CALLS=6
AGENTS_MAX_SPECIALIST_ITERATIONS=4
AGENTS_CONFIDENCE_CLARIFY_THRESHOLD=0.4

# Per-specialist overrides (optional)
AGENTS_FINOPS_MODEL=…
AGENTS_SRE_MODEL=…
# (one per specialist id, uppercased)

# Tool kill-switches
TOOL_GCP_BILLING_ENABLED=1
TOOL_GCP_MONITORING_ENABLED=1
TOOL_GCP_LOGGING_ENABLED=1
TOOL_GCP_AUDIT_ENABLED=1
TOOL_GCP_IAM_ENABLED=1
TOOL_GCP_ASSET_ENABLED=1
TOOL_GCP_SCC_ENABLED=1
TOOL_GITHUB_ENABLED=1

# GitHub (single-tenant fallback; per-tenant via integrations table)
GITHUB_TOKEN=
GITHUB_API_BASE=https://api.github.com
```

Credentials for GCP are resolved through the same chain as the rest of the
backend (`GOOGLE_APPLICATION_CREDENTIALS` → `GCS_SERVICE_ACCOUNT_PATH` →
`mistio-account.json`).  When credentials are missing, every GCP tool
gracefully returns deterministic mock data with `mock: true` so the UI can
still demo the cross-domain flow.

---

## 7. Database

Migration `claude_chatbot/migrations/005_agents.sql` (applied automatically
at startup by `agents.persistence.apply_migrations`) creates three tables
and extends `integrations`:

| Table                       | What                                              |
|-----------------------------|---------------------------------------------------|
| `agent_runs`                | One row per Coordinator turn (decision + totals). |
| `specialist_invocations`    | One row per specialist that participated.         |
| `agent_feedback`            | Per-run 1–5 + free-text feedback.                 |
| `integrations` (extended)   | New `category` + `specialists` columns.           |

All operations are best-effort: if the DB is unavailable the run still
completes, the audit row is just lost (logged warning).

---

## 8. Testing

```
cd claude_chatbot
uv pip install --python .venv/bin/python pytest pytest-asyncio
.venv/bin/python -m pytest agents/tests/ --asyncio-mode=auto -v
```

The suite (20 tests) covers:

* registry: all 7 specialists, all 20 tools.
* tools: every tool returns a `ToolResult`, deterministic per tenant,
  kill-switch returns `not_configured`.
* router: heuristic + 7 canonical queries from `Multi-Agent-System.md`.
* coordinator: full offline run, forced-route, out-of-scope behaviour,
  streaming event sequence.

Live LLM tests are off by default (`ANTHROPIC_API_KEY` is stripped from
the env by `conftest.py`).  Set the env var inside a test body to opt in.

---

## 9. Backward compatibility

The legacy Diana endpoints (`/api/diana/chat`, `/api/diana/chat/stream`,
`/api/agent-ui/diana/run`, the marketing `/chat` endpoint, the Cognitive
Core endpoints, the presales-bot, voice and Chrome extension) are
**not** rewired — they continue to hit `CloudArchitectureAgent` directly
and emit the exact event names they always did.  The multi-agent system is
opt-in via `/api/agents/*` or by visiting `/platform/cloud-ops`.

A bridge exists for callers who want to run Diana through the coordinator:
``Coordinator.run(..., force_specialists=["solutions_architect"])`` —
the `SolutionsArchitectSpecialist` adapter delegates straight to
`CloudArchitectureAgent.process_message`.

---

## 10. UI follow-ups

The Cloud Operations **integrations tab** in `app/(platform)/platform/integrations/page.tsx`
is wired backend-side already (the catalog endpoint, the migration, the
status fields) but the dedicated UI tab is not yet rendered.  Implementing
it is a small follow-up:

* Fetch `/api/agents/integrations/catalog`.
* Group by `category`, render a card per `provider` with a "Used by …"
  pill row listing which specialist ids depend on it.
* Wire the existing GitHub OAuth and GCP service-account JSON flows for
  the real-connector providers (`real: true` in the catalog).
