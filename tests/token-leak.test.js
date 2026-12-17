'use strict';

/**
 * Audit #22: a hidden-name label the AI writes back changed ("[Tomon_1]",
 * "[TOMON 1]", "[ТОМОН_1]", "TOMON_1ning") is put back like the exact one,
 * and a label that still cannot be put back is never written into the
 * document on "Qabul qilish".
 *
 *   node tests/token-leak.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const r = require('../src/privacy/redact');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.message}`); failed++; }
}

console.log('hidden-name labels (audit #22)');

test('the server puts back a label the model changed, only when the map has it', () => {
  const m = r.createMap();
  m.byTag.set('[TOMON_1]', '"Baraka Savdo" MChJ');
  m.byTag.set('[SHAXS_2]', 'Dilnoza Karimova');
  const cases = [
    ['[TOMON_1] va [Tomon_1]', '"Baraka Savdo" MChJ va "Baraka Savdo" MChJ'],
    ['[TOMON 1], [TOMON-1], [ TOMON_1 ]', '"Baraka Savdo" MChJ, "Baraka Savdo" MChJ, "Baraka Savdo" MChJ'],
    ['[ТОМОН_1] билан [ШАХС 2]', '"Baraka Savdo" MChJ билан Dilnoza Karimova'],
    ['TOMON_1ning majburiyati', '"Baraka Savdo" MChJning majburiyati'],
    ['[shaxs_2]ga', 'Dilnoza Karimovaga'],
  ];
  for (const [inp, out] of cases) assert.strictEqual(r.restore(inp, m), out, inp);
  // not in the map, or part of another word: left as it is
  assert.strictEqual(r.restore('[TOMON_3] va [MAXFIY_1]', m), '[TOMON_3] va [MAXFIY_1]');
  assert.strictEqual(r.restore('XTOMON_1 va TOMON_12', m), 'XTOMON_1 va TOMON_12');
  assert.strictEqual(r.restore('Tomonlar 1-band', m), 'Tomonlar 1-band');
});

test('the editor\'s AI chat puts back the changed forms too', () => {
  const J = { $: () => null, $$: () => [], esc: x => String(x), lang: 'uz' };
  vm.runInNewContext(read('public', 'app', 'editor-ask.js'), { window: { JAI: J } });
  const pairs = [['[TOMON_1]', 'Baraka Savdo'], ['[SHAXS_1]', 'Dilnoza Karimova']];
  assert.strictEqual(J.editorAskRestore('[Tomon_1], [TOMON 1], [ШАХС_1] va [TOMON_9]', pairs), 'Baraka Savdo, Baraka Savdo, Dilnoza Karimova va [TOMON_9]');
});

test('a label left in a suggestion is never accepted into the document', () => {
  const ai = read('public', 'app', 'editor-ai.js');
  const J = { $: () => null, $$: () => [], esc: x => String(x), lang: 'uz', h: () => ({}) };
  vm.runInNewContext(ai, { window: { JAI: J } });
  const has = J.editorHasToken;
  assert.ok(typeof has === 'function');
  for (const t of ['[TOMON_1] ijarachi', 'bilan [tomon 2]', '[ТОМОН_1]', 'TOMON_1ning', '[MAXFIY_3]']) assert.ok(has(t), t);
  for (const t of ['Tomonlar 1-band', 'Ijarachi «Baraka Savdo» MChJ', '[1] band', '']) assert.ok(!has(t), t);
  // both accept paths check before writing
  assert.ok(/if \(hasToken\(r\.replacement\)\) \{ J\.toast\(s\('tokenLeft'\), 8000\); return false; \}\s*var y = locate/.test(ai));
  assert.ok(/if \(hasToken\(x\.text\)\) \{ J\.toast\(s\('tokenLeft'\), 8000\); return false; \}\s*await keepVersion/.test(ai));
  assert.ok((ai.match(/tokenLeft: '/g) || []).length === 2, 'in Uzbek and Russian');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
