'use strict';

/**
 * A document's own "hide from AI" words (2026-12-14 audit, item 8; migration 053). They were kept in one browser
 * (localStorage), so a co-author, or the owner on another device, sent the same document with those words as
 * written. Now the list is kept with the document, sealed at rest with its place as AAD, and the server adds it
 * to every AI request of the editor (the check and its quote, AI spelling, the side chat) - whatever the page sends.
 *
 * Who changes it: anyone who may run the AI services (a commenter and up) may add a word - more is hidden, never
 * less; taking a word off is the owner's, as the "Maxfiy hujjat" switch is.
 */

const privacy = require('../privacy/crypto');
const { extraTerms, EXTRA_MAX } = require('../privacy/doc-privacy');

const aad = id => `doc_editor_documents.hide_terms:${id}`;

/** The words as they are kept: trimmed, without quote marks, 2-80 characters, at most EXTRA_MAX, each once. */
const clean = (list) => extraTerms(list).map(t => t.value);

/** The document row's own list ([] when none or unreadable - never a reason to send less hidden). */
function listOf(row) {
  if (!row || !row.hide_terms) return [];
  try { return clean(JSON.parse(privacy.open(row.hide_terms, aad(row.id)))); } catch (_) { return []; }
}

/** The kept list and the words a page sent, the kept ones first, at most EXTRA_MAX. */
function merged(row, sent) {
  return clean([...listOf(row), ...(Array.isArray(sent) ? sent : [])]);
}

function err(status, code, message) { const e = new Error(message); e.status = status; e.code = code; return e; }

/**
 * Change the list of a row loaded with at least 'comment' (and locked, so two people adding at once both stay):
 * { add: word or [words], remove: word }. Taking a word off is the owner's -> 403 OWNER_ONLY for anyone else;
 * past EXTRA_MAX -> 400 TOO_MANY (nothing is saved). -> the kept list.
 */
async function change(db, row, { add = [], remove = null } = {}) {
  const cur = listOf(row);
  let next = cur;
  if (remove != null) {
    if (row.my_role !== 'owner') throw err(403, 'OWNER_ONLY', "So'zni ro'yxatdan faqat hujjat egasi olib tashlaydi.");
    const w = String(remove).toLowerCase();
    next = next.filter(x => x.toLowerCase() !== w.replace(/\s+/gu, ' ').trim());
  }
  const adds = clean(Array.isArray(add) ? add : [add]).filter(w => !next.some(x => x.toLowerCase() === w.toLowerCase()));
  if (next.length + adds.length > EXTRA_MAX) throw err(400, 'TOO_MANY', `Ko'pi bilan ${EXTRA_MAX} ta so'z.`);
  next = [...next, ...adds];
  await db.query('UPDATE doc_editor_documents SET hide_terms = $2 WHERE id = $1',
    [row.id, next.length ? privacy.seal(JSON.stringify(next), aad(row.id)) : null]);
  return next;
}

module.exports = { listOf, merged, change, clean, aad };
