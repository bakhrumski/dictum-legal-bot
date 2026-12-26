/* The owner 2026-12-24 (a screen recording of the home page): "tugmalar bosilganda elementlar baribir yo'qolyapti.
   Keyin sayt sekin ishlayapti." A field pick no longer opens the home page again - the chips and "Davom ettirish"
   stay and change in place, from the list already read; the app's versioned files are kept by the browser for a day. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }
const views = read('public', 'app', 'views.js'), find = read('public', 'app', 'find.js'), start = read('public', 'app', 'start.js'), server = read('src', 'api', 'server.js');

test('a field pick changes the home page in place: no new page, no wait for the server', () => {
  const at = views.indexOf("$$('.rv-pick [data-r]', lean).forEach(function (b) {");
  const pick = views.slice(at, views.indexOf('});\n      });', at));
  assert.ok(at > 0 && !pick.includes('J.viewHome()'), 'the home page is not drawn again');
  assert.ok(pick.includes("x.classList.toggle('on', x === b)"), 'the mark moves to the new field');
  assert.ok(pick.includes('J.redrawNav()'), 'the side menu follows');
  assert.ok(pick.includes('J.recentRole(rc, rv)'), 'the list is drawn again from what was read');
});
test('"Davom ettirish" keeps the last 30 it read and draws another field from them', () => {
  assert.ok(find.includes("J.api('/api/recent' + (withRole ? '?n=30' : ''))"));
  assert.ok(find.includes('host._recent = { all: all, opts: opts };'));
  assert.ok(find.includes('J.recentRole = function (host, role) {'));
});
test('someone who has worked before sees the chips and the list at once, not after the server answers', () => {
  assert.ok(start.includes("localStorage.setItem('jai-worked', '1')"));
  assert.ok(views.includes("worked = worked || localStorage.getItem('jai-worked') === '1'"));
  assert.ok(views.includes('var can = allowed && !worked && !J.isStaff() && J.startText;'));
});
test('the app\'s versioned files are kept for a day; others are checked as before', () => {
  assert.ok(server.includes("/^\\/app\\//.test(req.path) && req.query && typeof req.query.v === 'string'"));
  assert.ok(server.includes("res.setHeader('Cache-Control', 'public, max-age=86400');"));
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
