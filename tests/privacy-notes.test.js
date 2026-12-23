/* The owner 2026-12-23 ("Hujjatni AI yozib bersinmi?" card): the privacy lines say only what the code does, and the
   editor names no AI provider to the person. Names: only the parties' names are hidden (src/privacy/doc-privacy.js
   partyTerms - organisations in quotes, people after a role), with passport, phone and account numbers by rule
   (src/privacy/redact.js); "Maxfiy hujjat" is a plain switch, with no line about providers under it. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }

const files = ['editor-draft.js', 'editor-ai.js', 'editor-ask.js', 'editor-check.js', 'editor.js'].map(f => [f, read('public', 'app', f)]);

test('the editor names no AI provider to the person (DeepSeek, OpenAI, Google)', () => {
  for (const [f, src] of files) assert.ok(!/DeepSeek’|в DeepSeek|без DeepSeek|OpenAI или Google|OpenAI yoki Google/u.test(src), f);
});

test('the draft card: no "names are never sent" promise; parties, passport, phone and accounts are hidden and come back', () => {
  const d = read('public', 'app', 'editor-draft.js');
  assert.ok(!d.includes('Ismlar, pasport'));
  assert.ok(d.includes("pv: 'Pasport, telefon, hisob raqamlari va tomonlar nomi AI’ga yashirib yuboriladi va loyihada o‘z joyiga qaytadi.'"));
  assert.ok(d.includes("conf: 'Maxfiy hujjat',") && !d.includes("confOn"));
});

test('the check panel: the switch has no line under it', () => {
  const a = read('public', 'app', 'editor-ai.js');
  assert.ok(a.includes("conf: 'Maxfiy hujjat',") && !a.includes("s('confOn')"));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
