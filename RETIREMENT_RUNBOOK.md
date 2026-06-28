# Retirement Runbook — "One Diana" (Epic I2)

The gated, reversible sequence for retiring the legacy brain (`CloudArchitectureAgent`
+ the keyword coordinator + the standalone Cognitive Core) in favour of the unified
runtime. This is the `TARGET_ARCHITECTURE.md` §12 order, made executable.

**Principles**

- **Gated** — a flag is flipped ON only after the eval gate holds parity on a *running*
  stack: `python -m evals.run_eval --check` must be green (routing, skill_discovery,
  retrieval recall@k and terraform).
- **Reversible** — every step is a single flag. Unset it to instantly restore the
  legacy path. No data migration, no irreversible deletes (until step 5, which is a
  reverted-by-commit code change already shipped).
- **One at a time** — flip one step's flag, re-run the gate, watch live metrics, then
  proceed. Never flip two steps at once.

**Single source of truth:** `claude_chatbot/runtime/retirement.py`
(`RETIREMENT_STEPS`). Driver: `scripts/retire.sh`. Invariants tested in
`claude_chatbot/tests/test_retirement.py`.

```bash
bash scripts/retire.sh          # print the plan + current flag state + run the gate
python -m runtime.retirement    # just the plan (from claude_chatbot/)
python -m runtime.retirement --json
```

All flags **default OFF**, so the live path is unchanged until they are flipped.

## The sequence

| # | Step | Flag(s) | Rollback |
|---|------|---------|----------|
| 1 | Route endpoints through `DianaRuntime` (legacy response shapes preserved) | `DIANA_UNIFIED_RUNTIME` | Unset → fall back to `CloudArchitectureAgent.process_message` |
| 2 | `load_skill` discovery + bounded subagents replace the keyword router | `DIANA_SKILLS_PROGRESSIVE` (+ `DIANA_SUBAGENTS`) | Unset → base single-shot loop / legacy routing |
| 3 | Dissolve the `solutions_architect` → `CloudArchitectureAgent` bridge (loop becomes runtime-native) | `DIANA_UNIFIED_RUNTIME` + `DIANA_SKILLS_PROGRESSIVE` | Unset → legacy design bridge serves again |
| 4 | Unify the tool registry: World Model / prediction / retrieval / discovery / terraform become **pull tools** | `DIANA_COGNITIVE_TOOLS`, `RETRIEVAL_AS_TOOL`, `DIANA_DISCOVERY_TOOLS`, `DIANA_TERRAFORM_TOOLS` | Unset → capabilities revert to auto-inject / unavailable; loop still runs |
| 5 | **Retire the standalone Cognitive Core** — `/diana/*` router + `diana_core` singleton removed; `DianaCognitiveCore` off every live path | (none — code change, **done in D5**) | Revert the D5 commit to restore the standalone core |

> Retrieval has its own sub-flags consumed at step 4 (`RETRIEVAL_HYBRID`,
> `RETRIEVAL_RERANK`, `RETRIEVAL_GOVERNANCE`, `EVAL_RETRIEVAL_LIVE`) — flip those
> against a live corpus to validate recall@k uplift before relying on `RETRIEVAL_AS_TOOL`.

## Per-step procedure

1. Confirm the gate is green: `python -m evals.run_eval --check`.
2. Flip the step's flag(s) ON in the target environment (not the repo defaults).
3. Re-run the gate + watch live answer-quality / latency / cost dashboards.
4. **Hold** at parity for the agreed soak window.
5. If a regression appears, **unset the flag** (instant rollback) and investigate.
6. Only then proceed to the next step.

After step 5, no legacy brain remains on the default path. Steps 1–4 remain
flag-reversible indefinitely; the repo keeps all flags **OFF by default** so a fresh
deploy is always on the proven legacy path until an operator opts in.
