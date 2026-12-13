'use strict';

/**
 * The editor's AI spelling check (src/editor/spell.js) gives the units back
 * when part of the document was not read (as the analysis does): a person
 * never pays in full for a check that skipped paragraphs. Fake database,
 * tariff and AI; no network.
 *
 *   node tests/editor-spell-refund.test.js
 */

const assert = require('assert');
const path = require('path');

// the document's access check: any id is this person's document
const accessPath = require.resolve(path.join(__dirname, '..', 'src', 'editor', 'access'));
let HTML = '';
require.cache[accessPath] = { id: accessPath, filename: accessPath, loaded: true, exports: { load: async () => ({ id: 'd1', html: HTML }) } };
const { mountEditorSpell } = require('../src/editor/spell');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

function setup({ failBatch }) {
  const routes = {};
  const app = { post: (p, ...fns) => { routes[p] = fns[fns.length - 1]; } };
  const refunds = [];
  let call = 0;
  const tariffModule = {
    meterJob: async () => ({ allowed: true }),
    refundUsage: (res, reason) => { refunds.push(reason); return { quotaRefunded: true, refundNotice: 'qaytarildi' }; },
    ledger: { balance: async () => ({}) },
  };
  const callCheapAI = async (msgs) => {
    const n = call++;
    if (n === failBatch) throw new Error('timeout');
    const batch = JSON.parse(msgs[1].text);
    return { text: JSON.stringify([{ i: batch[0].i, t: batch[0].t.replace('tolovni', 'to‘lovni') }]) };
  };
  mountEditorSpell(app, { pool: {}, requireAuth: null, requireSameOrigin: null, requireServiceConfirm: null, tariffModule, callCheapAI });
  return { handler: routes['/api/editor/docs/:id/spell'], refunds };
}

function run(handler) {
  return new Promise((ok) => {
    const res = { statusCode: 200, headersSent: false, set() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.headersSent = true; ok({ status: this.statusCode, body: b }); } };
    handler({ params: { id: 'd1' }, session: { adminId: 1, role: 'user' }, body: { confirmed: true } }, res);
  });
}

(async () => {
  // two batches: each paragraph is over half of a 5 000-character batch
  const para = 'Ijarachi tolovni oz vaqtida qiladi. ' + 'matn '.repeat(600);
  HTML = `<p>${para}</p><p>${para}</p>`;

  await test('a batch the AI did not answer: the fixes found are shown, the skipped paragraphs named, the units given back', async () => {
    const { handler, refunds } = setup({ failBatch: 1 });
    const r = await run(handler);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.failed, 1);
    assert.strictEqual(r.body.checked, 1);
    assert.strictEqual(r.body.paragraphs.length, 1);
    assert.strictEqual(r.body.quotaRefunded, true);
    assert.strictEqual(r.body.units, 0);
    assert.deepStrictEqual(refunds, ['editor_partial_read']);
  });

  await test('every batch read: the check is paid as quoted, nothing refunded', async () => {
    const { handler, refunds } = setup({ failBatch: -1 });
    const r = await run(handler);
    assert.strictEqual(r.body.failed, 0);
    assert.ok(r.body.units > 0);
    assert.ok(!r.body.quotaRefunded);
    assert.deepStrictEqual(refunds, []);
  });

  await test('the page says the unit came back when it did', () => {
    const src = require('fs').readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor-check.js'), 'utf8');
    assert.match(src, /spell\.quotaRefunded \? 'failedRefund' : 'failed'/u);
    assert.match(src, /failedRefund: '\{n\} ta xatboshi tekshirilmadi \(AI javob bermadi\) — birlik qaytarildi\.'/u);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
