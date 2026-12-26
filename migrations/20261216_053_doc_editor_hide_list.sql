BEGIN;

-- 2026-12-14 audit, item 8: the words a document's people add to "hide from AI" (F2c) were kept in one browser,
-- so a co-author or the owner's other device sent them as written. The list is the document's now: sealed at
-- rest (src/editor/hide-list.js, AAD = its place), read by every AI service of the editor on the server.
-- NULL = no words. Down: migrations/down/.

ALTER TABLE public.doc_editor_documents
  ADD COLUMN IF NOT EXISTS hide_terms text;

COMMIT;
