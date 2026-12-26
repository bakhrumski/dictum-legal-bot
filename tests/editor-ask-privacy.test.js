'use strict';

/**
 * "So'rash" in the editor (2026-12-14 audit, item 3): before the question goes to /api/legal-chat (unchanged), the
 * page asks /api/editor/docs/:id/ask/prepare, which withholds the requisites block and turns the parties' names,
 * the signers, the person's own words and the identifiers into tokens - in the document, the question and the
 * earlier turns alike - and the page puts the real words back in the answer. Who gains: a lawyer asking about a
 * client's contract does not send the client's passport, accounts and names to the answer chain's provider.
 *
 *   node tests/editor-ask-privacy.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const A = require('../src/editor/ask-privacy');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

const DOC = [
  'IJARA SHARTNOMASI',
  '"Baraka Savdo" MChJ direktor A. Valiyev nomidan, bundan keyin Ijaraga beruvchi, va yakka tartibdagi tadbirkor Dilnoza Karimova (pasport AA1234567), bundan keyin Ijarachi.',
  '2.1. Ijara haqi oyiga 5 000 000 so‘m, har oyning 10-sanasigacha.',
  '8. TOMONLARNING REKVIZITLARI',
  'H/r: 20208000900123456001',
  'STIR: 123456789',
  'Direktor ____________ A. Valiyev',
].join('\n');
const SECRETS = ['Baraka Savdo', 'Valiyev', 'Dilnoza Karimova', 'AA1234567', '20208000900123456001', '123456789'];

console.log('editor: So\'rash sends no names, identifiers or requisites');

test('nothing of the parties, their identifiers or the requisites is in what leaves', () => {
  const r = A.prepare({ text: DOC, message: 'Dilnoza Karimova uchun qanday xavf bor?', history: ['"Baraka Savdo" MChJ haqida oldingi savol', 'oldingi javob'], env: {} });
  const sent = [r.documentText, r.message, ...r.history].join('\n');
  for (const x of SECRETS) assert.ok(!sent.includes(x), x);
  assert.ok(r.documentText.includes('2.1. Ijara haqi oyiga 5 000 000 so‘m'), 'amounts and clauses stay');
  assert.ok(r.documentText.includes('⟦withheld'), 'one mark where the requisites stood');
  assert.strictEqual(r.withheld, 4);
  assert.ok(/\[SHAXS_\d+\] uchun qanday xavf bor\?/u.test(r.message));
  assert.ok(r.history[0].includes('[TOMON_1]'), 'the same token in the earlier turns');
  assert.ok(r.documentText.includes('[TOMON_1]'), 'and in the document');
  assert.ok(r.restore.some(([t, v]) => t === '[PASPORT_1]' && v === 'AA1234567'));
});

test('the person\'s own words are hidden too; off switches behave', () => {
  const r = A.prepare({ text: 'Shartnoma. Loyiha Yulduz bo‘yicha ishlar.', message: 'Yulduz loyihasi', hide: ['Yulduz'], env: {} });
  assert.ok(!r.documentText.includes('Yulduz') && !r.message.includes('Yulduz'));
  const off = A.prepare({ text: DOC, message: 'q', env: { EDITOR_PRIVACY: 'off' } });
  assert.ok(off.off && off.documentText === DOC && !off.restore.length, 'EDITOR_PRIVACY=off: as before');
  const noRedact = A.prepare({ text: DOC, message: 'q', env: { REDACT_AI: 'off' } });
  assert.ok(!noRedact.documentText.includes('20208000900123456001') && noRedact.documentText.includes('Dilnoza Karimova'), 'REDACT_AI=off: withheld, nothing replaced');
});

test('the page restores the answer and never sends without the step', () => {
  const ask = read('public', 'app', 'editor-ask.js');
  const J = { $: () => null, $$: () => [], esc: x => String(x), lang: 'uz' };
  vm.runInNewContext(ask, { window: { JAI: J } });
  const pairs = [['[TOMON_1]', 'Baraka Savdo'], ['[SHAXS_1]', 'Dilnoza Karimova']];
  assert.strictEqual(J.editorAskRestore('[SHAXS_1] "[TOMON_1]" MChJ bilan [TOMON_9]', pairs), 'Dilnoza Karimova "Baraka Savdo" MChJ bilan [TOMON_9]');
  const send = ask.slice(ask.indexOf('async function send('), ask.indexOf('function costCard('));
  const prep = send.indexOf("/ask/prepare'"), chat = send.indexOf("fetch('/api/legal-chat'");
  assert.ok(prep > 0 && chat > prep, 'the privacy step comes first');
  assert.ok(/if \(!prep\.ok \|\| !prep\.data[^)]*\) \{[^}]*return;/u.test(send), 'a failed step sends nothing');
  assert.ok(!/ed\.getText/u.test(send), 'the page no longer sends its own unhidden copy');
  assert.ok(send.includes('message: P.message') && send.includes('P.history[i]') && send.includes('documentText: P.documentText'));
  assert.ok(send.includes("var reply = back(done.reply || '');"));
  assert.ok(Number((read('public', 'app', 'index.html').match(/editor-ask\.js\?v=(\d+)"/u) || [])[1]) >= 3);
});

test('the route: same origin, signed in, read access, mounted; /api/legal-chat itself untouched', () => {
  const src = read('src', 'editor', 'ask-privacy.js');
  assert.ok(src.includes("app.post('/api/editor/docs/:id/ask/prepare', requireSameOrigin, requireAuth,"));
  assert.ok(src.includes("access.load(pool, req.params.id, adminId, 'read')"));
  assert.ok(read('src', 'api', 'server.js').includes("require('../editor/ask-privacy').mountEditorAskPrivacy(app,"));
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
