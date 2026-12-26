BEGIN;

-- The master's security audit with GPT-6.3 Astra (src/services/security-audit.js, 2026-12-22):
-- the report is saved after every call, so a server restart loses nothing and the run can go
-- on from the next call. It holds findings about the platform's own source code only: no
-- client data. Read through master-only routes. Down: migrations/down/.
CREATE TABLE IF NOT EXISTS public.security_audit_runs (
    id         bigserial   PRIMARY KEY,
    started_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    status     text        NOT NULL DEFAULT 'running',
    report     jsonb       NOT NULL
);

-- Server-side only.
ALTER TABLE public.security_audit_runs ENABLE ROW LEVEL SECURITY;

COMMIT;
