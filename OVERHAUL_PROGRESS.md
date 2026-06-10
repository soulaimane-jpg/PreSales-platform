# Architecture Overhaul — Progress & Verification

Living tracker for the staged overhaul (plan `architecture-overhaul-21e4fe`).
Each phase must leave the verification gate green.

## Verification gate

```bash
bash scripts/verify.sh
```

1. **Backend** — `claude_chatbot` pytest (route-inventory contract + boot smoke + agents). 28 tests.
2. **Frontend** — route-manifest diff vs `PiSales/scripts/baseline-routes.txt` (227 routes).
3. **Frontend build** (when `node_modules` present) — `npm run type-check && npm run build`.

Regenerate baselines *only* for intentional surface changes:
- Backend: `cd claude_chatbot && .venv/bin/python -m tests.route_inventory > tests/baseline_routes.txt`
- Frontend: `cd PiSales && node scripts/route-manifest.mjs > scripts/baseline-routes.txt`

## Manual smoke checklist (running stack)

Run `docker compose up -d` then verify:

- [ ] Login → redirects to `/platform`
- [ ] Diana chat (`/api/diana/chat/stream`) streams a reply
- [ ] Designer canvas loads + saves an architecture
- [ ] RFP analysis (`/api/rfp/analyze`) returns
- [ ] Multi-agent console `/platform/cloud-ops` streams
- [ ] Calculator / dashboard render

## Baseline (captured at Phase 0)

| Surface | Count |
|---|---|
| Backend routes | 123 |
| Frontend pages | 74 |
| Frontend API handlers | 153 |
| `enterprise-platform` pages | 25 |
| `/platform` pages | 31 |

## Phase status

- [x] **Phase 0** — Baseline & safety net (route inventories, smoke + contract tests, `verify.sh`)
- [x] **Phase 1** — Dead code & cruft removal — removed: `pdf_processor.py`, `Dockerfile.bak` (x2), `PDFViewer.tsx`, `edgeTypes.tsx.bak`, `eslint-old.svg`, `page-fresh/page-spec.tsx`, `AnimatedDashboard.tsx`, `FeatureShowcase.tsx`. Gate green.
- [~] **Phase 2** — Backend: decompose `main.py` into domain routers + services *(in progress)*
    - Created `core/runtime.py` (shared singletons: `db`, `diana_core`), `catalog/` (cloud-service registries), `routers/`.
    - Extracted routers: `auth`, `organizations`, `projects` (CRUD), `chat_sessions`, `mental_model`, `diana_cognitive`, `architecture_enhancement` (templates/validate/versions/export), `conversations` (legacy conversation + architecture persistence), `uploads` (logo/icon/service-account/document + `/uploads/{folder}/{filename}` serve, owns `UPLOAD_DIR`), `cloud_inventory` (the ~375-line `/api/projects/{id}/cloud-services` GCP fetcher + its 2 helpers), `documents` (RFP + document-AI: `/api/rfp/analyze|chat`, `/api/diana/analyze-document|generate-report`).
    - Shared singletons centralized in `core/runtime.py`: `db`, **`agent`** (the Diana Claude agent, now created once here), **`agent_ui_controls`**, `diana_core`.
    - **`services/diana/` layer created** (verbatim move): `helpers.py` (16 reusable helpers — text/JSON compaction, service-key canonicalization, GraphRAG + world-model context, `_score_architecture`, `_extract_service_keys`, `_build_draft`) + `prompts.py` (`DIANA_CHAT_SYSTEM_PROMPT`). `main.py` imports them.
    - `main.py`: 6,990 → **4,298** lines (**−38.5%**). Route inventory preserved (28 tests green throughout); only the intentional `/simulation/*` removal changed the surface (123 → 119).
    - **Still in `main.py` by design** (user chose "move helpers, leave endpoints"): the 6 Diana endpoints (`/chat`, `/chat/stream`, `/api/agent-ui/diana/control|run`, `/api/diana/chat|chat/stream|generate-architecture`), the async Claude orchestrator `_build_ai_draft` (co-located with the endpoints; imports the moved helpers), and the in-memory `conversations` dict.
        - **Deferred (optional follow-up):** extract those 6 endpoints → `routers/{marketing_chat,agent_ui,diana}.py`. `_build_ai_draft` was left in place because it has irregular trailing-whitespace blank lines that make a safe verbatim `edit`-tool removal risky.
        - **Verification caveat:** the route-inventory net proves routes still exist + the module imports cleanly, but does NOT exercise Diana's runtime logic. All moves were strictly verbatim (no logic change); a live Diana smoke test is still recommended before shipping.
- [x] **Diana scope reduction** (user request: "no Ray, smart but not over-engineered") — removed the **Ray** distributed backend and the heavy **ATLAS simulation engine** entirely:
    - Deleted `simulation/` package (incl. `ray_integration.py`, `atlas_engine.py`, …) + `routers/simulation.py`; dropped the Ray/ATLAS step in `generate-architecture`.
    - Kept the Diana Cognitive Core (`diana/`) and the Claude agent.
    - Deps: `requirements-sim.txt` → `requirements-cognitive.txt` (only `xgboost`/`dowhy`/`pandas`); pyproject extra `sim` → `cognitive`; updated `Dockerfile`, `docker-compose.yml`, `BUILD.md`. Removed `ray`/`simpy`/`mesa`/`scipy`/`sympy`/`pymoo`.
    - **Intentional API change**: removed 4 routes (`POST /simulation/analyze|failure|agents`, `GET /simulation/status`) → baseline 123 → **119**.
    - **Frontend**: removed the dangling Digital Twin feature that consumed the deleted endpoint — deleted `components/Designer/DigitalTwinPanel.tsx` and its wiring in `ReactFlowDesignerCanvas.tsx`, `presales-bot/page.tsx`, and `components/Designer/index.ts` (incl. the "Analyze" buttons + unused `Zap`/`Activity` imports). No pages removed → frontend route manifest unchanged.
    - Gate green: 28 backend tests, frontend manifest unchanged, `VERIFY PASSED`. (Frontend `tsc` not run — `node_modules` absent; removals verified by grep = 0 references.)
- [ ] **Phase 3** — Backend: split `database.py`/`agent.py`, unify schema
- [ ] **Phase 4** — Frontend: consolidate to one platform (`/platform`)
- [ ] **Phase 5** — Frontend: split god components & unify data access
- [ ] **Phase 6** — Cross-cutting hygiene (config, env, docker, docs)
- [ ] **Phase 7** — Final verification
