BEGIN;
DELETE FROM public.voice_command_events WHERE kind = 'agenda';
ALTER TABLE public.voice_command_events DROP CONSTRAINT IF EXISTS voice_command_events_kind_check;
ALTER TABLE public.voice_command_events ADD CONSTRAINT voice_command_events_kind_check
  CHECK (kind IN ('open', 'matter', 'context', 'blocked'));
DROP INDEX IF EXISTS public.matter_deadlines_owner_idx;
ALTER TABLE public.matter_deadlines DROP CONSTRAINT IF EXISTS matter_deadlines_whose;
DELETE FROM public.matter_deadlines WHERE matter_id IS NULL;
ALTER TABLE public.matter_deadlines DROP COLUMN IF EXISTS done_at;
ALTER TABLE public.matter_deadlines DROP COLUMN IF EXISTS at_time;
ALTER TABLE public.matter_deadlines DROP COLUMN IF EXISTS kind;
ALTER TABLE public.matter_deadlines DROP COLUMN IF EXISTS owner_id;
ALTER TABLE public.matter_deadlines ALTER COLUMN matter_id SET NOT NULL;
COMMIT;
