'use strict';

/**
 * Audit #15: two co-authors pressing "Yozish" on the same empty document get
 * one draft, and the second press is refused before any unit is reserved.
 *
 *   node tests/draft-claim.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { createDraftClaim, MSG, HOLD_MS, AFTER_MS } = require('../src/drafting/draft-claim');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.message}`); failed++; }
}

const DOC = '11111111-2222-3333-4444-555555555555';
// members: admin 1 owner, 2 editor, 3 commenter; anyone else is not a member
const ROLES = { 1: 'owner', 2: 'editor', 3: 'commenter' };
const pool = { query: async (_sql, [id, adminId]) => ({ rows: id === DOC && ROLES[adminId] ? [{ id, my_role: ROLES[adminId] }] : [] }) };

function req(adminId, body, lang) {
  return { body, session: { adminId }, get: (h) => (h === 'X-Lang' ? lang : undefined) };
}
function res() {
  const r = new EventEmitter();
  r.statusCode = 200; r.writableFinished = false; r.sent = null;
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.sent = b; r.writableFinished = true; r.emit('finish'); return r; };
  r.end = () => { r.writableFinished = true; r.emit('finish'); };
  return r;
}
async function call(mw, q) {
  const r = res(); let nexted = false;
  await mw(q, r, () => { nexted = true; });
  return { r, nexted };
}

(async () => {
  console.log('draft claim (audit #15)');

  await test('a request without a document id passes untouched (draft page, chat continuation)', async () => {
    const c = createDraftClaim({ pool });
    const { nexted, r } = await call(c.middleware, req(1, { docType: 'x', details: 'y' }));
    assert.ok(nexted); assert.strictEqual(r.sent, null);
    assert.strictEqual(c._claims.size, 0);
  });

  await test('the second co-author is refused while the first draft is written, and is not charged (quota not reached)', async () => {
    const c = createDraftClaim({ pool });
    const a = await call(c.middleware, req(1, { docId: DOC }));
    assert.ok(a.nexted);
    const b = await call(c.middleware, req(2, { docId: DOC }));
    assert.ok(!b.nexted, 'the quota middleware after it is never reached');
    assert.strictEqual(b.r.statusCode, 409);
    assert.strictEqual(b.r.sent.error, 'DRAFT_BUSY');
    assert.strictEqual(b.r.sent.message, MSG.uz);
    const ru = await call(c.middleware, req(2, { docId: DOC }, 'ru'));
    assert.strictEqual(ru.r.sent.message, MSG.ru);
    // the same person in a second tab too
    const same = await call(c.middleware, req(1, { docId: DOC }));
    assert.strictEqual(same.r.statusCode, 409);
  });

  await test('a failed draft frees the document at once; a successful one holds it a short while, then frees it', async () => {
    let t = 1000;
    const c = createDraftClaim({ pool, now: () => t });
    const a = await call(c.middleware, req(1, { docId: DOC }));
    a.r.status(500).json({ error: 'failed' });
    const b = await call(c.middleware, req(2, { docId: DOC }));
    assert.ok(b.nexted, 'free after a failure');
    b.r.json({ html: '<p>x</p>' });
    t += AFTER_MS - 1;
    assert.strictEqual((await call(c.middleware, req(1, { docId: DOC }))).r.statusCode, 409, 'still held right after success');
    t += 2;
    assert.ok((await call(c.middleware, req(1, { docId: DOC }))).nexted, 'free after the hold');
  });

  await test('a request cut off by the browser frees the document; a stuck one is freed after the longest draft time', async () => {
    let t = 0;
    const c = createDraftClaim({ pool, now: () => t });
    const a = await call(c.middleware, req(1, { docId: DOC }));
    a.r.emit('close');
    assert.ok((await call(c.middleware, req(2, { docId: DOC }))).nexted);
    t += HOLD_MS + 1;
    assert.ok((await call(c.middleware, req(1, { docId: DOC }))).nexted, 'never answered: freed after HOLD_MS');
  });

  await test('only a co-author who may write claims: a commenter gets 403, a stranger 404, and neither blocks anyone', async () => {
    const c = createDraftClaim({ pool });
    const cm = await call(c.middleware, req(3, { docId: DOC }));
    assert.strictEqual(cm.r.statusCode, 403); assert.ok(!cm.nexted);
    const st = await call(c.middleware, req(9, { docId: DOC }));
    assert.strictEqual(st.r.statusCode, 404); assert.ok(!st.nexted);
    const bad = await call(c.middleware, req(1, { docId: 'not-a-uuid' }));
    assert.strictEqual(bad.r.statusCode, 404);
    assert.strictEqual(c._claims.size, 0);
    assert.ok((await call(c.middleware, req(2, { docId: DOC }))).nexted);
  });

  await test('wiring: the claim runs before the quota on /api/draft/ai-generate, and the editor sends the document id', () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'drafting', 'routes.js'), 'utf8');
    assert.ok(/app\.post\('\/api\/draft\/ai-generate', requireAuth, draftClaim\.middleware, quotaFor\('\/api\/draft\/ai-generate'/.test(routes));
    const ed = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor.js'), 'utf8');
    assert.ok(/J\.editorDraft\(v, ed, \{[^}]*docId: id,/.test(ed));
    const dr = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor-draft.js'), 'utf8');
    assert.ok(/if \(o\.docId\) body\.docId = o\.docId;/.test(dr));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
