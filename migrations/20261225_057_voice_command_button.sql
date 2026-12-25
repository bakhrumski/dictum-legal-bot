BEGIN;

-- Voice agent, PR 2: the "Buyruq" button of every page is a place of its own
-- in the weekly counts (codes only, src/voice/command-events.js). Only the
-- list of allowed places changes. Down: migrations/down/.
ALTER TABLE public.voice_command_events DROP CONSTRAINT IF EXISTS voice_command_events_place_check;
ALTER TABLE public.voice_command_events ADD CONSTRAINT voice_command_events_place_check
  CHECK (place IN ('chat', 'matters', 'telegram', 'button'));

COMMIT;
