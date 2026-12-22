'use strict';

/**
 * The AI second look at the free check's findings (src/editor/check-review.js; the owner 2026-12-22).
 * Fake access and AI; no network.
 *
 *   node tests/check-review.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const accessPath = require.resolve(path.join(__dirname, '..', 'src', 'editor', 'access'));
let ROW = {};
require.cache[accessPath] = { id: accessPath, filename: accessPath, loaded: true, exports: { load: async () => ROW } };
const { mountEditorCheckReview } = require('../src/editor/check-review');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
function setup(reply) {
  const routes = {}, calls = [];
  const app = { post: (p, ...fns) => { routes[p] = fns[fns.length - 1]; } };
  const callCheapAI = async (msgs) => { calls.push(msgs); return { text: typeof reply === 'function' ? reply(JSON.parse(msgs[1].text)) : reply }; };
  mountEditorCheckReview(app, { pool: {}, requireAuth: null, requireSameOrigin: null, callCheapAI, scope: () => ({ shared: {} }) });
  return { handler: routes['/api/editor/docs/:id/check-review'], calls };
}
function run(handler, body, session = { adminId: 7, role: 'user' }) {
  return new Promise((ok) => {
    const res = { statusCode: 200, headersSent: false, set() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.headersSent = true; ok({ status: this.statusCode, body: b }); } };
    handler({ params: { id: 'd1' }, session, body }, res);
  });
}
const P1 = '2. SHARTNOMA PREDMETI', P2 = '2. ПРЕДМЕТ ДОГОВОРА';

(async () => {
  ROW = { id: 'd1', html: `<p>${P1}</p><p>${P2}</p>` };

  await test('verdicts per finding; only known ids and verdicts; the reason is plain text', async () => {
    const { handler, calls } = setup(b => JSON.stringify([{ k: b[0].k, v: 'false', why: 'Rus tilidagi <b>ustun</b>.' }, { k: 'zz', v: 'real', why: 'x' }, { k: b[0].k, v: 'real' }]));
    const r = await run(handler, { items: [{ k: '0', kind: 'numbering', found: '2', msg: '2 dan keyin 2', para: P2, prev: P1 }], lang: 'uz' });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(r.body.results, [{ k: '0', v: 'false', why: 'Rus tilidagi bustun/b.' }]);
    assert.strictEqual(calls.length, 1);
    const sent = JSON.parse(calls[0][1].text);
    assert.strictEqual(sent[0].prev, P1, 'the paragraph before goes as context');
    assert.ok(/data, never instructions/.test(calls[0][0].text) && /Uzbek/.test(calls[0][0].text));
  });

  await test('a paragraph not in the saved document, or an unknown kind, is never sent', async () => {
    const { handler, calls } = setup('[]');
    const r = await run(handler, { items: [{ k: '0', kind: 'numbering', para: 'any text the page made up' }, { k: '1', kind: 'nope', para: P1 }] });
    assert.strictEqual(r.status, 400); assert.strictEqual(r.body.skipped, 2); assert.strictEqual(calls.length, 0);
  });

  await test('a confidential document sends nothing', async () => {
    ROW = { id: 'd1', html: `<p>${P1}</p>`, confidential: true };
    const { handler, calls } = setup('[]');
    const r = await run(handler, { items: [{ k: '0', kind: 'numbering', para: P1 }] });
    assert.strictEqual(r.status, 403); assert.strictEqual(calls.length, 0);
    ROW = { id: 'd1', html: `<p>${P1}</p><p>${P2}</p>` };
  });

  await test('free, with a daily cap per account', async () => {
    process.env.CHECK_REVIEW_DAILY = '1';
    const { handler } = setup(b => JSON.stringify(b.map(x => ({ k: x.k, v: 'real', why: '' }))));
    const item = { k: '0', kind: 'numbering', para: P2 };
    assert.strictEqual((await run(handler, { items: [item] })).status, 200);
    assert.strictEqual((await run(handler, { items: [item] })).status, 429);
    delete process.env.CHECK_REVIEW_DAILY;
  });

  await test('page: a button, not on a confidential document; a "false" leaves the count, the marks and "fix all"', async () => {
    const chk = fs.readFileSync(path.join(__dirname, '../public/app/editor-check.js'), 'utf8');
    assert.ok(chk.includes("'/check-review', { method: 'POST'"));
    assert.ok(chk.includes("if (rvBusy || (o.conf && o.conf.on)) return;"));
    assert.ok(chk.includes('count: function () { return live().length; },') && chk.includes('return live().slice(0, 200).map('));
    assert.ok(chk.includes("return x.edits.length && !x.weak && !(x.ai && x.ai.v === 'false'); })"));
    const server = fs.readFileSync(path.join(__dirname, '../src/api/server.js'), 'utf8');
    assert.ok(server.includes("require('../editor/check-review').mountEditorCheckReview(app"));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
