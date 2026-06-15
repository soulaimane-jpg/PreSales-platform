-- ============================================================================
-- 006_agent_tracing.sql — per-tool-call audit (WS0.4 tracing)
--
-- Extends the multi-agent audit trail so every individual tool call is
-- queryable across runs (cost is now persisted per specialist via the
-- existing specialist_invocations.cost_usd column; this adds the per-tool
-- granularity the eval/observability gate needs).
--
-- Idempotent: safe to run on every startup.
-- ============================================================================

CREATE TABLE IF NOT EXISTS tool_invocations (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id                   UUID NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    specialist_invocation_id UUID REFERENCES specialist_invocations (id) ON DELETE CASCADE,
    specialist_id            TEXT,
    tool                     TEXT NOT NULL,
    status                   TEXT,
    latency_ms               INTEGER,
    mock                     BOOLEAN DEFAULT FALSE,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tool_invocations_run
    ON tool_invocations (run_id);
CREATE INDEX IF NOT EXISTS ix_tool_invocations_tool
    ON tool_invocations (tool, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_tool_invocations_mock
    ON tool_invocations (mock, created_at DESC);
