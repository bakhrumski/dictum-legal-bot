'use strict';

/**
 * Audit 2026-12-14, item 8, on real Postgres: a document's "hide from AI" words are kept with the document
 * (sealed), not in one browser. So a co-author, or the owner on another device, sends the same document with
 * those words hidden - the check's quote, AI spelling and the side chat take the kept list whatever the page sends.
 * Anyone who may run the AI services adds a word; taking one off is the owner's. Who gains: a lawyer who shares a
 * contract with a colleague - the client's project name they hid stays hidden when the colleague runs the check.
 * Needs TEST_DATABASE_URL (throwaway) with the migrations applied (053).
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/jai PGSSL=disable node tests/editor-hide-list.db.test.js
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
if (!process.env.TEST_DATABASE_URL) {
  console.log('editor hide list (db): skipped, TEST_DATABASE_URL not set');
  process.exit(0);
}
if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) {
  console.error('refusing to run against what looks like production');
  process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DATA_KEYS = JSON.stringify({ hl: crypto.randomBytes(32).toString('base64') });
delete process.env.REDACT_AI; delete process.env.EDITOR_PRIVACY;
const privacy = require('../src/privacy/crypto');
privacy.reload();
const express = require('express');
const { pool } = require('../src/database/db');
const usageLedger = require('../src/ai/usage-ledger');
const redaction = require('../src/privacy/redact');
const { createEditorStore } = require('../src/editor/store');
const { mountEditorRoutes } = require('../src/editor/routes');
const { mountEditorAnalysis } = require('../src/editor/analysis');
const { mountEditorSpell } = require('../src/editor/spell');
const { mountEditorAskPrivacy } = require('../src/editor/ask-privacy');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const rnd = () => Math.floor(Math.random() * 1e9);
const user = async () => (await pool.query(`INSERT INTO admins (username, password, full_name, role) VALUES ($1, 'x', 'Sinov Yurist', 'user') RETURNING id`, [`hl_${Date.now()}_${rnd()}`])).rows[0].id;

const HTML = '<h1>XIZMAT SHARTNOMASI</h1><p>1.1. Ijrochi Zangori Ekran loyihasi bo\'yicha dizayn ishlarini bajaradi.</p><p>1.2. Ish Qizil Olma rejasi asosida bajariladi.</p>';

(async () => {
  console.log('editor hide list (db): the words are the document\'s, for every person and device (audit item 8)');
  const store = createEditorStore({ db: pool });
  const owner = await user(), coauthor = await user(), commenter = await user(), viewer = await user();
  const docId = (await store.create(owner, { title: 'Xizmat', html: HTML, source: 'draft' })).id;
  for (const [id, role] of [[coauthor, 'editor'], [commenter, 'commenter'], [viewer, 'viewer']]) {
    await pool.query('INSERT INTO doc_editor_members (document_id, admin_id, role) VALUES ($1, $2, $3)', [docId, id, role]);
  }

  const seen = [];
  const withRedaction = redaction.createWrapper({ current: () => usageLedger.current(), loadName: async () => null });
  const provider = async (msgs) => { seen.push(msgs.map(m => m.text).join('\n')); return { text: '[]' }; };
  const callAI = (messages, options) => withRedaction(messages, options, provider);
  const tariffModule = {
    quoteDocument: async () => ({ units: 1, fits: true, remainingAfter: 7 }),
    meterDocument: async () => ({ allowed: true, size: { units: 1 } }),
    meterJob: async () => ({ allowed: true }),
    refundUsage: () => ({ quotaRefunded: true }),
    ledger: { balance: async () => ({ services: { chat: { remaining: 50 } } }) },
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.session = { adminId: Number(req.get('x-user')) || null, fullName: 'Sinov Yurist', role: 'user' }; next(); });
  app.use('/api/', usageLedger.expressScope('web'));
  const pass = (req, res, next) => next();
  const requireAuth = (req, res, next) => (req.session.adminId ? next() : res.status(401).end());
  mountEditorRoutes(app, { pool, requireAuth, requireSameOrigin: pass, extractFileText: async () => ({}) });
  mountEditorAnalysis(app, { pool, requireAuth, requireSameOrigin: pass, requireServiceConfirm: pass, tariffModule,
    scope: () => usageLedger.current(), loadName: async () => null, check: async () => ({ risks: [], coverage: { read: 1, unread: [] } }) });
  mountEditorSpell(app, { pool, requireAuth, requireSameOrigin: pass, requireServiceConfirm: pass, tariffModule, callCheapAI: callAI, scope: () => usageLedger.current() });
  mountEditorAskPrivacy(app, { pool, requireAuth, requireSameOrigin: pass, loadName: async () => null });
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const doc = `http://127.0.0.1:${server.address().port}/api/editor/docs/${docId}`;
  const call = async (method, url, who, body) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'x-user': String(who) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };

  await test('the owner adds a word: it is kept with the document, sealed - the column never holds it as written', async () => {
    const r = await call('POST', `${doc}/hide`, owner, { add: 'Zangori Ekran' });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.deepStrictEqual(r.data.hide, ['Zangori Ekran']);
    const raw = (await pool.query('SELECT hide_terms FROM doc_editor_documents WHERE id = $1', [docId])).rows[0].hide_terms;
    assert.ok(raw && !raw.includes('Zangori'), 'sealed at rest');
    assert.deepStrictEqual((await call('GET', doc, coauthor)).data.hide, ['Zangori Ekran'], 'the co-author\'s page reads it');
  });

  await test('a co-author\'s check quote hides the kept word though their page sends none', async () => {
    const r = await call('POST', `${doc}/analysis/quote`, coauthor, {});
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.deepStrictEqual(r.data.privacy.extra, ['Zangori Ekran']);
    assert.ok(r.data.privacy.items.some(i => i.kind === 'MAXFIY' && i.value === 'Zangori Ekran'));
  });

  await test('AI spelling run by the co-author: the provider never sees the kept word', async () => {
    seen.length = 0;
    const r = await call('POST', `${doc}/spell`, coauthor, { confirmed: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.ok(seen.length > 0, 'the stub was called');
    assert.ok(!seen.join('\n').includes('Zangori'), seen.join('\n'));
    assert.ok(/\[MAXFIY_\d+\]/u.test(seen.join('\n')));
  });

  await test('the side chat (another device of the owner, sending no list): the kept word goes as a tag', async () => {
    const r = await call('POST', `${doc}/ask/prepare`, owner, { message: 'Zangori Ekran bo\'yicha muddat qancha?', history: [] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.ok(!r.data.documentText.includes('Zangori') && !r.data.message.includes('Zangori'));
    assert.ok(r.data.restore.some(([, v]) => v === 'Zangori Ekran'));
  });

  await test('a commenter adds; only the owner takes a word off; a viewer changes nothing', async () => {
    const add = await call('POST', `${doc}/hide`, commenter, { add: ['Qizil Olma'] });
    assert.deepStrictEqual(add.data.hide, ['Zangori Ekran', 'Qizil Olma']);
    const off = await call('POST', `${doc}/hide`, coauthor, { remove: 'Zangori Ekran' });
    assert.strictEqual(off.status, 403); assert.strictEqual(off.data.error, 'OWNER_ONLY');
    assert.strictEqual((await call('POST', `${doc}/hide`, viewer, { add: 'Boshqa' })).status, 403);
    const own = await call('POST', `${doc}/hide`, owner, { remove: 'qizil olma' });
    assert.deepStrictEqual(own.data.hide, ['Zangori Ekran']);
    assert.strictEqual((await call('POST', `${doc}/hide`, owner, {})).status, 400);
  });

  await test('two people adding at the same moment: both words stay (the row is locked while it changes)', async () => {
    await Promise.all([call('POST', `${doc}/hide`, owner, { add: 'Birinchi' }), call('POST', `${doc}/hide`, coauthor, { add: 'Ikkinchi' })]);
    const list = (await call('GET', doc, owner)).data.hide;
    assert.ok(list.includes('Birinchi') && list.includes('Ikkinchi') && list.includes('Zangori Ekran'), list.join(', '));
  });

  await test('at most 20 words: past it nothing is saved', async () => {
    const many = Array.from({ length: 20 }, (_, i) => `Soz ${i + 1}`);
    const r = await call('POST', `${doc}/hide`, owner, { add: many });
    assert.strictEqual(r.status, 400); assert.strictEqual(r.data.error, 'TOO_MANY');
    assert.strictEqual((await call('GET', doc, owner)).data.hide.length, 3);
  });

  await test('another account\'s document: not found', async () => {
    const stranger = await user();
    assert.strictEqual((await call('POST', `${doc}/hide`, stranger, { add: 'X yy' })).status, 404);
  });

  server.close();
  await pool.end();
  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
