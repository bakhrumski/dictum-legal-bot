'use strict';

/**
 * The day's plan on a real database (src/agenda/agenda.js, migration 058):
 * whose rows a person sees and may change, days, times, overdue, a client
 * still sees only what was marked. Needs TEST_DATABASE_URL (throwaway) with
 * the migrations applied.
 */
const assert = require('assert');
if (!process.env.TEST_DATABASE_URL) { console.log('  (skipped: TEST_DATABASE_URL not set)'); process.exit(0); }
if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) { console.error('refusing to run against what looks like production'); process.exit(1); }
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const { pool } = require('../src/database/db');
const { createAgenda, today, addDays } = require('../src/agenda/agenda');
const { createPortal } = require('../src/matters/portal');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
(async () => {
  console.log("The day's plan (database)");
  const a = createAgenda({ db: pool }), made = [];
  const mk = async () => { const id = (await pool.query("INSERT INTO admins (username, password, full_name, role) VALUES ($1, 'x', 'Sinov', 'user') RETURNING id", [`ag_${Math.floor(Math.random() * 1e9)}`])).rows[0].id; made.push(id); return id; };
  const me = await mk(), other = await mk(), t = today();
  const gone = p => assert.rejects(p, e => e.status === 404);
  try {
    const m = (await pool.query("INSERT INTO matters (owner_id, title) VALUES ($1, 'Karimov nizosi') RETURNING id", [me])).rows[0].id;
    let hearing, meeting;
    await test('own rows and rows of a matter, by the hour; tomorrow is not today', async () => {
      meeting = await a.add(me, { title: 'Mijoz bilan uchrashuv', kind: 'meeting', date: t, time: '14:30' });
      hearing = await a.add(me, { title: 'Sud majlisi', kind: 'hearing', date: t, time: '10:00', matterId: m });
      await a.add(me, { title: 'Muddat', kind: 'deadline', date: t });
      await a.add(me, { title: 'Ertangi', kind: 'task', date: addDays(t, 1) });
      const p = await a.plan(me);
      assert.deepStrictEqual(p.items.map(x => [x.time, x.title, x.matterTitle]), [['10:00', 'Sud majlisi', 'Karimov nizosi'], ['14:30', 'Mijoz bilan uchrashuv', null], [null, 'Muddat', null]]);
      assert.strictEqual((await a.plan(me, { days: 2 })).items.length, 4);
      assert.strictEqual(p.today, t);
    });
    await test('nobody else sees or changes them', async () => {
      assert.deepStrictEqual((await a.plan(other)).items, []);
      await gone(a.change(meeting.id, other, { done: true })); await gone(a.change(hearing.id, other, { done: true }));
      await gone(a.remove(meeting.id, other)); await gone(a.add(other, { title: 'Begona', date: t, matterId: m }));
      await gone(a.change('not-an-id', me, {}));
    });
    await test('moved, marked done and taken back; what was is returned; wrong values are refused', async () => {
      const r = await a.change(meeting.id, me, { date: addDays(t, 2), time: '15:00' });
      assert.deepStrictEqual([r.item.date, r.item.time, r.item.title, r.was.date, r.was.time], [addDays(t, 2), '15:00', 'Mijoz bilan uchrashuv', t, '14:30']);
      assert.strictEqual((await a.change(meeting.id, me, { done: true })).item.done, true);
      assert.strictEqual((await a.change(meeting.id, me, { done: false })).item.done, false);
      assert.strictEqual((await a.change(meeting.id, me, { time: null })).item.time, null);
      for (const bad of [{ title: 'x', date: t }, { title: 'Yaxshi', date: '2026-02-30' }, { title: 'Yaxshi', date: t, time: '25:00' }]) await assert.rejects(a.add(me, bad), e => e.status === 400);
    });
    await test('what was not done stays as overdue until it is done', async () => {
      const x = await a.add(me, { title: 'Ishonchnoma', kind: 'task', date: addDays(t, -2) });
      assert.deepStrictEqual((await a.plan(me)).late.map(y => y.id), [x.id]);
      await a.change(x.id, me, { done: true });
      assert.deepStrictEqual((await a.plan(me)).late, []);
    });
    await test('the matter page and its client: the same rows, the client only what was marked', async () => {
      const portal = createPortal({ db: pool });
      const d = (await portal.panel(m, me)).deadlines;
      assert.deepStrictEqual(d.map(y => [y.title, y.time, y.clientVisible]), [['Sud majlisi', '10:00', false]]);
      await pool.query('INSERT INTO matter_clients (matter_id, client_id) VALUES ($1, $2)', [m, other]);
      assert.deepStrictEqual((await portal.clientView(m, other)).deadlines, []);
      await portal.updateDeadline(m, hearing.id, me, { clientVisible: true });
      assert.deepStrictEqual((await portal.clientView(m, other)).deadlines.map(y => y.title), ['Sud majlisi']);
      assert.deepStrictEqual((await a.plan(other)).items, [], "a client's plan does not hold the lawyer's rows");
    });
    await test('a closed matter leaves the plan; a deleted account takes its own rows', async () => {
      await pool.query("UPDATE matters SET status = 'closed' WHERE id = $1", [m]);
      assert.ok(!(await a.plan(me)).items.some(x => x.id === hearing.id));
      await require('../src/matters/store').deleteAccountMatters(pool, me);
      assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM matter_deadlines WHERE owner_id = $1', [me])).rows[0].n, 0);
    });
  } finally {
    await pool.query('DELETE FROM matters WHERE owner_id = ANY($1)', [made]);
    await pool.query('DELETE FROM admins WHERE id = ANY($1)', [made]);
    await pool.end();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
