'use strict';

/**
 * F2c for the editor's "So'rash" tab (2026-12-14 audit, item 3). The question goes through the ordinary answer
 * chain, POST /api/legal-chat, which is not changed here and does not hide a document's names on its own
 * (REDACT_LEGAL_CHAT is off until the owner decides). So the page asks this route first, and sends to
 * /api/legal-chat only what it returns:
 *   - the document as the server keeps it, the requisites block and signature lines withheld (one mark where they
 *     stood, as the legal check does);
 *   - the parties' names, the people who sign, the person's own words and the identifiers (passport, tax and
 *     account numbers, phones ...) replaced by [TOMON_n], [SHAXS_n], [MAXFIY_n], [PASPORT_n] ..., the same token
 *     for the same value in the document, the question and the earlier turns;
 *   - `restore`: token -> value, for the page to put the real words back in the answer. The person owns the
 *     document, so the values go back to them only; nothing is stored here.
 * No AI, no unit. EDITOR_PRIVACY=off: the document as before. REDACT_AI=off: withheld, nothing replaced.
 *
 *   POST /api/editor/docs/:id/ask/prepare { message, history: [text], hide: [words] }
 *     -> { documentText, message, history, restore: [[token, value]], count, withheld, off }
 */

const privacy = require('../privacy/crypto');
const access = require('./access');
const hideList = require('./hide-list');
const { textOf } = require('./sanitize');
const { privacyOf } = require('./analysis');
const { createMap, redact } = require('../privacy/redact');
const { WITHHELD_MARK, WITHHELD_NOTE, HIDDEN_NOTE } = require('./legal-check');

const MSG_MAX = 8000;
const HISTORY_MAX = 40;
const DOC_MAX = 200000;

const redactionOn = (env = process.env) => String(env.REDACT_AI || 'on').toLowerCase() !== 'off';

/** The texts as they may leave. Pure: no database, no network. */
function prepare({ text, message = '', history = [], hide = [], names = [], env = process.env } = {}) {
  const msg = String(message || '').slice(0, MSG_MAX);
  const hist = (Array.isArray(history) ? history : []).slice(-HISTORY_MAX).map(h => String(h == null ? '' : h).slice(0, MSG_MAX));
  const doc = String(text || '').slice(0, DOC_MAX);
  const pv = privacyOf(doc, { hide: Array.isArray(hide) ? hide : [] }, { names, env });
  if (!pv) return { documentText: doc, message: msg, history: hist, restore: [], count: 0, withheld: 0, off: true };

  // the withheld lines: one mark where a run of them stood
  const out = [];
  let withheld = 0, inRun = false;
  String(doc).split('\n').forEach((line, i) => {
    if (pv.skip && pv.skip.has(i)) { if (line.trim()) withheld += 1; if (!inRun) out.push(WITHHELD_MARK); inRun = true; return; }
    inRun = false; out.push(line);
  });
  let body = out.join('\n');

  if (!redactionOn(env)) {
    return { documentText: (withheld ? `${WITHHELD_NOTE}\n\n` : '') + body, message: msg, history: hist, restore: [], count: 0, withheld, off: false };
  }
  const map = createMap();
  const opts = { names, terms: pv.terms };
  // the document first: its parties get the first numbers, the question and the turns reuse them
  body = redact(body, map, opts);
  const m = redact(msg, map, opts);
  const h = hist.map(x => redact(x, map, opts));
  const restore = [...map.byTag.entries()];
  const notes = [withheld ? WITHHELD_NOTE : '', restore.length ? HIDDEN_NOTE : ''].filter(Boolean).join('\n');
  return { documentText: (notes ? `${notes}\n\n` : '') + body, message: m, history: h, restore, count: restore.length, withheld, off: false };
}

function mountEditorAskPrivacy(app, { pool, requireAuth, requireSameOrigin, loadName = async () => null }) {
  const off = () => String(process.env.EDITOR || '').toLowerCase() === 'off';
  app.post('/api/editor/docs/:id/ask/prepare', requireSameOrigin, requireAuth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (off()) return res.status(503).json({ error: 'unavailable' });
    try {
      const adminId = req.session.adminId;
      const row = await access.load(pool, req.params.id, adminId, 'read');
      if (!row) return res.status(404).json({ error: 'not_found' });
      const text = textOf(privacy.open(row.html, `doc_editor_documents.html:${row.id}`));
      let names = [];
      try { const n = await loadName(adminId); if (n) names = [n]; } catch (_) { names = []; }
      const b = req.body || {};
      res.json(prepare({ text, message: b.message, history: b.history, hide: hideList.merged(row, Array.isArray(b.hide) ? b.hide.slice(0, 20) : []), names }));
    } catch (e) {
      if (e && e.status) return res.status(e.status).json({ error: e.code || 'error', message: e.message });
      console.error('[EDITOR-ASK] prepare', e.message);
      res.status(500).json({ error: 'failed', message: "Savolni tayyorlab bo'lmadi — hech narsa yuborilmadi." });
    }
  });
}

module.exports = { prepare, mountEditorAskPrivacy, MSG_MAX, HISTORY_MAX };
