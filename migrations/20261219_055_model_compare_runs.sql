BEGIN;

-- The master's model comparison (src/services/model-compare.js, 2026-12-19): the report is saved
-- after every step, so a server restart (the first run stopped at 10 of 77 with a 502) loses
-- nothing and the run can go on from the next step. Synthetic questions and contracts only:
-- no client data. Down: migrations/down/.
CREATE TABLE IF NOT EXISTS public.model_compare_runs (
    id         bigserial   PRIMARY KEY,
    started_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    status     text        NOT NULL DEFAULT 'running',
    report     jsonb       NOT NULL
);

-- Server-side only.
ALTER TABLE public.model_compare_runs ENABLE ROW LEVEL SECURITY;

COMMIT;
