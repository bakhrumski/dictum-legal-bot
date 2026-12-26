/* The owner 2026-12-24: "tugma bosilganda elementlari joyi o'zgarib ketyapti (bitta element yo'qolgani hisobiga o'sha
   joyga o'tib ketyapti) ... izohli matnlar ko'p ularni ham minimallashtirish kerak". A button that hides an element
   leaves its place; the page texts are one short line. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }
const css = read('public', 'app', 'app.css'), ed = read('public', 'app', 'editor.js'), views = read('public', 'app', 'views.js');

test('a hidden .keep element keeps its place (unseen, not clickable)', () => {
  assert.ok(css.includes('.keep[hidden]{display:inline-flex!important;visibility:hidden;pointer-events:none}'));
  assert.ok(css.indexOf('[hidden]{display:none!important}') < css.indexOf('.keep[hidden]'), 'the more specific rule wins');
});

test('home: "Hujjatsiz savol berish" leaves its place when it opens the box, so "Bo‘sh hujjat" stays put', () => {
  assert.ok(views.includes('<button type="button" class="link keep" data-a="door-ask">'));
});

test('editor: the panel button never hides (it opens and closes the panel); the panel\'s back button keeps its place', () => {
  assert.ok(ed.includes('data-a="dock" aria-pressed="false"') && !ed.includes('dockBtn.hidden ='));
  assert.ok(ed.includes("dockBtn.classList.toggle('on', open)"));
  assert.ok(ed.includes('class="pill sm ghost ed-dback keep" data-a="dock-home" hidden'));
  assert.ok(css.includes('.ed-st{min-width:8em}'), 'saving / saved keep one width');
});

test('editor: the panel button shows when the panel is open', () => {
  assert.ok(css.includes('.ed-top .pill.ghost[aria-pressed="true"]{background:var(--accent-soft);border-color:var(--cta);color:var(--cta-dark)}'));
  assert.ok(ed.includes("dockBtn.setAttribute('aria-pressed', open ? 'true' : 'false')"));
});

test('page texts are short: no lead of more than 90 letters on the pages that were cut', () => {
  const keys = [['library.js', 'lead'], ['matters.js', 'lead'], ['tools.js', 'lead'], ['firm-kb.js', 'lead'], ['contract.js', 'sub'], ['playbook.js', 'sub'],
    ['tabular.js', 'sub'], ['editor-draft.js', 'lead'], ['adaptive.js', 'lead'], ['queue.js', 'leadStaff'], ['queue.js', 'leadMaster']];
  for (const [f, k] of keys) {
    const src = read('public', 'app', f), re = new RegExp("(?:^|[\\s{,])['\"]?" + k + "['\"]?\\s*:\\s*'((?:[^'\\\\]|\\\\.)*)'", 'g');
    let m, n = 0;
    while ((m = re.exec(src))) { n++; assert.ok(m[1].length <= 90, f + ' ' + k + ': ' + m[1]); }
    assert.ok(n > 0, f + ' ' + k);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
