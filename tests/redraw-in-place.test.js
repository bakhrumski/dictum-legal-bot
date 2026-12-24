/* The owner 2026-12-24 ("Davom et"): the remaining places that opened a whole page again after a click -
   Murojaatlar (staff), the editor reopening a document, Boshqaruv tabs - now redraw in place. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }
const q = read('public', 'app', 'queue.js'), ed = read('public', 'app', 'editor.js'), adm = read('public', 'app', 'admin.js');

test('Murojaatlar: after an action the request is drawn again in place, keeping the scroll', () => {
  assert.ok(q.includes('J.viewQueueItem = async function (id, refresh) {'));
  assert.ok(!/J\.toast\([^;]*\);[^\n]*J\.viewQueueItem\(id\);/.test(q), 'every action refreshes in place');
  assert.ok((q.match(/J\.viewQueueItem\(id, true\)/g) || []).length >= 9);
  assert.ok(q.includes('if (old && sc) sc.scrollTop = y;'));
  assert.ok(q.includes("J.route(/^\\/navbat\\/(\\d+)$/, function (id) { J.viewQueueItem(id); });"), 'opening from the list is unchanged');
});
test('Editor: a document opened again comes back at the place the reader was', () => {
  assert.ok(ed.includes('function reopenAt(id) {'));
  const body = ed.slice(ed.indexOf('J.viewEditor = async function (id) {'), ed.indexOf('J.route(/^\\/muharrir\\/taklif'));
  assert.ok(!body.includes('J.viewEditor(id)'), 'inside the editor every reopen goes through reopen()');
  assert.ok(ed.includes('requestAnimationFrame(put); setTimeout(put, 700);'));
});
test('Boshqaruv: a tab or refresh keeps the section height while it loads', () => {
  assert.ok(adm.includes("if (body.offsetHeight) body.style.minHeight = body.offsetHeight + 'px';"));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
