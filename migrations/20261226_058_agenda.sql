BEGIN;

-- The day's plan (2026-12-26, owner: "bugun nima ishlarim bor" - hearings,
-- client meetings, whatever is due). A matter's deadlines already have a
-- date; they get a kind, a time and a "done", and a row may now belong to a
-- person alone, with no matter. What a client sees is unchanged: rows of
-- their matter marked client_visible. Down: migrations/down/.
ALTER TABLE public.matter_deadlines ALTER COLUMN matter_id DROP NOT NULL;
ALTER TABLE public.matter_deadlines ADD COLUMN IF NOT EXISTS owner_id integer REFERENCES public.admins(id) ON DELETE CASCADE;
ALTER TABLE public.matter_deadlines ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'deadline'
    CHECK (kind IN ('hearing', 'meeting', 'deadline', 'task'));
ALTER TABLE public.matter_deadlines ADD COLUMN IF NOT EXISTS at_time time;
ALTER TABLE public.matter_deadlines ADD COLUMN IF NOT EXISTS done_at timestamptz;
ALTER TABLE public.matter_deadlines DROP CONSTRAINT IF EXISTS matter_deadlines_whose;
ALTER TABLE public.matter_deadlines ADD CONSTRAINT matter_deadlines_whose CHECK (matter_id IS NOT NULL OR owner_id IS NOT NULL);
CREATE INDEX IF NOT EXISTS matter_deadlines_owner_idx ON public.matter_deadlines (owner_id, due_on) WHERE matter_id IS NULL;

-- the commands of the day's plan are counted under their own kind (codes only)
ALTER TABLE public.voice_command_events DROP CONSTRAINT IF EXISTS voice_command_events_kind_check;
ALTER TABLE public.voice_command_events ADD CONSTRAINT voice_command_events_kind_check
  CHECK (kind IN ('open', 'matter', 'context', 'blocked', 'agenda'));

COMMIT;
