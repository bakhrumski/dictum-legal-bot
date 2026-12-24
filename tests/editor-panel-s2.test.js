/* S2 (dashboard plan, the owner 2026-12-22): the editor's right panel without a tab strip -
   chat on top, actions in the middle (name, what it does, price), history at the bottom; comments from the header. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }

const ed = read('public', 'app', 'editor.js'), ask = read('public', 'app', 'editor-ask.js'), css = read('public', 'app', 'app.css');

test('no tab strip: the panel has its own page (chat, actions, history) and a "Panel" button back', () => {
  assert.ok(!ed.includes('ed-dseg'), 'no segmented tab strip');
  assert.ok(ed.includes('<div class="ed-dhome" hidden>'));
  assert.ok(ed.includes('data-a="dock-home" hidden'), 'back to the panel\'s page, shown only while a panel is open');
  assert.ok(ed.includes("$('[data-a=dock-home]', dock).onclick = showHome;") && ed.includes('if (dockBtn) dockBtn.onclick = function () { if (dock.hidden) showHome(); else closeDock(); };'));
  assert.ok(ed.includes("else if (!activeTab() && !dock.hidden) homeOn = true;"), 'a panel\'s own x goes back to the panel\'s page');
});

test('chat on top: goes to the side chat (1 chat unit), about the selected words; Enter sends', () => {
  assert.ok(ed.includes('<div class="ed-pchat"><textarea class="inp" rows="2" maxlength="4000"'));
  assert.ok(ed.includes('ASK.ask(q).then(syncDock, syncDock);'));
  assert.ok(/ask: async function \(q\) \{\s*await api\.open\(\);/.test(ask), 'open() takes the selected words as the place');
  assert.ok(ask.includes('if (!ta || busy || confOn()) return;'), 'a confidential document sends nothing');
  for (const L of ['uz', 'ru']) assert.ok(/hint: '[^']*1 /.test(ed.slice(ed.indexOf(L + ': { pn:'))), L + ': the price is said under the box');
});

test('actions: name, what it does, price; a row opens its panel (spelling and legal go to their part)', () => {
  assert.ok(ed.includes("{ k: 'spell', tab: 'check', on: !!(CHK && canWrite), part: '.ed-chk-aih' }"));
  assert.ok(ed.includes("{ k: 'legal', tab: 'check', on: !!(AI && canComment), part: '.ed-ai > *' }"));
  assert.ok(ed.includes('<span class="ed-act-n">') && ed.includes('<span class="ed-act-p">'));
  assert.ok(/check: \['Tekshirish', '[^']+', 'Bepul'\]/.test(ed), 'the free check says free');
  assert.ok(/legal: \['Xavflarni topish', '[^']+', 'Narxi oldin ko‘rsatiladi'\]/.test(ed), 'a paid action: the price comes before');
  assert.ok(css.includes('.ed-act:hover{background:var(--accent-soft)}'), 'light blue only (owner\'s rule)');
});

test('history: saved versions, restore with the same confirmation as the Versions window', () => {
  assert.ok(ed.includes('async function restoreVer(n, done) {'));
  assert.ok((ed.match(/restoreVer\(/g) || []).length >= 3, 'the modal and the panel both use it');
  assert.ok(ed.includes("if (!(await J.confirm(s('restoreQ'), s('restore')))) return false;"));
  assert.ok(ed.includes("(canWrite ? '<button type=\"button\" class=\"link\" data-hr=\"'"), 'only an editor restores');
  assert.ok(ed.includes("$('[data-a=hall]', dock).onclick = function () { $('[data-a=ver]', v).onclick(); };"));
});

test('comments open from the header; no coloured left stripe; never in print', () => {
  assert.ok(ed.includes('<button type="button" class="pill sm ghost ed-dmore" data-t="cm">'));
  const block = css.slice(css.indexOf('.ed-dock{'), css.indexOf('@media print{ body.ed-on .ed-dock'));
  assert.ok(!/border-left:\s*[2-9]px/.test(block));
  assert.ok(css.includes('@media print{ body.ed-on .ed-dock{display:none!important} }'));
  assert.ok(Number((/<script src="\/app\/editor\.js\?v=(\d+)"><\/script>/.exec(read('public', 'app', 'index.html')) || [])[1]) >= 21, 'cache-buster moved on');
});


test('S3: each new AI result keeps its own "before" version; a bulk rule fix keeps one first', () => {
  const ai = read('public', 'app', 'editor-ai.js'), chk = read('public', 'app', 'editor-check.js');
  assert.ok(ai.includes('data = r.data; showAll = false; versioned = false; draw(); askNorms();'), 'a new legal check: a new version on its first accepted proposal');
  assert.ok(chk.includes('spell = r.data; doneSpell = {}; versioned = false; drawSpell();'), 'a new spelling result: the same');
  assert.ok(/await J\.api\('\/api\/editor\/docs\/' \+ encodeURIComponent\(o\.id\) \+ '\/versions', \{ method: 'POST', body: \{ label: s\('verRules'\) \} \}\);/.test(chk), '"Hammasini tuzatish" keeps a version first');
});

test('S3 preview: the bundle (b=5) shows a proposed change as decorations; the spelling proposals use it while the panel is open', () => {
  const entry = read('public', 'vendor', 'editor', 'entry.js'), bundle = read('public', 'vendor', 'editor', 'editor-3.31.4.js'), chk = read('public', 'app', 'editor-check.js');
  assert.ok(entry.includes('setPreview: list =>') && entry.includes("new CustomEvent('jai-preview'") && entry.includes(".setMeta('addToHistory', false)"));
  assert.ok(entry.includes('b.pos - a.pos !== p.to - p.from ? null'), 'a change whose words were edited is dropped');
  assert.ok(bundle.includes('ed-pv-del') && bundle.includes('jai-preview') && /build:(\d+)/.test(bundle) && +bundle.match(/build:(\d+)/)[1] >= 5, 'built');
  assert.ok(+((ed.match(/editor-3\.31\.4\.js\?b=(\d+)'/) || [])[1]) >= 5);
  assert.ok(chk.includes('if (!ed.commands.setPreview) return;') && chk.includes("ed.view.dom.addEventListener('jai-preview'"));
  assert.ok(chk.includes('if (spell && !side.hidden && document.body.contains(side))'), 'only while the panel is open');
  assert.ok(css.includes('.ed-doc .ed-pv-ins{background:#DCE8FD'), 'light blue (owner\'s rule)');
  assert.ok(css.includes('body.ed-on .ed-doc .ed-pv{display:none!important}'), 'never printed');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
