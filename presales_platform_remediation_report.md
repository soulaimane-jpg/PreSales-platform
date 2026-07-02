# Presales Platform — Code Remediation Report (AI-Actionable)

**Scan source:** `open_findings_on_overall_code.csv` (3,700 findings) — your actual issues
**Ruleset reference:** `quality_profiles.csv` (1,950 rules, 1,587 active) — config only, **not a task list**
**Stack:** Next.js / TypeScript on GCP · **Generated:** 14 June 2026
**Companion file:** `actionable_findings.csv` — all 236 must-fix items with exact file:line

---

## ⚠️ Read this first (rules for the fixing agent)

1. **`quality_profiles.csv` contains zero findings.** It is the SonarQube rule catalog (which rules are on, their severities, across ts/js/py/plsql/docker/terraform/shell/xml/css/json). Do not create tasks from it. Every fired rule in the findings maps back to it — nothing is hidden there.
2. **"Remove Terraform" = delete ONE file: `public/main.tf`.** Do **NOT** touch `components/TerraformIDE.tsx`, `utils/terraformParser.ts`, or any other `*.ts`/`*.tsx` with "terraform" in the name — those are **product features** (an in-app Terraform IDE/parser), not infrastructure. Deleting them breaks the app.
3. **Fix in the priority order below.** P0 first (security), then P1 (bugs), then P2 (hotspot review), then P3 (smells, mostly automated). Don't start with the 3,457 smells — they're noise relative to the rest.
4. **Never auto-"fix" a security hotspot by suppressing it.** Hotspots require a human judgment call (see P2).
5. **Work file-by-file using `actionable_findings.csv`** — it's sorted so you can open each file once and resolve all its issues together.

---

## Verdict at a glance (after removing `public/main.tf`)

| Type | Count | Action |
|---|---|---|
| Vulnerability | 4 | Fix before next deploy |
| Bug | 135 | Real defects — fix |
| Security Hotspot | 97 | Human review (4 HIGH, 86 MEDIUM, 7 LOW) |
| Code Smell | 3,457 | Batch cleanup, mostly auto-fixable |
| **Total** | **3,693** | |

Removing `public/main.tf` cleared all 3 BLOCKERs, the SQL-TLS vuln, and both project-wide-SSH-key vulns. The remaining items are the real work.

---

## P0 — Security, fix before shipping (10 items)

### Hard-coded credentials — most serious (VULNERABILITY + HIGH hotspot)
- `scripts/sync-cloud-storage-pricing.py:18`
- `scripts/sync-cloud-armor-pricing.py:24`

**Fix:** remove the literal secret → read from env var / GCP Secret Manager → **rotate the exposed secret now** (assume it's compromised) → if ever committed, scrub history with `git filter-repo` or BFG.

### Dockerfile (1 vuln + 4 HIGH hotspots)
- `Dockerfile:28` — package-manager scripts run on install → add `--ignore-scripts`
- `Dockerfile:70, 72, 73, 76` — copied resources are writable → set read-only / correct ownership (`COPY --chown=` + non-root user)

### Supply chain (1 vuln)
- `package.json` (no line) — lock file not committed → commit `package-lock.json` / `pnpm-lock.yaml` so builds are pinned

### Remove infrastructure file
- `public/main.tf` → `git rm public/main.tf` (clears the 7 Terraform findings). Re-enforce its controls — no public access, TLS on Cloud SQL, no project-wide SSH keys — wherever you now manage GCP. A `.tf` under `public/` may have been web-servable; verify it never leaked before deleting.

---

## P1 — Bugs (135). Highest-impact subset first.

### 14 HIGH reliability-impact bugs — do these first
12 are `sort()`/`toSorted()` with no compare function (numbers sort as strings: 1, 10, 2…). Fix by adding `(a, b) => a - b`:
- `components/Architecture/EnhancedArchitectureCanvas.tsx:298, 299`
- `components/ArchitectureCanvas.tsx:885, 886`
- `app/(marketing)/diana/designer/page.tsx:1126, 1127, 2372`
- `app/(platform)/design-architecture/designer/page.tsx:1491, 1492`
- `lib/gcp-services.ts:572`
- `components/Calculator/ComputeEngineCalculator.tsx:162`
- `scripts/route-manifest.mjs:66`

2 are bitwise truncation (`| 0` / `>> 0` on values that can exceed 32-bit) → use `Math.trunc()` / `Math.floor()`:
- `public/js/designer-canvas.js:230`
- `components/Designer/CanvasCollaboration.tsx:61`

### Remaining bug patterns (see CSV for every line)
| Rule | Count | Fix |
|---|---|---|
| Mouse events need keyboard equivalents | 73 | add `onKeyDown`/`onKeyUp` or use `<button>` semantics (a11y) |
| Duplicate member names in object/class | 37 | **real logic bug** — 2nd key silently wins; review each |
| `sort()` w/o compare function | 12 | `(a,b)=>a-b` (the 12 above) |
| Unreachable code | 4 | remove dead code / fix early return |
| Identical conditional branches | 4 | collapse or fix the intended difference |
| Binary expr always same value | 2 | review logic |
| Other (3) | 3 | bound identifiers, empty-collection access, no-op statement |

---

## P2 — Security hotspots to review (97; needs a decision, not a blind fix)

- **Slow regex / ReDoS (45, MEDIUM)** — backtracking-prone patterns on user input can hang the server. Audit each: simplify the regex or cap input length. Concentrated in the designer/canvas files.
- **`Math.random()` in sensitive spots (38, MEDIUM)** — if any output is a token, ID, key, or anything that must be unguessable → `crypto.randomUUID()` / `crypto.getRandomValues()`. If purely cosmetic (animation jitter) → mark **Safe** in Sonar with a comment.
- **Permissions (5) + encrypt-data (8 LOW) + traceability (1 LOW)** — quick manual review.

---

## P3 — Code smells (3,457). Automate the bulk.

Run `eslint --fix` and a Sonar-aligned config; most clear automatically. Group remaining PRs by rule.

| Rule | Count | Effort |
|---|---|---|
| Labels missing associated control | 361 | a11y — `<label htmlFor>` |
| Nested ternary operators | 323 | manual — if/early-return |
| Prefer `Number.parseFloat` etc. | 307 | auto |
| Prefer `globalThis` | 214 | auto |
| Array index as React key | 165 | use stable id |
| **Cognitive complexity too high** | 141 | **manual — split functions** |
| Unnecessary decimal points | 131 | auto |
| Props should be read-only | 117 | auto |
| Unused assignments | 117 | auto |
| Prefer `??` | 116 | auto |
| Unnecessary imports | 114 | auto |
| Prefer `replaceAll()` | 113 | auto |

Real attention items: **cognitive complexity (141)** and **deeply nested functions (83)**.

---

## Where the debt concentrates

| File | Total findings | Actionable (vuln/bug/hotspot) |
|---|---|---|
| `components/Designer/ReactFlowDesignerCanvas.tsx` | 448 | 62 |
| `public/js/designer-canvas.js` | 236 | — |
| `app/(platform)/design-architecture/designer/page.tsx` | 230 | 12 |
| `app/(marketing)/diana/designer/page.tsx` | 101 | 4 |
| `lib/costingEngine.ts` | 79 | — |

`public/js/designer-canvas.js` looks like an **older vanilla-JS twin** of the React canvas. If it's dead code, deleting it clears 236 findings at once — confirm it isn't imported anywhere first.

---

## Execution plan

1. **Day 1:** P0 — rotate + relocate the two secrets, fix Dockerfile, commit lockfile, `git rm public/main.tf`, delete `designer-canvas.js` if dead.
2. **Days 2–4:** the 14 HIGH bugs → remaining 135 bugs → 4 HIGH hotspots → ReDoS/PRNG review.
3. **Ongoing:** `eslint --fix` sweep for auto smells → chip at cognitive complexity per-PR → add a Sonar quality gate so new code stays clean.

> Use `actionable_findings.csv` as the worklist for steps 1–2 (236 rows, exact file:line, sorted by type then file).
