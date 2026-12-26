BEGIN;

-- B1 of docs/design/fokus-2-mahsulot.md (the owner, 2026-12-04): the bot's
-- free daily question. An answer from it is an ordinary tariff_usage row with
-- no period and meta.pool = 'daily_free' (the way one-time purchases are
-- written, src/rag/free-daily.js), so no new table is needed. A person's own
-- rows are found through tariff_usage_one_time_idx (subject, period IS NULL);
-- the month's total spend and the master's report read every row of the pool
-- by time - this index. Down: migrations/down/.

CREATE INDEX IF NOT EXISTS tariff_usage_daily_free_idx
    ON public.tariff_usage (ts)
 WHERE period_id IS NULL AND (meta ->> 'pool') = 'daily_free';

COMMIT;
