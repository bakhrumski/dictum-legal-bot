BEGIN;

-- F2c of docs/design/fokus-2-mahsulot.md (§6 item 4, accepted): "Maxfiy hujjat" - a per-document switch its
-- owner sets. While it is on, the editor's AI services for that document (the legal check, the norms behind
-- its findings, AI spelling) do not go to DeepSeek: the lane's next provider answers
-- (src/privacy/provider-choice.js reads the request's choice). Off by default. Down: migrations/down/.

ALTER TABLE public.doc_editor_documents
  ADD COLUMN IF NOT EXISTS confidential boolean NOT NULL DEFAULT false;

COMMIT;
