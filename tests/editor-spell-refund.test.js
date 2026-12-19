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
  const metered = [];
  const tariffModule = {
    meterJob: async (req, res, o) => { metered.push(o.units); return { allowed: true }; },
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
  return { handler: routes['/api/editor/docs/:id/spell'], refunds, metered };
}

function run(handler, extra = {}) {
  return new Promise((ok) => {
    const res = { statusCode: 200, headersSent: false, set() {}, status(c) { this.statusCode = c; return this; }, json(b) { this.headersSent = true; ok({ status: this.statusCode, body: b }); } };
    handler({ params: { id: 'd1' }, session: { adminId: 1, role: 'user' }, body: { confirmed: true, ...extra } }, res);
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

  await test('audit #17: priced on what is sent - the requisites block and a paragraph longer than a batch are not paid', async () => {
    const quoteOf = async (html) => {
      HTML = html;
      const routes = {};
      const app = { post: (p, ...fns) => { routes[p] = fns[fns.length - 1]; } };
      mountEditorSpell(app, { pool: {}, requireAuth: null, requireSameOrigin: null, requireServiceConfirm: null, tariffModule: { ledger: { balance: async () => ({}) } }, callCheapAI: async () => ({ text: '[]' }) });
      return new Promise((ok) => {
        const res = { statusCode: 200, set() {}, status(c) { this.statusCode = c; return this; }, json(b) { ok({ status: this.statusCode, body: b }); } };
        routes['/api/editor/docs/:id/spell/quote']({ params: { id: 'd1' }, session: { adminId: 1, role: 'master' }, body: {} }, res);
      });
    };
    const body = 'Ijarachi ijara haqini har oyning 10-sanasigacha to‘laydi va binoni saqlaydi. '.repeat(40); // ~3 100 chars
    const plain = await quoteOf(`<p>${body}</p>`);
    assert.strictEqual(plain.status, 200);
    assert.strictEqual(plain.body.units, 1);
    const reqs = 'Bank: Kapitalbank, h/r 20208000900123456001, MFO 01158, STIR 301234567. '.repeat(35); // ~2 600 chars, withheld: counted, the price would be 3
    const withReq = await quoteOf(`<p>${body}</p><p>${body}</p><p>TOMONLARNING REKVIZITLARI</p><p>${reqs}</p>`);
    assert.strictEqual(withReq.status, 200);
    assert.strictEqual(withReq.body.units, 2, 'two body paragraphs; the requisites are not counted');
    assert.ok(withReq.body.totalChars > 8000 && withReq.body.chars < 6500, 'the whole size is still told: ' + withReq.body.totalChars + '/' + withReq.body.chars);
    const tooLong = await quoteOf(`<p>${body}</p><p>${'uzun matn '.repeat(700)}</p>`);
    assert.strictEqual(tooLong.body.units, 1, 'a paragraph longer than a batch is not sent, so not paid');
    const nothing = await quoteOf(`<p>${'uzun matn '.repeat(700)}</p>`);
    assert.strictEqual(nothing.status, 400);
    assert.strictEqual(nothing.body.error, 'NOTHING_TO_SEND');
    HTML = `<p>${para}</p><p>${para}</p>`; // back to the two-paragraph document the other tests use
  });

  await test('audit #16: the text grew after the price was shown - nothing is charged, the new price comes back', async () => {
    const { handler, metered } = setup({ failBatch: -1 });
    const r = await run(handler, { units: 1 }); // two ~3 000-character paragraphs are 2 units
    assert.strictEqual(r.status, 409);
    assert.strictEqual(r.body.error, 'PRICE_CHANGED');
    assert.strictEqual(r.body.units, 2);
    assert.strictEqual(r.body.quotaRefunded, true);
    assert.deepStrictEqual(metered, [], 'no unit reserved');
  });

  await test('audit #16: the price pressed for is the price now - the check runs and charges it', async () => {
    const { handler, metered } = setup({ failBatch: -1 });
    const r = await run(handler, { units: 2 });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(metered, [2]);
  });

  await test('audit #16: the page sends the price it showed and asks again on PRICE_CHANGED', () => {
    const src = require('fs').readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor-check.js'), 'utf8');
    assert.match(src, /if \(quote && quote\.units\) body\.units = quote\.units;/u);
    assert.match(src, /r\.data\.error === 'PRICE_CHANGED'\) \{ J\.toast\(s\('changedPrice'\), 6000\); await getQuote\(\); return; \}/u);
    assert.match(src, /changedPrice: 'Объём документа изменился/u);
  });

  await test('the page says the unit came back when it did', () => {
    const src = require('fs').readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor-check.js'), 'utf8');
    assert.match(src, /spell\.quotaRefunded \? 'failedRefund' : 'failed'/u);
    assert.match(src, /failedRefund: '\{n\} ta xatboshi tekshirilmadi \(AI javob bermadi\) — birlik qaytarildi\.'/u);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
