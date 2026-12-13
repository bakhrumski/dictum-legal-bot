'use strict';

/**
 * M1 (the owner, 2026-12-12: "Пока основной пункт"): in the editor, an empty document offers to write the
 * draft from a request, typed or spoken (dictate.js puts the mic on the field); the draft goes into the
 * document as an ordinary edit; then the free check runs by itself and the paid checks (AI spelling and the
 * lex.uz legal check) show their prices and start on one press - never without it, and their proposals are
 * still accepted one by one (docs/design/fokus-2-mahsulot.md). Who gains: a lawyer, HR or accountant gets a
 * checked draft in one place instead of three pages.
 *
 *   node tests/editor-draft.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.message}`); failed++; }
}

console.log('editor: draft from a request (M1)');
const draft = read('public', 'app', 'editor-draft.js');
const ed = read('public', 'app', 'editor.js');
const chk = read('public', 'app', 'editor-check.js');
const ai = read('public', 'app', 'editor-ai.js');
const index = read('public', 'app', 'index.html');
const dictate = read('public', 'app', 'dictate.js');

// the module with a stub page: only its pure helper is used here
const J = { $: () => null, esc: x => String(x), lang: 'uz' };
vm.runInNewContext(draft, { window: { JAI: J } });

test('the request becomes the draft endpoint\'s fields: the first sentence names it, all of it is the details', () => {
  const r = J.editorDraftSplit('Mehnat shartnomasi. Xodim — buxgalter, oylik 8 mln so‘m, sinov muddati 3 oy.');
  assert.strictEqual(r.docType, 'Mehnat shartnomasi');
  assert.ok(r.details.startsWith('Mehnat shartnomasi.') && r.details.includes('sinov muddati 3 oy'));
  const one = J.editorDraftSplit('ijara shartnomasi kvartira uchun bir yilga');
  assert.strictEqual(one.docType, 'ijara shartnomasi kvartira uchun bir yilga');
  const long = J.editorDraftSplit('a '.repeat(200) + '.');
  assert.ok(long.docType.length <= 120);
  assert.ok(J.editorDraftSplit('x'.repeat(7000)).details.length <= 6000);
  // "10.000" or "5 mln." inside the first sentence: the stop must be followed by a space or the end
  assert.strictEqual(J.editorDraftSplit('Qarz shartnomasi 10.000 dollar. Muddat 1 yil.').docType, 'Qarz shartnomasi 10.000 dollar');
});

test('the same draft service and billing as the drafting page; shown only to an editor with the service', () => {
  assert.ok(draft.includes("J.api('/api/draft/ai-generate', { method: 'POST', body: { docType: req.docType, details: req.details } })"));
  assert.ok(draft.includes("if (!o.canWrite || !J.hasService || !J.hasService('draft')) return null;"));
  assert.ok(draft.includes("s('price')"), 'the price is shown before the button');
  assert.ok(draft.includes('J.handleLimit'), 'a limit opens the usual tariff offer');
});

test('voice: the request field is an ordinary textarea, so dictate.js puts its mic on it', () => {
  assert.ok(/<textarea class="inp ed-draft-in"/.test(draft));
  assert.ok(!/data-nomic/.test(draft));
  assert.ok(dictate.includes("el.matches('textarea, input')"));
});

test('the draft is an ordinary edit (saved, live, undoable); typed text is never replaced', () => {
  assert.ok(draft.includes("if (ed.isEmpty) ed.chain().focus('start').setContent(html, { emitUpdate: true }).run();"));
  assert.ok(draft.includes('insertContentAt(ed.state.doc.content.size, html)'));
  assert.ok(draft.includes('J.cleanHtml(r.data.html)'));
  assert.ok(draft.indexOf("phase = 'check'") < draft.indexOf('setContent(html'), 'the edit does not close its own card');
});

test('paid checks: prices first, one press starts them, nothing runs without it', () => {
  assert.ok(draft.includes('await p[1].quote()'));
  const press = draft.indexOf("b.onclick = function () {");
  const run = draft.indexOf('x.run()');
  assert.ok(press > 0 && run > press, 'runs only inside the button handler');
  assert.ok(!/setTimeout\([^)]*run/.test(draft), 'no timed run');
  assert.ok(chk.includes('spell: o.canWrite ? { quote: async function () { await getQuote(); return quote; }, run: runSpell } : null'));
  assert.ok(ai.includes('return confirmRun();'), 'the legal check sizes the document again before it charges');
  assert.ok(/confirmed\s*[:=]\s*true/.test(chk) && /confirmed\s*[:=]\s*true/.test(ai), 'the run says it was confirmed');
});

test('before the press, the check panel is open beside the card, with what is hidden from the AI (F2c)', () => {
  assert.ok(draft.indexOf('o.showCheck()') < draft.indexOf('await p[1].quote()'));
  assert.ok(draft.includes('q.privacy && q.privacy.count'));
  assert.ok(ai.includes('if (data) return null; side.hidden = false; await getQuote();'));
});

test('wired in the editor and the page', () => {
  assert.ok(ed.includes('J.editorDraft(v, ed, {'));
  assert.ok(ed.includes('check: { spell: CHK && CHK.spell, legal: AI && AI.legal }'));
  assert.ok(/<script src="\/app\/editor-draft\.js\?v=\d+"><\/script>\s*<script src="\/app\/editor-find\.js/.test(index), 'before editor.js');
  assert.ok(index.indexOf('editor-draft.js') < index.indexOf('/app/editor.js?'));
  assert.ok(read('public', 'app', 'app.css').includes('body.ed-on .ed-draft'), 'not printed');
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
