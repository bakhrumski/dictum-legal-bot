'use strict';

/**
 * One AI draft at a time per editor document (2026-12-14 audit, item 15).
 *
 * The draft card shows on an empty shared document for every co-author who
 * may write. Two of them could press "Yozish" at the same moment: both were
 * charged a draft unit and both drafts landed in the document, one after the
 * other. The editor now sends the document's id with the request; the first
 * request claims the document, a second one (another co-author, or the same
 * person in a second tab) is refused BEFORE the quota is reserved, so nothing
 * is charged and the first draft arrives in everyone's document as usual.
 *
 * The claim lives in this process (the live editor rooms are in-process too).
 * It is held while the draft is written and for a short while after a
 * successful draft, so a request sent just before the first draft reached the
 * other browser is still refused. A failed draft frees the document at once.
 * Requests without a document id (the "Hujjat tayyorlash" page, chat
 * continuation) are not affected.
 */

const access = require('../editor/access');

const HOLD_MS = 3 * 60 * 1000;   // the longest a draft is written
const AFTER_MS = 60 * 1000;       // after a draft: time for it to reach the co-authors

const MSG = {
  uz: "Bu hujjatga hozir boshqa hammuallif loyiha yozdiryapti — u tayyor bo'lgach hujjatda ko'rinadi. Birlik yechilmadi.",
  ru: 'Для этого документа проект уже пишет другой соавтор — он появится в документе, когда будет готов. Единица не списана.',
};
const lang = (req) => (String((req.get && req.get('X-Lang')) || '').toLowerCase() === 'ru' ? 'ru' : 'uz');

function createDraftClaim({ pool, now = () => Date.now() } = {}) {
  const claims = new Map(); // docId -> { adminId, until }

  function busy(docId) {
    const c = claims.get(docId);
    if (!c) return false;
    if (c.until <= now()) { claims.delete(docId); return false; }
    return true;
  }

  async function middleware(req, res, next) {
    const docId = (req.body && req.body.docId) ? String(req.body.docId) : '';
    if (!docId) return next();
    const adminId = req.session && req.session.adminId;
    try {
      // only a co-author who may write claims a document; anyone else gets "not found", as in the editor
      const doc = await access.load(pool, docId, adminId, 'write');
      if (!doc) return res.status(404).json({ error: 'NOT_FOUND', message: "Hujjat topilmadi." });
    } catch (e) {
      if (e && e.status) return res.status(e.status).json({ error: e.code, message: e.message });
      return next(e);
    }
    if (busy(docId)) return res.status(409).json({ error: 'DRAFT_BUSY', message: MSG[lang(req)] });
    const claim = { adminId, until: now() + HOLD_MS };
    claims.set(docId, claim);
    res.on('finish', () => {
      if (claims.get(docId) !== claim) return;
      if (res.statusCode >= 200 && res.statusCode < 300) claim.until = now() + AFTER_MS;
      else claims.delete(docId);
    });
    res.on('close', () => { if (!res.writableFinished && claims.get(docId) === claim) claims.delete(docId); });
    next();
  }

  return { middleware, busy, _claims: claims };
}

module.exports = { createDraftClaim, MSG, HOLD_MS, AFTER_MS };
