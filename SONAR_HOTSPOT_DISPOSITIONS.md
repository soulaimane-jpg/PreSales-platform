# Sonar Hotspot Dispositions & Remediation Notes

Companion to `presales_platform_remediation_report.md`. Records what was **fixed in code** vs what is a reviewed **"Safe"** disposition to apply in the SonarQube UI (hotspots can only be marked Safe/Acknowledged there, not in code). Generated during the P2 pass.

## Summary
| Category | Count | Fixed in code | Mark Safe | Needs your decision |
|---|---|---|---|---|
| `Math.random` (S2245) | 38 | 2 | 36 | — |
| ReDoS / slow regex (S5852) | 45 | 1 | 44 | — |
| Clear-text URL (S5332) | 8 | 0 | 8 | — |
| Dockerfile (S6504/S6470) | 6 | 0 | 6 | optional `--chmod` |
| Dead-code bugs (S1763/S6638/S4158) | 7 | 0 | — | delete vs keep |

---

## Fixed in code (real changes)
- **`lib/api/response.ts:61`** — request-id now `crypto.randomUUID()` (was `Math.random`; also removed deprecated `.substr`).
- **`components/KnowledgeBank/BulkImportModal.tsx:122`** — local file id now `crypto.randomUUID()`.
- **`utils/terraformParser.ts:101`** — real ReDoS removed: `[^}]` → `[^{}]` so the leading segment and the nested-brace group can't both consume `{` (was catastrophic backtracking on uploaded `.tf`). Matching of well-formed blocks unchanged.
- **`app/(platform)/platform/rfp-analysis/page-new.tsx:358`** — regex-injection fixed: user-controlled `highlightedText` is now escaped before `new RegExp` (mirrors the already-correct `rfp-analysis/page.tsx:610`).
- **`scripts/sync-cloud-storage-pricing.py:18` / `sync-cloud-armor-pricing.py:24`** (P0) — removed hard-coded `'postgres'` password default; now required from env (fail-fast).

---

## Mark "Safe" in Sonar — with justification

### `Math.random` (36) — non-cryptographic uses
Unpredictability is not a security property here; switching to crypto adds no value.
- **Cosmetic / animation:** `components/Landing/AnimatedHero.tsx` (101–106), `components/Landing/FloatingElements.tsx` (7–11), `components/Solutions/ArchitecturePopup.tsx` (605–617, 1195–1196), `components/VoiceDiana/DianaStatus.tsx:32`, `components/DianaDesignerChat.tsx:1293`.
- **Mock/sample/demo data:** `app/(platform)/platform/documentation/page.tsx:1031`, `rfp-analysis/page.tsx:266,416`, `rfp-analysis/page-new.tsx:149`, `voice-test/page.tsx:82`, `presales-bot/page.tsx:953`, `enterprise-platform/{analytics:114, meeting-notes:121, presales-cycle:148, voice-chat:71,85}`, `design-architecture/designer/page.tsx:2180,4004,4016`.
- **Benign jitter:** `lib/security/index.ts:372` — random delay inside `constantTimeDelay()`; only needs to vary, not be unguessable.

### ReDoS / slow regex (44) — not exploitable
Sonar S5852 is conservative; these are linear or hard-delimited:
- **Strip-tags `/<[^>]*>/g`** (negated class, linear): `knowledge-bank/page.tsx:290`, `AIMatcherPanel.tsx:156`, `EntryDetailPanel.tsx:57,164`, `lib/email.ts:30`, `lib/proposal/document.ts:141`.
- **Anchored email `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`** (single optional-dot ambiguity, input length-bounded): `signup/page.tsx:92`, `org/[orgId]/page.tsx:277`, `tenants/[id]/invite/route.ts:68`, `Auth/Signup.tsx:167`.
- **Single-quantifier captures / lazy / anchored:** all `utils/terraformParser.ts` (238,248,256,264,282), `lib/proposal/validation.ts` (66–70,134), `lib/proposal/cleanup.ts` (164,167,178,224), `lib/proposal/claude.ts` (127,136,145), `lib/proposal/document.ts:158`, `calculate-intent/route.ts:110,120`, `useCalculationSync.ts:291,379`, `FormattedMessage.tsx:42`, `knowledge-bank-enhanced.ts:429`, doc-heading patterns (`documentation/page.tsx:226`, `enterprise-platform/documentation/page.tsx:96`), `extract-qa/route.ts:151`, `knowledge-bank/extract/route.ts:88`.
- **`lib/file-parsers.ts:181,204,226`** — multiline Q&A patterns are `\n`-delimited (no quantifier overlap) → linear; on uploaded text but not catastrophic.

### Clear-text URLs (8, S5332) — internal service calls
All resolve to `process.env.BACKEND_URL || 'http://backend:8000'` (dev: `localhost:8000`) — server→server calls to the Python backend over the private Docker network, never client-facing. Set `BACKEND_URL` to `https://…` in prod if the backend terminates TLS. Files: `app/api/agents/_backend.ts:17`, `app/api/architecture/{analyze,apply-recommendation,save-changes}/route.ts:7`, `app/api/chat/sessions/route.ts:7` + `[sessionId]/route.ts:7`, `app/api/rfp/analyze/route.ts:7`, `app/api/rfp/chat/route.ts:6`.

### Dockerfile (6, S6504/S6470)
- **`npm ci:28` (S6470 "ignore scripts"):** **not** changed — `bcrypt` is a native dep; on `node:alpine` (musl) it builds from source via its install script, so `--ignore-scripts` would break the image. Mitigation already present: install is from the **pinned `package-lock.json`**. → Safe.
- **COPY 70/72/73/76 (S6504 writable):** already use `--chown=nextjs:nodejs` + non-root `USER nextjs`. Optionally add `--chmod=0444`/`0555` for explicit read-only if your gate insists; otherwise Safe.

### Other dynamic regexes reviewed (not in the 45)
- `app/(platform)/platform/rfp-analysis/page.tsx:610` — already escapes input → Safe.
- `lib/services/compliance-engine.ts:229` — `new RegExp(pattern)` from internal rule list (not user input) → Safe.
- `lib/proposal/document.ts:201` — `rId` from docx rels (semi-trusted, format `rIdN`); low risk → Safe (escape if you want belt-and-suspenders).

---

## P3 code-smell sweep (this pass)
**Applied — safe, behavior-identical, verified (tsc 549→549, lint 1233→1233, no new errors):**
- `parseInt(` → `Number.parseInt(` (176) and `parseFloat(` → `Number.parseFloat(` (123) across `app/components/lib/utils/hooks`. These are the same function references — no semantic change; clears the bulk of the "Prefer `Number.parseFloat`" cluster.

**Deliberately deferred (behavior-sensitive or not mechanically fixable — do with review):**
- **`isNaN`/`isFinite` → `Number.*` (6 + 31):** NOT changed — the globals coerce their argument, `Number.*` do not; auto-fixing can silently flip logic.
- **`globalThis` (214):** replacing `window.`/`self.` is SSR-unsafe in Next.js (no `window` on the server) — needs per-site review.
- **Prefer `??` (116):** `||` → `??` changes falsy handling (`0` / `''` / `false`); apply only where semantically safe.
- **Array-index React keys (165), `<label htmlFor>` (361), read-only props (117), unused assignments (117):** not mechanically auto-fixable (need a stable id / control association / type changes / dead-code review).
- Pre-existing lint debt (1233 errors: `no-explicit-any` 840, `no-unused-vars` 315, …) is a separate cleanup, untouched here.

---

## Decisions — status
1. **`public/js/designer-canvas.js`** — ✅ **DELETED** (`git rm`); confirmed zero references. Clears **236 findings** (incl. `S4158:185` empty-collection + `:230` bitwise).
2. **Dead-code blocks (6) — recommend "Won't Fix"/Safe, NOT physical delete.** On inspection these are *wired / preserved WIP*, not throwaway dead code:
   - **`getWsEndpoint` (`ReactFlowDesignerCanvas.tsx:~1290`, S1763)** — returns `null` to disable the WS-calculator, but its full implementation is kept and it's called from 5+ sites (`ensureWebSocket`, mount effect, calculate-cost). Deleting the unreachable body removes a feature implementation.
   - **Legacy SVG canvas (`design-architecture/designer/page.tsx:~6873`, S6638)** — ~hundreds of lines in `{false && (…)}`, explicitly commented *"preserved but disabled for reference."*
   - **`{false && (<Panel>…)}` toolbar (`ReactFlowDesignerCanvas.tsx:~7651`, S6638)** + **`FloatingToolbarInner` early-`return null` (S1763)** — same intentional-disable pattern.
   → Mark **Won't Fix** in Sonar (intentional). Enabling/removing them is a product decision for the convergence effort, not a lint cleanup. Say the word if you want a specific block physically removed and I'll do it surgically.
3. **Secret rotation (external):** rotate the previously hard-coded DB password + scrub git history (`git filter-repo`/BFG) — cannot be done from code.
