# PiSales — Build Guide

This document explains the slim-by-default Docker build, what was removed, and
how to opt back in to the heavy ML / Simulation features when needed.

---

## TL;DR

```bash
# Full stack — slim images (default)
docker compose build
docker compose up -d

# Build the backend WITH the Diana Cognitive Core ML extras (XGBoost / DoWhy)
BUILD_EXTRAS=cognitive docker compose build backend
docker compose up -d
```

Expected build times (cold) on a developer laptop:

| Image                   | Before     | Slim default | + cognitive extras |
|-------------------------|------------|--------------|--------------------|
| `pisales-backend`       | 8–10 min   | ~60–90 s     | ~2–3 min            |
| `pisales-platform`      | 4–6 min    | ~90 s        | —                  |
| Backend image size      | ~3–4 GB    | ~350 MB      | ~900 MB            |
| Frontend image size     | ~700 MB+   | ~150 MB      | —                  |

---

## What changed

### 1. Source cleanup (deleted, zero references)

| Path                                                                       | Reason                          |
|----------------------------------------------------------------------------|---------------------------------|
| `PiSales/app/(platform)/design-architecture/designer/page-old.tsx`         | Legacy (8,634 lines), unused    |
| `PiSales/app/(platform)/platform/rfp-analysis/page-old.tsx`                | Legacy (931 lines), unused      |
| `PiSales/components/Designer/DianaCalculatorAssistant.tsx`                 | Defined but never imported      |
| `PiSales/public/Images-insights/`                                          | 8.2 MB of unreferenced PNGs     |
| `PiSales/public/Reports/`                                                  | 680 KB unreferenced docx/png    |
| `claude_chatbot/diagnose.py`                                               | Standalone diag script, unused  |
| `claude_chatbot/tools/diana_learning_system.py`                            | Orphaned, replaced by `diana/`  |
| `claude_chatbot/rag_system.py`                                             | Thin wrapper, no callers        |
| `claude_chatbot/uploads/{icons,logos,service_accounts}/`                   | Empty placeholder dirs          |
| `claude_chatbot/database/`                                                 | Empty placeholder dir           |

### 2. Backend Python deps — removed

The original `requirements.txt` had **187 packages**, many unused. The new slim
list keeps only what is actually imported (verified via static `grep`):

Removed (zero source imports):
`chromadb`, `chromadb-rust-bindings`, `onnxruntime` (~120 MB),
`kubernetes` (36 MB),
`langchain` / `langchain-classic` / `langchain-community` / `langchain-anthropic`
/ `langgraph*` / `langsmith` (~80 MB; we only need `langchain-text-splitters`),
`mcp`, `voyageai`, `flask`, `openai`, `prophet`, `pgmpy`, `cvxpy`,
`diagrams` + `graphviz` (system + python),
`tiktoken`, `sse-starlette`, `sqlalchemy`, `tenacity`, `orjson`,
`opentelemetry-*`, `pre-commit`, `virtualenv`, `build`, `nodeenv`,
`google-cloud-resource-manager`, `google-cloud-compute`, `google-cloud-bigquery`,
plus all transitive `nvidia-*-cu12` wheels (~1.5 GB on linux/amd64) that were
being pulled by `xgboost`, `ray`, and `onnxruntime`.

Kept (in `requirements.txt`): the FastAPI runtime, Anthropic SDK, Postgres /
Redis / Neo4j drivers, GraphRAG dependencies, file processors, and only the
GCP SDKs that are actually imported.

### 3. Backend Python deps — optional `cognitive` extras

The Diana Cognitive Core ML libs are available behind the
`BUILD_EXTRAS=cognitive` build-arg (`requirements-cognitive.txt` /
`pyproject.toml [project.optional-dependencies] cognitive`):

`xgboost`, `dowhy`, `pandas`.

> The heavy ATLAS simulation engine and its Ray distributed backend
> (`ray[default]`, `simpy`, `mesa`, `scipy`, `sympy`, `pymoo`) were removed
> during the architecture overhaul.

The code already gracefully degrades when these are missing (every ML import is
guarded with `try/except ImportError` in `diana/learning_engine.py`). Because
`numpy` is a base dependency, the Diana Cognitive Core loads on the slim image
too — so the `/diana/{query,plan,improve,feedback,status}` endpoints work in
both builds; the `cognitive` extras only upgrade the learning engine's
predictions from heuristics to XGBoost/DoWhy models.

Every other Diana feature works exactly as before:

- `POST /api/diana/chat` and `/api/diana/chat/stream` (SSE)
- `POST /api/diana/generate-architecture`
- `POST /api/agent-ui/diana/run` + `/control` (designer agent-UI)
- `POST /api/architecture/analyze` + `/apply-recommendation`
- `POST /api/diana/analyze-document`, `/api/diana/generate-report`
- All `/api/graphrag/*`, `/api/worldmodel/*`
- All `/api/voice/*`

### 4. Build context (`.dockerignore`)

- `claude_chatbot/.dockerignore` — new file. Excludes `.venv/` (~1 GB),
  `__pycache__/`, lockfiles, RAG data, uploads, logs, secrets, the `.git`
  directory and tests.
- `PiSales/.dockerignore` — replaced. Now excludes `node_modules`, `.next`,
  `testsprite_tests`, `mistio-account.json`, the deleted public assets,
  migration scripts (run separately), and sibling repos.

### 5. Backend `Dockerfile`

- Multi-stage (`builder` + `runtime`). `gcc`/`build-essential`/`libpq-dev`
  only live in the builder; runtime ships only `libpq5`.
- BuildKit cache mounts (`--mount=type=cache,target=/root/.cache/uv`) make
  warm rebuilds reuse the previous wheel cache.
- `BUILD_EXTRAS` build-arg switches between slim and `cognitive`.
- Non-root `app` user.
- No more `curl` in the runtime image; healthcheck is pure Python.
- Only the source files actually needed at runtime are copied (`*.py`,
  `graphrag/`, `worldmodel/`, `diana/`, `tools/`, `core/`, `routers/`,
  `catalog/`, the SQL/YAML schemas, and `docker-entrypoint.sh`).
- Pinned to `python:3.11.10-slim-bookworm` for reproducibility.

### 6. Frontend `Dockerfile`

- Multi-stage (`deps` + `builder` + `runner`).
- BuildKit cache mounts for `/root/.npm` (npm cache) and `/app/.next/cache`
  (Next incremental cache).
- Pinned to `node:20.18-alpine`.
- **The runner image no longer copies the full `node_modules`.** Next.js
  `output: 'standalone'` already produces a self-contained server with the
  minimal traced dependencies. To make sure dynamic `require()` calls for
  externals like `redis`, `pg`, `@google-cloud/storage`, `bcrypt`,
  `nodemailer`, etc. are still available, `next.config.js` now lists them in
  both `serverExternalPackages` and `outputFileTracingIncludes` so they end
  up inside `.next/standalone/node_modules`.

### 7. `docker-compose.yml`

- Each service now has an explicit `image: ...` tag for `cache_from` to work.
- The backend service exposes the `BUILD_EXTRAS` arg so you can opt into the
  cognitive extras with `BUILD_EXTRAS=cognitive docker compose build backend`.

---

## Verification matrix

After `docker compose up -d`, verify each surface still works:

```bash
# Health
curl -fsS http://localhost:3000           # frontend (Next.js)
curl -fsS http://localhost:8000/health    # backend
curl -fsS http://localhost:8000/diana/status  # available=false on slim build

# Diana chat (slim works)
curl -fsS -X POST http://localhost:8000/api/diana/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"hi","user_email":"so.zarria@gmail.com"}'

# Sim endpoint (slim returns 503; +sim returns a payload)
curl -i -X POST http://localhost:8000/simulation/analyze \
  -H 'Content-Type: application/json' \
  -d '{"nodes":[],"edges":[]}'
```

---

## Rolling back

The old Dockerfiles are kept as `Dockerfile.bak` in both `PiSales/` and
`claude_chatbot/`. If anything misbehaves:

```bash
cd PiSales        && mv Dockerfile.bak Dockerfile && cd ..
cd claude_chatbot && mv Dockerfile.bak Dockerfile && cd ..
docker compose build --no-cache
```

Likewise, deleted source files are recoverable from git:

```bash
git checkout HEAD~1 -- PiSales/app/.../page-old.tsx  # etc.
```

---

## Multi-Agent Cloud Operations

The new 7-specialist multi-agent system mounts itself onto the backend at
startup under `/api/agents/*` (see `AGENTS.md` for the full design).  It
ships **without** affecting the slim image: the only new Python deps are
the optional `google-cloud-monitoring`, `google-cloud-logging` and
`google-cloud-securitycenter` SDKs — currently lazy-imported inside the
respective tool modules so missing deps degrade to deterministic mocks
instead of breaking startup.

Important env vars (full list in `AGENTS.md`):

```
AGENTS_ENABLED=1                          # master kill-switch
AGENTS_DEFAULT_MODEL=claude-sonnet-4-20250514
AGENTS_MAX_FANOUT=4
AGENTS_SPECIALIST_TIMEOUT_S=30
AGENTS_TOOL_TIMEOUT_S=10
AGENTS_MAX_TOOL_CALLS=6
GITHUB_TOKEN=...                          # optional, single-tenant fallback
```

Audit-trail tables (`agent_runs`, `specialist_invocations`,
`agent_feedback`) are created automatically at startup by
`agents.persistence.apply_migrations()`; the legacy `integrations` table
gets two new columns (`category`, `specialists`).

Run the agent suite:
```bash
cd claude_chatbot
uv pip install --python .venv/bin/python pytest pytest-asyncio
.venv/bin/python -m pytest agents/tests/ --asyncio-mode=auto -v
```

UI lives at `/platform/cloud-ops` (new sidebar entry "Cloud Operations").
The legacy `/api/diana/*` endpoints and the Designer agent-UI are
**unchanged** — the multi-agent system is a strict addition.

---

## Future work (not yet done)

- Move SMTP / OAuth / Recall secrets out of `docker-compose.yml` into `.env`
  / a Docker secret — currently still hard-coded.
- Switch `docker-entrypoint.sh` from `uvicorn ... --reload` (dev mode) to a
  proper production launch (`uvicorn --workers N` or `gunicorn -k uvicorn.workers.UvicornWorker`).
- Consider migrating the Chrome extension out of this monorepo to its own
  repo so it never enters the Docker build context.
