# Full-Stack QA Review — Presales Platform

**Reviewer:** Senior QA / Quality Engineering
**Date:** 2026-06-16
**Scope:** Frontend (`PiSales/`, Next.js 15 / React 19 / TS 5), Backend (`claude_chatbot/`, FastAPI / Pydantic v2), Infra (Docker / nginx / Postgres).
**Method:** Grounded — findings backed by real tooling runs (type-check, ESLint, ruff, black, pytest) plus targeted static review.

---

## 1. Executive Summary

The system is feature-rich and functionally solid: **all 114 backend tests pass**, security fundamentals are largely correct (JWT verification with pinned algorithm, whitelisted dynamic SQL, parameterized queries, gitignored secrets, impersonation guard in middleware). However, **quality gates are effectively disabled** and code hygiene has drifted significantly.

**Headline issues:**
- Production builds **silently ignore all TypeScript and ESLint errors** (`next.config.js`), masking **485 type errors** and **564 lint problems**.
- Severe **God-file** problem: a single page is **9,759 lines**; backend `main.py` is **4,479 lines**.
- **312** `no-explicit-any` violations and **45** React hook dependency violations (real bug risk).
- No structured logging: **318** `print()` calls (backend) and **996** `console.*` calls (frontend).
- Backend not formatted/linted: **108/147** files fail `black`, **122** ruff errors.

### Tooling scorecard (Phase 0, actual results)
| Gate | Result | Status |
|------|--------|--------|
| Frontend `tsc --noEmit` | **485 errors** | FAIL (ignored in build) |
| Frontend ESLint | **564 problems** | FAIL (ignored in build) |
| Frontend `next build` | passes (errors suppressed) | MASKED |
| Backend `pytest` | **114 passed** | PASS |
| Backend `ruff check` | **122 errors** | FAIL |
| Backend `black --check` | **108/147 reformat** | FAIL |

---

## 2. Findings by Severity

### CRITICAL

**C1 — Build pipeline suppresses all type & lint errors**
`@/Users/user/Documents/presales platform/Presales-Platform/Presales-Platform/PiSales/next.config.js:52-59`
```js
eslint: { ignoreDuringBuilds: true },
typescript: { ignoreBuildErrors: true },
```
A `package.json` `type-check` script exists but nothing enforces it. Result: 485 type errors and 564 lint errors ship to production undetected. This is the root cause that allows every other code-quality issue below to accumulate.
*Fix:* Re-enable type checking in CI (keep build override only if CI gates separately), fix errors incrementally behind a CI gate, or at minimum run `type-check` + `lint` as required CI steps.

### HIGH

**H1 — 485 TypeScript errors under an otherwise strict config**
`tsconfig.json` is excellent (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitAny`) — but the errors are ignored. Hotspots: `app/` (222), `components/Designer/ReactFlowDesignerCanvas.tsx` (29), `components/KnowledgeBank/SolutionPatternModal.tsx` (14), `lib/diana/layout-utils.ts` (10). Includes missing-module errors (`elkjs`, `@anthropic-ai/sdk`) indicating dead/broken imports.

**H2 — 45 `react-hooks/exhaustive-deps` violations**
Missing effect dependencies are a leading source of stale-state/render bugs. These are real correctness risks, not style.

**H3 — God-files harm maintainability & review-ability**
- `app/(platform)/design-architecture/designer/page.tsx` — **9,759 lines**
- `components/Designer/ReactFlowDesignerCanvas.tsx` — **8,162 lines**
- `app/(marketing)/diana/designer/page.tsx` — **3,669 lines**
- `components/DianaDesignerChat.tsx` — **2,625 lines**
- Backend `main.py` — **4,479 lines**; `database.py` — **2,201 lines**
These exceed any reasonable cohesion threshold and concentrate risk.

**H4 — No structured logging**
Backend uses **318** `print()` statements (e.g. `main.py` 65, `agent.py` 56) instead of the `logging` module; frontend has **996** `console.*` calls. No log levels, no correlation, noisy in production.

**H5 — Deprecated FastAPI lifecycle**
`@/Users/user/Documents/presales platform/Presales-Platform/Presales-Platform/claude_chatbot/main.py:192` uses `@app.on_event("shutdown")` (deprecated; surfaced as a test warning). Startup/shutdown should use a `lifespan` handler.

### MEDIUM

**M1 — 312 `@typescript-eslint/no-explicit-any` violations**
Concentrated in API routes (`app/api/**`). Erodes the value of the strict TS config and hides contract bugs.

**M2 — 146 unused vars/imports (frontend) + 63 unused imports / 10 unused vars (backend ruff F401/F841)**
Dead code; signals incomplete refactors.

**M3 — Backend not auto-formatted/linted**
108/147 files fail `black`; 122 ruff errors incl. **40** f-strings without placeholders (`F541`), **6** imports-not-at-top (`E402`), **1** bare `except` (`E722`). No `[tool.ruff]`/`[tool.black]` config or enforced pre-commit despite `pre-commit` being a dev dep.

**M4 — 42 `<img>` instead of `next/image`**
Performance/LCP regression; Next.js anti-pattern flagged by `@next/next/no-img-element`.

**M5 — Duplicated JWT secret fallback literal**
`middleware.ts:23` and `auth.py:17` both hardcode `'pisales-jwt-secret-change-in-production'`. Prod is guarded (good), but the literal is duplicated across services and easy to misuse.

**M6 — In-memory rate limiting won't scale**
`middleware.ts:54-72` rate-limits per-instance in a `Map`; ineffective behind multiple instances/load balancer. A Redis limiter exists elsewhere and should back this.

### LOW

**L1 — 32 `react/no-unescaped-entities`** and **24 misc `@next/next`** lint warnings.
**L2 — Deprecated deps:** `PyPDF2` (deprecated, alongside `pypdf`), `xlsx@0.18.5` (known advisories). Consolidate.
**L3 — CORS default** falls back to localhost origins; ensure `ALLOWED_ORIGINS` is always set in non-local envs.

---

## 3. Best-Practices Scorecard (Phase 2)

| Area | Verdict | Evidence |
|------|---------|----------|
| **TS `strict` config** | Followed | `tsconfig.json` enables full strict suite |
| **TS strictness enforced** | Not followed | `next.config.js` ignores errors; 485 unresolved |
| **No `any`** | Not followed | 312 `no-explicit-any` |
| **React hooks rules** | Partial | 45 `exhaustive-deps` violations |
| **Next.js image/link best practice** | Partial | 42 `<img>`, 6 raw `<a>` to pages |
| **Component cohesion / SRP** | Not followed | multiple 2k–9.7k-line files |
| **Python PEP8 / formatting** | Not followed | 108/147 fail black; 122 ruff errors |
| **Python type hints** | Partial | `auth.py` typed well; large modules inconsistent |
| **FastAPI DI (`Depends`)** | Partial | `require_auth_user` is good; usage uneven |
| **FastAPI lifespan** | Not followed | deprecated `on_event` |
| **Structured logging** | Not followed | 318 `print` / 996 `console.*` |
| **SQL parameterization** | Followed | whitelisted columns + `%s` params (`database.py:1134-1158`) |
| **AuthN/JWT** | Followed | `jwtVerify` pins `HS256`; type checks on claims |
| **Tenant isolation / IDOR guard** | Followed | impersonation block `middleware.ts:107-116`; queries scoped by `user_email` |
| **Secret hygiene** | Followed | `.env`, `*account.json`, `*_oAuth.json` gitignored & untracked |
| **Config via env** | Partial | CORS/JWT via env; some literals remain |
| **Test coverage (backend)** | Partial | 114 tests pass; large modules under-covered |
| **Test coverage (frontend)** | Not followed | no automated frontend tests |

---

## 4. Security & Data Integrity (Phase 3)

**Positive (verified):**
- JWT verification pins algorithm (`algorithms: ['HS256']`) on both edges — prevents alg-confusion.
- Production refuses to boot without `JWT_SECRET` (`auth.py:15-16`).
- Dynamic `UPDATE` statements use an `allowed_fields` whitelist; all values parameterized — no SQL injection in reviewed builders.
- Secrets (`.env`, service-account/oauth JSON) are gitignored and **not tracked** by git.
- Middleware enforces auth on `/api` (except explicit public webhook/auth prefixes) and blocks `user_email` impersonation for non-privileged roles.
- Webhooks excluded from JWT but documented to self-verify HMAC — **verify each actually does** (follow-up).

**To validate in follow-up:**
- Confirm each public webhook (`/api/payments/webhook`, `/api/voice/*-webhook`) verifies its signature.
- Confirm backend routers re-check tenant ownership server-side (don't rely solely on Next middleware).

---

## 5. Reliability / Performance / Data Layer (Phase 4)

- **Migrations as idempotent `ALTER ... IF NOT EXISTS` at startup** (`lib/db.ts`): pragmatic but not versioned; drift risk and slow cold-starts. Consider a real migration tool / ordered files (some exist in `migrations/`).
- **`<img>` usage** (42) hurts LCP; adopt `next/image`.
- **Massive client components** (8k–9.7k lines) imply heavy bundles and render cost on the canvas; code-split.
- **External calls** (Anthropic/GCP/Neo4j): confirm timeouts/retries (follow-up read).

---

## 6. Testing & Tooling Maturity (Phase 5)

- Backend: solid suite (114 passing) across `tests/`, `agents/tests/`, `evals/tests/`; pytest-asyncio configured. Gaps: huge modules (`main.py`, `database.py`) lack focused unit coverage.
- Frontend: **no test runner configured** (no Jest/Vitest/Playwright). High-value untested surface (auth, API routes, designer).
- `pre-commit`, `ruff`, `black` are dev deps but **not enforced**; no visible CI config.

---

## 7. Infra & Build (Phase 6)

- `next.config.js` standalone output + `serverExternalPackages`/file-tracing is well thought out for Docker.
- Quality gates disabled at build time (C1) is the key infra-level risk.
- Follow-up: review `docker-compose.yml`, `Dockerfile`s (non-root user, healthchecks), nginx config.

---

## 8. Proposed Fix Backlog (for your approval)

Pick which to implement; I'll execute approved items with minimal, focused edits + tests, then re-run tooling.

**Quick wins (low risk, high signal)**
1. **B1** Add `[tool.ruff]` + run `ruff --fix` and `black` across backend (auto-fixes ~108 ruff issues + formatting). *(mechanical)*
2. **B2** Replace deprecated `on_event("shutdown")` with FastAPI `lifespan`. *(H5)*
3. **B3** Auto-fix frontend `no-unused-vars`/unused imports via `eslint --fix` + manual cleanup. *(M2)*
4. **B4** Remove broken/dead imports flagged by tsc (`elkjs`, `@anthropic-ai/sdk`) — fix or delete. *(H1 subset)*

**Hardening (med risk)**
5. **B5** Introduce structured logging (`logging` config backend; thin logger wrapper frontend), replace `print`/`console` in core paths. *(H4)*
6. **B6** Centralize JWT secret access into one shared util per service; remove duplicated literal. *(M5)*
7. **B7** Convert frontend `<img>` to `next/image` in hot paths. *(M4)*
8. **B8** Back middleware rate-limit with Redis limiter. *(M6)*

**Gating (process)**
9. **B9** Add CI to run `type-check`, `lint`, `ruff`, `black --check`, `pytest`; optionally flip `ignoreBuildErrors` off once green. *(C1)*
10. **B10** Fix the 485 TS errors incrementally (start with `lib/` + API routes), and the 45 hook-deps violations. *(H1/H2)*

**Refactors (higher effort)**
11. **B11** Decompose God-files (9.7k-line page, `main.py`) into modules/components. *(H3)*
12. **B12** Add frontend test harness (Vitest + Playwright) with smoke tests for auth + designer. *(Phase 5)*

---

## 9. Recommended Sequence

1. Approve backlog → **B1–B4** (mechanical, zero behavior change, instantly improves signal).
2. **B9** gating so regressions can't recur.
3. **B5–B8** hardening.
4. **B10–B12** incremental quality + refactors.

*This report is grounded in tooling output captured on 2026-06-16; counts may shift slightly as code changes.*
