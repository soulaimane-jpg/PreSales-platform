-- ============================================================================
-- 007_architecture_state.sql — shared per-session architecture state (WS0.1)
--
-- Backs PostgresArchitectureStateRepository so per-session architecture state
-- is shared across backend replicas instead of living on a single container's
-- filesystem (the #1 horizontal-scaling blocker).
--
-- Enabled via ARCHITECTURE_STATE_BACKEND=postgres. Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS architecture_session_state (
    session_id  TEXT PRIMARY KEY,
    state       JSONB NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_architecture_session_state_updated
    ON architecture_session_state (updated_at DESC);
