'use strict';

/**
 * The day's plan by voice (2026-12-26, src/voice/agenda-commands.js): a day
 * and a time are read out of the sentence with no AI; showing opens the page,
 * adding and moving come back as a filled form and write nothing; a question
 * is not a command.   node tests/agenda.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { parseAgenda, matchRows, runAgenda } = require('../src/voice/agenda-commands');
const vc = require('../src/voice/commands');
const actions = require('../src/voice/actions');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const now = '2026-12-26'; // a Saturday
const p = t => parseAgenda(t, { now });

(async () => {
  console.log("The day's plan");

  await test('what is there: today, tomorrow, a weekday, a date, a week, one kind', () => {
    const cases = [['bugun nima ishlarim bor', now, 1, null], ['Bugun qanday ishlarim bor?', now, 1, null], ["bugungi ishlarimni ko'rsat", now, 1, null], ['ertaga nima bor', '2026-12-27', 1, null],
      ['ertaga sud bormi', '2026-12-27', 1, 'hearing'], ['ertangi uchrashuvlarim', '2026-12-27', 1, 'meeting'], ['dushanba kuni nima ishim bor', '2026-12-28', 1, null], ['5-yanvarda nima bor', '2027-01-05', 1, null],
      ['shu hafta nima ishlarim bor', now, 7, null], ['kelasi hafta sud majlislarim', '2026-12-28', 7, 'hearing'], ['kun tartibi', now, 1, null], ['jadvalimni och', now, 1, null], ['uchrashuvlarim', now, 7, 'meeting'],
      ['что у меня сегодня', now, 1, null], ['какие дела на завтра', '2026-12-27', 1, null], ['расписание', now, 1, null]];
    for (const [t, date, days, only] of cases) assert.deepStrictEqual(p(t), { action: 'show', date, days, only }, t);
  });

  await test('adding: the title, the kind, the day, the hour and the matter as they were said', () => {
    const cases = [["ertaga soat 10 da Karimov ishi bo'yicha sud qo'sh", 'hearing', "Karimov ishi bo'yicha sud", 'Karimov', '2026-12-27', '10:00'], ['ertaga soat 10 da sud bor', 'hearing', 'Sud', null, '2026-12-27', '10:00'],
      ["dushanba kuni soat 3 da mijoz bilan uchrashuv qo'y", 'meeting', 'Mijoz bilan uchrashuv', null, '2026-12-28', '15:00'], ['28-dekabr 14:30 da Aliyev bilan uchrashuv belgila', 'meeting', 'Aliyev bilan uchrashuv', null, '2026-12-28', '14:30'],
      ["ertaga ertalab soat 9 da Karimovga qo'ng'iroq qilishni eslat", 'task', "Karimovga qo'ng'iroq qilish", null, '2026-12-27', '09:00'], ['juma kuni shartnoma muddatini belgila', 'deadline', 'Shartnoma muddati', null, '2027-01-01', null],
      ['5 yanvar soat 10 yarimda sud majlisi yoz', 'hearing', 'Sud majlisi', null, '2027-01-05', '10:30'], ["soat o'n birda sud bor ertaga", 'hearing', 'Sud', null, '2026-12-27', '11:00'],
      ['добавь встречу с клиентом завтра в 15:00', 'meeting', 'Встреча с клиентом', null, '2026-12-27', '15:00'], ['назначь на понедельник в 10 заседание по делу Каримова', 'hearing', 'Заседание по делу Каримова', 'Каримова', '2026-12-28', '10:00']];
    for (const [t, kind, title, matter, date, time] of cases) assert.deepStrictEqual(p(t), { action: 'add', kind, title, matter, date, time }, t);
  });

  await test('moving and marking done: which one, and where to', () => {
    assert.deepStrictEqual(p("bugungi uchrashuvni dushanbaga soat 3 ga ko'chir"), { action: 'move', kind: 'meeting', name: '', fromDate: now, date: '2026-12-28', time: '15:00' });
    assert.deepStrictEqual(p("Karimov sudini 5-yanvarga ko'chir"), { action: 'move', kind: 'hearing', name: 'Karimov', fromDate: null, date: '2027-01-05', time: null });
    assert.deepStrictEqual(p("ertangi sudni soat 11 ga ko'chir"), { action: 'move', kind: 'hearing', name: '', fromDate: '2026-12-27', date: null, time: '11:00' });
    assert.deepStrictEqual(p("Karimov uchrashuvi bo'ldi"), { action: 'done', kind: 'meeting', name: 'Karimov', fromDate: null });
    const rows = [{ id: '1', source: 'agenda', kind: 'hearing', title: 'Karimov sudi', date: '2026-12-27' }, { id: '2', source: 'agenda', kind: 'hearing', title: 'Majlis', matterTitle: 'Pudratchi bilan nizo', date: '2026-12-28' }, { id: '3', source: 'workspace', kind: 'task', title: 'Karimov', date: now }];
    assert.deepStrictEqual(matchRows(p("Karimov sudini 5-yanvarga ko'chir"), rows).map(r => r.id), ['1']);
    assert.deepStrictEqual(matchRows(p("pudratchining sudini 5-yanvarga ko'chir"), rows).map(r => r.id), ['2'], "the matter's name counts too");
  });

  await test('questions and other sentences are not commands; removing only opens the day', () => {
    for (const t of ['bugun', 'bugun ob-havo qanday', 'bugun qonun nima deydi', 'sud muddati qancha', 'sudga ariza yoz', 'ertaga sudga borishim kerakmi', 'shartnoma muddati tugadi nima qilaman', "Muddat o'tdi, sudga bersam bo'ladimi?",
      "Sudga da'vo muddati bugun tugasa nima bo'ladi?", 'Ijara muddati qachon tugaydi']) assert.strictEqual(p(t), null, t);
    const c = vc.parse('ertangi uchrashuvni bekor qil', { place: 'button', voice: true });
    assert.deepStrictEqual([c.kind, c.route.split('=')[0]], ['blocked', '/kun?d']);
  });

  await test('in the catalogue: showing opens at once, a change waits as a form, nothing in Telegram yet', async () => {
    const B = { place: 'button', voice: true };
    const show = vc.parse('bugun nima ishlarim bor', B), add = vc.parse("ertaga soat 10 da Karimov ishi bo'yicha sud qo'sh", B);
    assert.deepStrictEqual([show.kind, show.action], ['open', 'agenda']);
    assert.match(show.route, /^\/kun\?d=\d{4}-\d\d-\d\d$/u);
    assert.deepStrictEqual([add.kind, actions.ruleOf(add).level], ['agenda', 2]);
    assert.strictEqual(vc.parse('bugun nima ishlarim bor', { place: 'telegram' }), null);
    // a matter's note about a hearing stays a note
    assert.strictEqual(vc.parse("Karimov ishiga yozuv: ertaga soat 10 da sud qo'sh", B).kind, 'matter');
    const store = { list: async () => [{ id: 'm1', title: 'Karimov mehnat nizosi', status: 'open', access: 'write' }] };
    const db = { query: async () => { throw new Error('nothing is read or written for a form'); } };
    const out = await vc.run(vc.issue(add, 7), { adminId: 7, store, db });
    assert.deepStrictEqual([out.kind, out.action, out.item.matterId, out.item.time], ['agenda', 'add', 'm1', '10:00']);
    const agenda = { between: async (me, from, to, o) => { assert.ok(from < now && to > now && o.open); return []; } };
    assert.strictEqual((await runAgenda(p("Karimov sudini 5-yanvarga ko'chir"), { adminId: 7, agenda, now })).none, true);
  });

  await test('wiring: routes behind the login and the same origin; the page writes nothing before [Saqlash]', () => {
    const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const src = rd('src/agenda/agenda.js');
    for (const r of ["app.get('/api/agenda', requireAuth", "app.post('/api/agenda', ...W", "app.patch('/api/agenda/:id', ...W", "app.delete('/api/agenda/:id', ...W"]) assert.ok(src.includes(r), r);
    assert.ok(rd('src/api/server.js').includes("require('../agenda/agenda').mountAgendaRoutes(app, { pool, requireAuth"));
    const page = rd('public/app/agenda.js');
    assert.ok(!/innerHTML[^;]*(?:x\.title|matterTitle\))/.test(page), 'names go in as text');
    assert.ok(/<script src="\/app\/agenda\.js\?v=\d+"><\/script>/.test(rd('public/app/index.html')));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
