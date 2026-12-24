/* The owner 2026-12-24 ("tugmalarni bosganda kerakli elementlar yo'qolmasidan mos elementlarga tezda o'tishi"; "Boshla"):
   on Hujjatlarim and Firma bazasi a tab changes only the part under the tabs - the page is not drawn again. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }
const lib = read('public', 'app', 'library.js'), kb = read('public', 'app', 'firm-kb.js'), ed = read('public', 'app', 'editor.js');

test('Hujjatlarim: a tab click shows the new tab in the pane, it does not open the page again', () => {
  assert.ok(lib.includes("show(b.dataset.tab); };"));
  assert.ok(!/b\.onclick = function \(\) \{[^}]*J\.viewDocs\(/.test(lib), 'no J.viewDocs from a tab click');
  assert.ok(lib.includes("x.setAttribute('aria-selected', on ? 'true' : 'false')"), 'the tabs mark the new one in place');
});
test('Hujjatlarim: the pane keeps its height while the new list loads, and a late answer for an old tab is dropped', () => {
  assert.ok(lib.includes("pane.style.minHeight = pane.offsetHeight ? pane.offsetHeight + 'px' : '';"));
  assert.ok(lib.includes('if (gen !== shown) return;'));
  assert.ok(ed.includes('if (!box) return; // the Hujjatlarim pane shows another tab by now'));
});
test('Hujjatlarim: a dropped file is read on the uploaded tab only', () => {
  assert.ok(lib.includes("J.bindDocDrop($('.lib-up', pane),"));
});
test('Firma bazasi: a tab or another base changes only the part under the tabs', () => {
  assert.ok(kb.includes("keepWs(cur.id); content(); };"));
  assert.ok(!kb.includes('tab = b.dataset.tab; draw();'), 'no redraw of the select and the tabs');
  assert.ok(kb.includes("box.style.minHeight = box.offsetHeight ? box.offsetHeight + 'px' : '';"));
  assert.ok(kb.includes('if (g !== gen) return; // another tab or base is showing by now'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
