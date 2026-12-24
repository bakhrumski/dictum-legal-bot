/* The home page's "Davom ettirish" follows the person's field (the owner 2026-12-24: "user tepada role ni tanlaganda
   pastdagi davom ettirish har bir role ga/userga moslashishi kerak"): a Buxgalter, HR or Tadbirkor sees the chats of
   that field, documents and matters always; Fuqaro, Yurist and Firma see every chat. Hidden chats are one link away. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const R = require('../public/js/role-topics.js');
const { createSearch } = require('../src/search/routes.js');
let passed = 0, failed = 0;
async function test(name, fn) { try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }

(async () => {
  // the owner's screenshot: a Buxgalter saw old traffic-fine chats
  const shot = [
    { kind: 'chat', title: 'Qanday mutaxassislar malakali mutaxassis hisoblanadi?' },
    { kind: 'chat', title: 'Soliq tolaş' },
    { kind: 'chat', title: 'qizildan ötib ketdim. Endi nima böladi?' },
    { kind: 'chat', title: 'qizildan ötib ketsa jarimasi qança?' },
    { kind: 'editor', title: 'Ijara shartnomasi' },
  ];

  await test('Buxgalter: the tax chat and the document stay, the traffic-fine chats go', () => {
    assert.deepStrictEqual(R.pick('acct', shot).map(x => x.title), ['Soliq tolaş', 'Ijara shartnomasi']);
  });

  await test('both alphabets, apostrophe forms and Russian', () => {
    for (const t of ["Soliq to'lash", 'Soliq toʻlash', 'QQS qaytarish', 'Отчёт по НДС', 'ish haqi hisoblash']) assert.ok(R.matches('acct', t), t);
    for (const t of ["Mehnat ta'tili necha kun?", 'Ishdan boʻshatish tartibi', 'Приказ об отпуске']) assert.ok(R.matches('hr', t), t);
    for (const t of ["MChJ ustaviga o'zgartirish", 'Договор аренды офиса']) assert.ok(R.matches('biz', t), t);
  });

  await test('short words count only as whole words ("stir" is not "istirohat", "inn" not "dinner")', () => {
    assert.ok(!R.matches('acct', 'istirohat kunlari'));
    assert.ok(R.matches('acct', 'STIR olish'));
    assert.ok(!R.matches('biz', 'qizildan ötib ketsa jarimasi qança?'), 'a traffic fine is not business');
  });

  await test('Fuqaro, Yurist, Firma and no field keep every chat', () => {
    for (const r of ['citizen', 'lawyer', 'firm', null, undefined]) { assert.ok(!R.filters(r)); assert.strictEqual(R.pick(r, shot).length, shot.length); }
  });

  await test('the server gives more items when asked (8 by default, at most 30)', async () => {
    const seen = [];
    const db = { query: async (sql, params) => { seen.push(params[1]); return { rows: [] }; } };
    const s = createSearch({ db });
    await s.recent(1); assert.ok(seen.every(n => n === 8)); seen.length = 0;
    await s.recent(1, '30'); assert.ok(seen.every(n => n === 30)); seen.length = 0;
    await s.recent(1, '999'); assert.ok(seen.every(n => n === 30)); seen.length = 0;
    await s.recent(1, 'x'); assert.ok(seen.every(n => n === 8));
  });

  await test('the page: the home list gets the field, asks for 30, keeps "fresh home" on everything, links all chats', () => {
    const f = read('public', 'app', 'find.js'), v = read('public', 'app', 'views.js'), h = read('public', 'app', 'index.html');
    assert.ok(v.includes("{ max: 5, role: J.roleView ? J.roleView() : null,"));
    assert.ok(f.includes("J.api('/api/recent' + (withRole ? '?n=30' : ''))"));
    assert.ok(f.includes('if (opts.onItems) opts.onItems(all.slice(0, opts.max || 8));'), 'a field with no chats is not a new account');
    assert.ok(f.includes('href="#/suhbatlar"'));
    assert.ok(h.indexOf('/js/role-topics.js?v=') > h.indexOf('/js/uz-alphabet.js?v=') && h.indexOf('/js/role-topics.js?v=') < h.indexOf('/app/find.js?v='));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
