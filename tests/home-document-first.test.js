'use strict';
/**
 * S1 of the dashboard plan (owner, 2026-12-22: "user dashboard oynasida hujjat yuklash turadi"; proposals doc
 * "juristAI dashboard: soddalashtirish takliflari", decisions accepted the same day): the home page puts the
 * document first - one large drop zone, "Bo'sh hujjat" and "Hujjatsiz savol berish" as links, the question box
 * behind the second link; the side panel loses the chat list, the usage box is one line, "Shaxsiy / Jamoa" shows
 * only to someone in an active team. Frontend only.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log('  ✓ ' + name); passed++; } catch (e) { console.log('  ✗ ' + name + '\n      ' + e.message); failed++; }
}
console.log('home: document first (S1)');

const views = read('public', 'app', 'views.js');
const app = read('public', 'app', 'app.js');
const html = read('public', 'app', 'index.html');
const css = read('public', 'app', 'app.css');

test('the drop zone is the hero; blank document and question are links; the whole zone picks a file', () => {
  assert.ok(views.includes("q: 'Qaysi hujjat ustida ishlaymiz?'"));
  assert.ok(views.includes('<div class="door door-hero">'));
  assert.ok(views.includes('data-a="door-new">+ \' + esc(hd(\'blank\'))') && views.includes('data-a="door-ask">'));
  assert.ok(views.includes("door.onclick = function (e) { if (!e.target.closest('button')) file.click(); };"));
  // the file input sits outside the zone, so its own click does not bubble back into the zone
  assert.ok(views.includes("'</button></div><input type=\"file\" data-f=\"door-file\""));
});

test('the question box waits hidden behind its link, in both home variants; a skill picked elsewhere opens it', () => {
  assert.ok(views.includes('<div class="home-ask" hidden>'));
  assert.strictEqual((views.match(/doorHtml\(\) \+ ask \+/g) || []).length, 2);
  assert.ok(!/\bcmp\.focus\(\);\n  \};/.test(views) && !views.includes('      lc.focus();\n      return;'), 'no focus on a hidden box');
  assert.ok(views.includes('if (J.homeShowAsk) J.homeShowAsk(); c.setSkill(s.id);'));
});

test('side panel: no chat list, one usage line, the team switch only for a team', () => {
  assert.ok(!html.includes('id="hist"') && !html.includes('class="side-sec"') && html.includes('<div class="side-fill"></div>'));
  assert.ok(app.includes("var box = $('#hist'); if (!box) { markNav(); return; }"));
  assert.ok(app.includes('<a class="usage-line" href="#/hisob"'));
  assert.ok(app.includes("sc.hidden = !team && !J.S.hasTeam;"));
  assert.ok(app.includes("J.api('/api/workspaces').then(function (r) {"));
});

test('design: light blue only, no coloured stripes; cache-busters moved', () => {
  assert.ok(css.includes('.door-hero .door-ic{width:60px;height:60px;border-radius:18px;background:var(--accent-soft)'));
  assert.ok(!/\.door-[a-z]+\{[^}]*border-left:\s*\d/.test(css));
  const ver = (f) => Number((new RegExp(f.replace('.', '\\.') + '\\?v=(\\d+)').exec(html) || [])[1] || 0);
  assert.ok(ver('views.js') >= 25 && ver('app.js') >= 18 && ver('app.css') >= 63, 'cache-busters moved on');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
