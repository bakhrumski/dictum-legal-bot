BEGIN;
ALTER TABLE public.doc_editor_documents DROP COLUMN IF EXISTS hide_terms;
COMMIT;
