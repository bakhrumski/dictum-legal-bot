BEGIN;
DELETE FROM public.voice_command_events WHERE place = 'button';
ALTER TABLE public.voice_command_events DROP CONSTRAINT IF EXISTS voice_command_events_place_check;
ALTER TABLE public.voice_command_events ADD CONSTRAINT voice_command_events_place_check
  CHECK (place IN ('chat', 'matters', 'telegram'));
COMMIT;
