'use strict';

/**
 * The document editor's AI analysis panel (D4, docs/design/hujjat-muharriri.md;
 * owner 2026-11-03). The document's analysis is the website's own (the same
 * prompt as POST /api/analyze, src/ocr/routes.js analyzeDocumentText, with
 * the editor's two fields: a risk's replacement wording and a missing clause's
 * text) and it costs what an analysis costs: analysis units by the document's
 * size, shown first and run only on `confirmed: true`, paid by the person who
 * runs it, given back when the run fails. The text is the one the server
 * keeps for the document (the page saves first), never one the page sends.
 *
 * Each risk's excerpt is looked for in the document word for word (spaces,
 * case, apostrophe and quote forms aside): found -> the page can select it and
 * offer its replacement; not found -> "joyi topilmadi", never a guess. Nothing
 * in the document changes here: the page replaces or inserts only when a
 * person accepts a proposal (and keeps a version first).
 *
 *   POST /api/editor/docs/:id/analysis/quote   { units, pages, chars, remainingAfter, fits, ... }
 *   POST /api/editor/docs/:id/analysis { confirmed: true }   run -> the result
 *   GET  /api/editor/docs/:id/analysis         the latest run (any member who can read)
 *
 * Running needs the commenter role or above (a viewer reads the result).
 *
 * F2b (2026-12-04, docs/design/fokus-2-mahsulot.md): the reading itself is src/editor/legal-check.js - the
 * document, part by part, each line under an id of ours; the model returns the id, so a finding is placed by
 * its id and its excerpt is the document's own line. No digest, no score. A part that could not be read is
 * named in `coverage`; a document not read whole is not the service - the result is shown as partial and its
 * units are released; no part read -> 502. `shape` below is the older result's shape (an excerpt the model
 * copied), kept for results stored before and for callers of analyzeDocumentText.
 *
 *   POST /api/editor/docs/:id/analysis/:aid/flag { item, comment? }   "this finding is wrong" -> answer_feedback
 *
 * F2a (2026-12-12): the norm behind a finding and its status (src/editor/norms.js) is a second, unpaid request
 * the page makes after the check - the findings are on the screen first. It runs once per analysis (stored in
 * the same sealed row, so a reload or another member reads it), for whoever may run the check.
 *
 *   POST /api/editor/docs/:id/analysis/:aid/norms   -> { norms, risks: [{ id, norm }], missing: [{ id, norm }] }
 *
 * F2c (2026-12-12, design §6 items 1-4): what does not leave for the provider (src/privacy/doc-privacy.js, no AI).
 * The requisites block and signature lines are not sent; the parties' names read from the document, and the
 * words the person adds (`hide`, at most 20), go as [TOMON_n] / [SHAXS_n] / [MAXFIY_n] and are put back in what
 * comes back (the request's redaction, src/privacy/redact.js). The quote returns the list (`privacy`) so the
 * page shows it BEFORE the price button; `sendRequisites: true` is the person's own way out when the block was
 * read wrongly. The run stores what it hid with the result, and the norms request hides the same names.
 * "Maxfiy hujjat" (doc_editor_documents.confidential, the owner's switch): the check and its norms do not go to
 * DeepSeek. EDITOR_PRIVACY=off: as before F2c.
 */

const privacy = require('../privacy/crypto');
const docPrivacy = require('../privacy/doc-privacy');
const access = require('./access');
const hideList = require('./hide-list');
const { textOf } = require('./sanitize');

const aad = id => `doc_editor_analyses.result:${id}`;
const LEVELS = new Set(['high', 'medium', 'low']);
const cut = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

/** Text for comparing: one space, no case, one apostrophe and one quote form. */
function fold(s) {
  return String(s || '')
    .normalize('NFC')
    .replace(/[‘’ʻʼ`´]/gu, '\'')
    .replace(/[«»“”„"]/gu, '"')
    .replace(/[–—]/gu, '-')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

/** Is the excerpt in the text word for word (by fold)? An excerpt shortened with "..." is not. */
function locate(text, excerpt) {
  const e = fold(excerpt);
  if (e.length < 4 || /\.\.\.|…/u.test(e)) return false;
  return fold(text).includes(e);
}

/** The model's JSON -> what the page shows; anything malformed is dropped, not guessed. */
function shape(analysis, text) {
  const a = analysis || {};
  const risks = (Array.isArray(a.riskItems) ? a.riskItems : []).slice(0, 40).map((r, i) => {
    const excerpt = cut(r && r.excerpt, 400);
    const replacement = cut(r && r.replacement, 2000);
    return {
      id: `r${i + 1}`,
      level: LEVELS.has(String(r && r.level).toLowerCase()) ? String(r.level).toLowerCase() : 'low',
      clause: cut(r && r.clause, 160),
      excerpt,
      found: locate(text, excerpt),
      issue: cut(r && r.issue, 1200),
      suggestion: cut(r && r.suggestion, 1200),
      // a replacement equal to its excerpt proposes nothing
      replacement: replacement && fold(replacement) !== fold(excerpt) ? replacement : '',
    };
  }).filter(r => r.issue || r.excerpt);
  const missing = (Array.isArray(a.missingClauses) ? a.missingClauses : []).slice(0, 20).map((m, i) => ({
    id: `m${i + 1}`,
    clause: cut(m && m.clause, 160),
    importance: String(m && m.importance).toLowerCase() === 'high' ? 'high' : 'medium',
    description: cut(m && m.description, 1200),
    text: cut(m && m.text, 3000),
  })).filter(m => m.clause || m.description);
  const compliance = (Array.isArray(a.complianceIssues) ? a.complianceIssues : []).slice(0, 20).map(c => ({
    article: cut(c && c.article, 160), issue: cut(c && c.issue, 1200), suggestion: cut(c && c.suggestion, 1200),
  })).filter(c => c.issue);
  const score = Number.isFinite(Number(a.overallScore)) ? Math.max(0, Math.min(100, Math.round(Number(a.overallScore)))) : null;
  return {
    docType: cut(a.docType, 160), summary: cut(a.summary, 1500), score,
    risks, missing, compliance,
    strengths: (Array.isArray(a.strengths) ? a.strengths : []).slice(0, 10).map(x => cut(x, 300)).filter(Boolean),
    counts: { risks: risks.length, found: risks.filter(r => r.found).length, proposals: risks.filter(r => r.found && r.replacement).length + missing.filter(m => m.text).length },
  };
}

/** The document's language by its letters (never the interface language): 'ru' | 'uz' | null when unsure. */
function docLang(text) {
  const t = String(text || '').slice(0, 20000);
  const cyr = (t.match(/[а-яё]/giu) || []).length, lat = (t.match(/[a-z]/giu) || []).length;
  if (cyr > lat) return /[ўқғҳ]/iu.test(t) ? 'uz' : 'ru';
  if (!lat) return null;
  return /\b(?:va|bilan|uchun|shartnoma|tomonlar|bo['‘’ʻ]yicha|to['‘’ʻ]g['‘’ʻ]risida)\b/iu.test(t) ? 'uz' : null;
}

const PRIVACY_ITEMS_MAX = 60;
const privacyOff = (env = process.env) => String(env.EDITOR_PRIVACY || '').toLowerCase() === 'off';
const redactionOn = (env = process.env) => String(env.REDACT_AI || 'on').toLowerCase() !== 'off';

/**
 * What of this document is withheld and hidden: { skip, terms, shown, stored } or null (EDITOR_PRIVACY=off).
 * body: { hide: [the person's own words], sendRequisites: true to send the requisites block after all };
 * names: the account holder's own name (the standing redaction hides it). No AI.
 *   shown  - the quote's `privacy`: the values that will be replaced (for the person who is about to send them)
 *   stored - kept with the result: the terms (the norms request hides the same), counts by kind, what was withheld
 */
function privacyOf(text, body = {}, { names = [], env = process.env } = {}) {
  if (privacyOff(env)) return null;
  const b = body || {};
  const redact = redactionOn(env);
  const sendAll = b.sendRequisites === true;
  const scan = docPrivacy.scan(text, { extra: redact ? b.hide : [], names, sendAll });
  const lines = String(text || '').split('\n');
  const held = [...scan.skip].sort((x, y) => x - y).map(i => lines[i].trim()).filter(Boolean);
  const short = (x) => { const t = String(x || ''); return t.length > 60 ? `${t.slice(0, 60).trim()}…` : t; };
  const requisites = scan.requisites ? {
    heading: scan.requisites.heading, lines: scan.requisites.lines + scan.signLines, sent: sendAll,
    // where the withheld lines end, in the person's own words - so a block read too far is seen before sending
    last: short(held[held.length - 1]),
  } : (scan.signLines ? { heading: '', lines: scan.signLines, sent: sendAll, last: short(held[held.length - 1]) } : null);
  const terms = redact ? scan.terms : [];
  const items = redact ? scan.items : [];
  const byKind = {};
  for (const it of items) byKind[it.kind] = (byKind[it.kind] || 0) + 1;
  const extra = terms.filter(t => t.tag === 'MAXFIY').map(t => t.value);
  return {
    skip: sendAll ? null : scan.skip,
    terms,
    shown: { redaction: redact, count: items.length, items: items.slice(0, PRIVACY_ITEMS_MAX), more: Math.max(0, items.length - PRIVACY_ITEMS_MAX), byKind, requisites, extra, extraMax: docPrivacy.EXTRA_MAX },
    stored: { redaction: redact, count: items.length, byKind, requisites, terms },
  };
}

function mountEditorAnalysis(app, { pool, requireAuth, requireSameOrigin, requireServiceConfirm, tariffModule, check, norms = null, scope = () => null, loadName = async () => null, hideText = null }) {
  if (typeof check !== 'function') throw new TypeError('mountEditorAnalysis needs deps.check (src/editor/legal-check.js)');
  const normsOff = () => typeof norms !== 'function' || String(process.env.EDITOR_NORMS || '').toLowerCase() === 'off';
  const normsRunning = new Map(); // analysis id -> the run in flight (one at a time in this process)
  const me = req => req.session.adminId;
  const off = () => String(process.env.EDITOR || '').toLowerCase() === 'off' || String(process.env.EDITOR_ANALYSIS || '').toLowerCase() === 'off';
  const guard = fn => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (off()) return res.status(503).json({ error: 'unavailable' });
    try { await fn(req, res); } catch (e) {
      if (e && e.status && !res.headersSent) return res.status(e.status).json({ error: e.code || 'error', message: e.message });
      console.error('[EDITOR-ANALYSIS]', req.method, req.path, e.message);
      if (!res.headersSent) res.status(500).json({ error: 'failed', message: "Tahlil bajarilmadi — birlik qaytarildi. Qayta urinib ko'ring." });
    }
  };
  const notFound = res => res.status(404).json({ error: 'not_found' });
  // F2c: what this request's calls hide, and whether they may go to DeepSeek - set in the usage-ledger request
  // (the redaction wrapper and tryDeepSeek read it there), before the first call
  const applyPrivacy = (terms, confidential) => {
    const st = scope();
    if (!st || !st.shared) return false;
    if (Array.isArray(terms) && terms.length) st.shared.redactTerms = terms;
    if (confidential) st.shared.noDeepseek = true;
    return true;
  };
  // what a reply carries of a stored result: the counts of what was hidden - never the words themselves (the
  // person's own words to hide are kept for the norms request, not handed to every reader of the document)
  const pub = (result) => {
    if (!result || !result.privacy) return result;
    const { terms, ...rest } = result.privacy;
    return { ...result, privacy: rest };
  };
  // the document's own words to hide (audit item 8) and the ones this page sent: the same list for everyone
  const withHide = (row, body) => ({ ...(body || {}), hide: hideList.merged(row, body && body.hide) });
  const namesOf = async (adminId) => { try { const n = await loadName(adminId); return n ? [n] : []; } catch (_) { return []; } };
  // the text the price is counted on: the lines that are sent (the withheld ones are not read); the whole text
  // when nothing would be left, so a document is never priced at nothing
  const sentText = (text, pv) => {
    if (!pv || !pv.skip || !pv.skip.size) return text;
    const kept = String(text || '').split('\n').filter((_, i) => !pv.skip.has(i)).join('\n');
    return kept.trim() ? kept : text;
  };
  // the document's text as the server keeps it (sealed at rest)
  async function docText(id, adminId, need) {
    const row = await access.load(pool, id, adminId, need);
    if (!row) return null;
    const html = privacy.open(row.html, `doc_editor_documents.html:${row.id}`);
    return { row, text: textOf(html) };
  }

  app.post('/api/editor/docs/:id/analysis/quote', requireSameOrigin, requireAuth, guard(async (req, res) => {
    const d = await docText(req.params.id, me(req), 'comment');
    if (!d) return notFound(res);
    if (!d.text.trim()) return res.status(400).json({ error: 'EMPTY_DOCUMENT', message: "Hujjat bo'sh — tahlil qilinadigan matn yo'q." });
    const pv = privacyOf(d.text, withHide(d.row, req.body), { names: await namesOf(me(req)) });
    res.json({ ...(await tariffModule.quoteDocument(me(req), { service: 'analysis', text: sentText(d.text, pv) })), privacy: pv ? pv.shown : null, confidential: d.row.confidential === true });
  }));

  app.post('/api/editor/docs/:id/analysis', requireSameOrigin, requireAuth, requireServiceConfirm, guard(async (req, res) => {
    const d = await docText(req.params.id, me(req), 'comment');
    if (!d) return notFound(res);
    if (!d.text.trim()) return res.status(400).json({ error: 'EMPTY_DOCUMENT', message: "Hujjat bo'sh — tahlil qilinadigan matn yo'q.", quotaRefunded: true });
    const pv = privacyOf(d.text, withHide(d.row, req.body), { names: await namesOf(me(req)) });
    // sized from what is sent (audit #17: the withheld requisites are not paid for) and reserved (tariffs v2);
    // refunded on any 4xx / 5xx reply
    const m = await tariffModule.meterDocument(req, res, { service: 'analysis', text: sentText(d.text, pv), endpoint: '/api/editor/analysis' });
    if (!m.allowed) return;
    // without the request's scope the names could not be hidden: nothing is sent (never a silent plain send)
    if (!applyPrivacy(pv ? pv.terms : [], d.row.confidential === true) && ((pv && pv.terms.length) || d.row.confidential === true)) {
      return res.status(503).json({ error: 'PRIVACY_UNAVAILABLE', message: "Maxfiylik qoidalarini qo'llab bo'lmadi — hujjat yuborilmadi, birlik qaytarildi.", quotaRefunded: true });
    }
    const result = await check(d.text, { adminId: me(req), langHint: docLang(d.text), skip: pv ? pv.skip : null, hidden: !!(pv && pv.shown.redaction), hideText: pv ? hideText : null });
    if (result && pv) result.privacy = { ...pv.stored, confidential: d.row.confidential === true };
    if (!result || !result.coverage || result.coverage.read === 0) {
      return res.status(502).json({ error: 'ANALYSIS_UNREADABLE', message: "AI javobini o'qib bo'lmadi — birlik qaytarildi. Qayta urinib ko'ring.", quotaRefunded: true });
    }
    // a document not read whole is not the service: the findings are shown, named as partial, and the units go back
    const partial = result.coverage.unread.length > 0;
    const refund = partial && typeof tariffModule.refundUsage === 'function' ? tariffModule.refundUsage(res, 'editor_partial_read') : {};
    result.partial = partial;
    const units = partial ? 0 : ((m.size && m.size.units) || null);
    const id = (await pool.query(
      `INSERT INTO doc_editor_analyses (document_id, created_by, units, revision, result) VALUES ($1, $2, $3, $4, '') RETURNING id, created_at`,
      [d.row.id, me(req), units, d.row.revision])).rows[0];
    await pool.query('UPDATE doc_editor_analyses SET result = $2 WHERE id = $1', [id.id, privacy.seal(JSON.stringify(result), aad(id.id))]);
    res.json({ id: id.id, createdAt: id.created_at, units, revision: d.row.revision, byMe: true, ...pub(result), ...refund });
  }));

  // F2a: the norms of the findings that name an article. Once per analysis; no unit; nothing of the page is trusted
  // (the findings are the stored ones). A failure stores nothing - the page may ask again on its next load.
  const normsReply = r => ({ norms: r.norms || null, risks: (r.risks || []).filter(x => x.norm).map(x => ({ id: x.id, norm: x.norm })), missing: (r.missing || []).filter(x => x.norm).map(x => ({ id: x.id, norm: x.norm })) });
  app.post('/api/editor/docs/:id/analysis/:aid/norms', requireSameOrigin, requireAuth, guard(async (req, res) => {
    const row = await access.load(pool, req.params.id, me(req), 'comment');
    if (!row) return notFound(res);
    const load = async () => {
      const r = (await pool.query('SELECT id, result FROM doc_editor_analyses WHERE id::text = $1 AND document_id = $2', [String(req.params.aid), row.id])).rows[0];
      if (!r) return null;
      try { return { id: r.id, result: JSON.parse(privacy.open(r.result, aad(r.id))) }; } catch (_) { return null; }
    };
    const a = await load();
    if (!a) return notFound(res);
    if (a.result.norms) return res.json(normsReply(a.result));
    // a result stored before F2b has no line ids and no `cites`: nothing to verify
    if (normsOff() || a.result.version !== 2) return res.json({ norms: null, risks: [], missing: [] });
    // F2c: the findings name the parties - the same names are hidden in this request's call
    const pvTerms = a.result.privacy && Array.isArray(a.result.privacy.terms) ? a.result.privacy.terms : [];
    if (!applyPrivacy(pvTerms, row.confidential === true) && (pvTerms.length || row.confidential === true)) {
      return res.status(503).json({ error: 'PRIVACY_UNAVAILABLE', message: "Normalarni tekshirib bo'lmadi. Topilmalar o'zgarmadi." });
    }
    if (!normsRunning.has(a.id)) {
      normsRunning.set(a.id, (async () => {
        const summary = await norms(a.result, { adminId: me(req), lang: docLang((a.result.risks || []).map(x => x.excerpt).join(' ')) || 'uz', hideText: privacyOff() ? null : hideText });
        // the result is read again before it is written: a flag or another run may have touched nothing, but the row is the truth
        const fresh = await load();
        if (!fresh) return null;
        if (fresh.result.norms) return fresh.result;
        const next = require('./norms').apply(fresh.result, summary);
        await pool.query('UPDATE doc_editor_analyses SET result = $2 WHERE id = $1', [fresh.id, privacy.seal(JSON.stringify(next), aad(fresh.id))]);
        return next;
      })().finally(() => normsRunning.delete(a.id)));
    }
    let done;
    try { done = await normsRunning.get(a.id); } catch (e) {
      console.warn('[EDITOR-ANALYSIS] norms:', e.message);
      return res.status(502).json({ error: 'NORMS_FAILED', message: "Normalarni tekshirib bo'lmadi. Topilmalar o'zgarmadi." });
    }
    if (!done) return notFound(res);
    res.json(normsReply(done));
  }));

  // "Noto'g'ri": the person who reads a finding says it is wrong. The finding is read from the stored result by
  // its id (never from what the page sends) and goes where every flagged answer goes (Boshqaruv -> Sifat).
  app.post('/api/editor/docs/:id/analysis/:aid/flag', requireSameOrigin, requireAuth, guard(async (req, res) => {
    const row = await access.load(pool, req.params.id, me(req), 'read');
    if (!row) return notFound(res);
    const r = (await pool.query('SELECT id, result FROM doc_editor_analyses WHERE id::text = $1 AND document_id = $2', [String(req.params.aid), row.id])).rows[0];
    if (!r) return notFound(res);
    let result;
    try { result = JSON.parse(privacy.open(r.result, aad(r.id))); } catch (_) { return notFound(res); }
    const item = String((req.body && req.body.item) || '');
    const risk = (result.risks || []).find(x => x.id === item), miss = (result.missing || []).find(x => x.id === item);
    if (!risk && !miss) return notFound(res);
    const question = risk ? risk.excerpt : `Yetishmaydi: ${miss.clause}`;
    const answer = risk
      ? [`Topilma (${risk.level}): ${risk.clause}`, risk.issue, risk.suggestion && `Tavsiya: ${risk.suggestion}`, risk.replacement && `Taklif: ${risk.replacement}`].filter(Boolean).join('\n')
      : [`Yetishmaydigan band: ${miss.clause}`, miss.description, miss.text && `Taklif: ${miss.text}`].filter(Boolean).join('\n');
    const out = await require('../services/answer-rating').record(pool, {
      adminId: me(req), name: req.session.fullName, kind: 'wrong', question, answer, comment: req.body && req.body.comment, source: 'editor' });
    if (!out.ok) return res.status(out.code === 'too_many' ? 429 : 400).json({ error: out.code, message: out.code === 'too_many' ? 'Bugun juda ko‘p fikr yubordingiz - ertaga davom eting.' : 'Fikrni yuborib bo‘lmadi.' });
    res.status(201).json({ ok: true });
  }));

  app.get('/api/editor/docs/:id/analysis', requireAuth, guard(async (req, res) => {
    const row = await access.load(pool, req.params.id, me(req), 'read');
    if (!row) return notFound(res);
    const r = (await pool.query(
      `SELECT a.id, a.created_at, a.units, a.revision, a.result, a.created_by, ad.full_name
         FROM doc_editor_analyses a LEFT JOIN admins ad ON ad.id = a.created_by
        WHERE a.document_id = $1 ORDER BY a.created_at DESC LIMIT 1`, [row.id])).rows[0];
    if (!r) return res.json({ none: true });
    let result;
    try { result = JSON.parse(privacy.open(r.result, aad(r.id))); } catch (_) { return res.json({ none: true }); }
    res.json({ id: r.id, createdAt: r.created_at, units: r.units, revision: r.revision, by: r.full_name || null, byMe: r.created_by === me(req), ...pub(result) });
  }));
}

module.exports = { mountEditorAnalysis, shape, locate, fold, docLang, privacyOf };
