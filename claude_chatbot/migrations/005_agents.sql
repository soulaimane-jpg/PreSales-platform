-- ============================================================================
-- 005_agents.sql — Multi-Agent Cloud Operations schema additions
--
-- Adds the audit-trail tables for the multi-agent system and extends the
-- existing ``integrations`` table with the ``category`` + ``specialists``
-- columns the new Cloud Ops integrations tab depends on.
--
-- This migration is *idempotent* and safe to run on every startup: all
-- new objects use ``IF NOT EXISTS`` guards; new columns are only added
-- when missing.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- agent_runs: one row per Coordinator turn.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id       TEXT NOT NULL,
    user_email      TEXT NOT NULL,
    conversation_id TEXT,
    message         TEXT NOT NULL,
    route_decision  JSONB NOT NULL,
    synthesized_text TEXT,
    total_ms        INTEGER,
    total_cost_usd  NUMERIC(10, 6),
    total_tokens    JSONB,
    status          TEXT NOT NULL DEFAULT 'running',
    error_message   TEXT,
    metadata        JSONB DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS ix_agent_runs_tenant_user
    ON agent_runs (tenant_id, user_email, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_agent_runs_status
    ON agent_runs (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- specialist_invocations: one row per specialist invoked in a run.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS specialist_invocations (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id        UUID NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    specialist_id TEXT NOT NULL,
    started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at  TIMESTAMPTZ,
    status        TEXT NOT NULL DEFAULT 'running',
    response      TEXT,
    tools_used    JSONB DEFAULT '[]'::jsonb,
    tokens        JSONB DEFAULT '{}'::jsonb,
    cost_usd      NUMERIC(10, 6),
    duration_ms   INTEGER,
    error_message TEXT
);

CREATE INDEX IF NOT EXISTS ix_specialist_invocations_run
    ON specialist_invocations (run_id);
CREATE INDEX IF NOT EXISTS ix_specialist_invocations_specialist
    ON specialist_invocations (specialist_id, started_at DESC);

-- ----------------------------------------------------------------------------
-- agent_feedback: one row per /api/agents/feedback call.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS agent_feedback (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id       UUID NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    user_email   TEXT NOT NULL,
    rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment      TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_agent_feedback_run ON agent_feedback (run_id);

-- ----------------------------------------------------------------------------
-- integrations: extend with category + specialists for the new tab.
-- We *only* alter if the integrations table already exists.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_name = 'integrations'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'integrations' AND column_name = 'category'
        ) THEN
            ALTER TABLE integrations
                ADD COLUMN category TEXT NOT NULL DEFAULT 'document';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'integrations' AND column_name = 'specialists'
        ) THEN
            ALTER TABLE integrations
                ADD COLUMN specialists TEXT[] DEFAULT ARRAY[]::TEXT[];
        END IF;
    END IF;
END
$$;
