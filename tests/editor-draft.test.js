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

test('the document\'s title is its kind, not the people, sums or addresses in the request (audit item 14)', () => {
  // an initial or an address abbreviation does not end the first sentence
  assert.strictEqual(J.editorDraftSplit('A. Valiyev bilan ijara shartnomasi. Oyiga 5 mln.').docType, 'A. Valiyev bilan ijara shartnomasi');
  assert.strictEqual(J.editorDraftSplit('Договор займа с Ивановым И. И. на 1 млн. руб. Срок год.').docType, 'Договор займа с Ивановым И. И. на 1 млн. руб');
  assert.strictEqual(J.editorDraftSplit("Qarz 5 mln. so'm. Muddat 1 yil.").docType, "Qarz 5 mln. so'm");
  // the title comes from the draft's own heading
  assert.strictEqual(J.editorDraftTitle('<h1>IJARA SHARTNOMASI</h1><p>Karimov B.</p>', 'Ijara shartnomasi, ijarachi Karimov B'), 'IJARA SHARTNOMASI');
  assert.strictEqual(J.editorDraftTitle('<p style="text-align: center"><strong>QARZ SHARTNOMASI</strong></p><p>x</p>', 'x'), 'QARZ SHARTNOMASI');
  // no heading: the kind up to the first comma
  assert.strictEqual(J.editorDraftTitle('<p>Toshkent sh., 2026</p>', 'Ijara shartnomasi, ijarachi Karimov B'), 'Ijara shartnomasi');
  assert.ok(draft.includes('var title = titleFor(html, docType);'), 'the title is set from titleFor, not the raw first sentence');
});

test('the same draft service and billing as the drafting page; shown only to an editor with the service', () => {
  // the request's two fields, plus what stays here (audit item 9: tests/draft-privacy.test.js)
  assert.ok(draft.includes("var body = { docType: req.docType, details: req.details, hide: o.hide ? o.hide() : [] };"));
  assert.ok(draft.includes("J.api('/api/draft/ai-generate', { method: 'POST', body: body })"));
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
  assert.ok(draft.includes('J.cleanHtml(raw)'));
  assert.ok(draft.indexOf("phase = 'check'") < draft.indexOf('setContent(html'), 'the edit does not close its own card');
});

test('a paid draft is never lost (audit 2026-12-14, item 4): × while writing still puts it in; a closed document keeps it for the next', () => {
  const close = draft.slice(draft.indexOf('function close()'), draft.indexOf('function close()') + 120);
  assert.ok(/if \(busy\) dismissed = true/.test(close), '× while busy marks the card dismissed, not the draft');
  assert.ok(!/if \(!document\.body\.contains\(card\)\) return;/.test(draft), 'no silent return once the card is gone');
  assert.ok(draft.includes("if (!shown || dismissed) { put(r.data.html, req.docType, false); J.toast(s('inserted')"), 'dismissed: inserted, no paid check offered');
  assert.ok(draft.includes('if (!alive || (!shown && !dismissed)) { rescueSet('), 'document gone: kept for later');
  assert.ok(draft.includes('ed.isDestroyed'));
  for (const k of ['inserted', 'rescued', 'rescue', 'put']) assert.ok((draft.match(new RegExp('\\b' + k + ": '", 'g')) || []).length >= 2, k + ' in uz and ru');
  // the kept draft: one per tab, a day at most, taken once
  const store = {};
  const ss = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const J2 = { $: () => null, esc: x => String(x), lang: 'ru' };
  vm.runInNewContext(draft, { window: { JAI: J2, sessionStorage: ss }, Date, JSON });
  assert.strictEqual(J2.editorDraftRescue.get(), null);
  J2.editorDraftRescue.set({ html: '<p>x</p>', docType: 'Договор', at: Date.now() });
  assert.strictEqual(J2.editorDraftRescue.get().docType, 'Договор');
  J2.editorDraftRescue.set({ html: '<p>x</p>', docType: 'old', at: Date.now() - 25 * 3600 * 1000 });
  assert.strictEqual(J2.editorDraftRescue.get(), null, 'older than a day is not offered');
  J2.editorDraftRescue.set(null);
  assert.ok(!Object.keys(store).length);
  assert.ok(draft.includes('rescueSet(null); put(rs.html, rs.docType, true)'), 'taken once, then the usual check offer');
});

test('paid checks: prices first, one press starts them, nothing runs without it', () => {
  assert.ok(draft.includes('await p[1].quote()'));
  const press = draft.indexOf("b.onclick = async function () {");
  const run = draft.indexOf('x.run()');
  assert.ok(press > 0 && run > press, 'runs only inside the button handler');
  assert.ok(!/setTimeout\([^)]*run/.test(draft), 'no timed run');
  assert.ok(chk.includes('spell: o.canWrite ? { quote: async function () { await getQuote(); return quote; }, run: function () { runSpell(); return true; } } : null'));
  assert.ok(ai.includes('return confirmRun();'), 'the legal check sizes the document again before it charges');
  assert.ok(/confirmed\s*[:=]\s*true/.test(chk) && /confirmed\s*[:=]\s*true/.test(ai), 'the run says it was confirmed');
});

test('before the press, the check panel is open beside the card, with what is hidden from the AI (F2c)', () => {
  assert.ok(draft.indexOf('o.showCheck()') < draft.indexOf('await p[1].quote()'));
  assert.ok(draft.includes('q.privacy && q.privacy.count'));
  assert.ok(ai.includes('if (data) return { done: true }; side.hidden = false; await getQuote();'));
});

test('audit #21: the card says what really happened - a check already done, a run that did not start', () => {
  // a legal check already on the document is named as done, not as "price unavailable"
  assert.ok(draft.includes("if (q && q.done) line += '<span class=\"muted\">' + esc(s('done')) + '</span>';"));
  assert.ok(draft.indexOf("if (q && q.done)") < draft.indexOf("else if (!q) line +="));
  // the legal run says whether it started (the price moved: nothing started, the panel shows the new price)
  assert.ok(/quote\.units !== shown\) \{ drawQuote\([^\n]*\); return false; \}\s*run\(\);\s*return true;/.test(ai));
  // the card waits for each answer and says "started" only for what started
  assert.ok(draft.includes('var got = await Promise.all(runs.map('));
  assert.ok(draft.includes("J.toast(started === runs.length ? s('started') : (started ? s('startedSome') : s('moved')), 7000);"));
  for (const k of ['done', 'moved', 'startedSome']) assert.ok(new RegExp(`\\b${k}: '[^']+'[\\s\\S]*\\b${k}: '[^']+'`).test(draft), k + ' in both languages');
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
