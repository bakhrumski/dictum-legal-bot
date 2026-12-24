/* The owner 2026-12-24: "Soha tanlanganda, sohalar paneli yo'qolmasin, tanlangan holicha qolaversin. Faqatgina pastdagi
   hujjat yuklash, amallar, sidebar moslashishi kerak." The field chips stay on the home page with the chosen one marked. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const views = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'views.js'), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }

test('the field chips have no hidden state: they stay on the page after a pick', () => {
  assert.ok(views.includes(`var chips = '<div class="rv-pick">'`));
  assert.ok(!views.includes('rv-change'), 'no "O‘zgartirish" link that opened and closed them');
});
test('the chosen field is marked', () => {
  assert.ok(views.includes("(r === rv ? ' on' : '')"));
});
test('a pick redraws the page under the chips and the side menu, keeping the scroll; the same field does nothing', () => {
  assert.ok(views.includes('if (b.dataset.r === rv) return;'));
  assert.ok(views.includes('J.setPersona(b.dataset.r, true); J.redrawNav(); J.viewHome();'));
  assert.ok(views.includes('if (sc) sc.scrollTop = y;'));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
