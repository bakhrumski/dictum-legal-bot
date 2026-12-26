'use strict';

/**
 * Voice commands a period (2026-12-26, owner: a monthly limit for each user):
 * the number of a plan, what one command is, when it counts and when it is
 * given back, the live session and its recording counted once, the socket
 * refused at the limit, what the page shows. The lock and the real rows:
 * tests/tariff-race.db.test.js. No network, no database.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const quiet = { log() {}, warn() {} };
const ledger = require('../src/rag/tariff-ledger');
const { createCommandLimit, limitOf, secondsOf, clock, refusal } = require('../src/voice/command-limit');

/** The ledger's few functions the limit uses, over a list of rows. */
function fakeLedger(ent) {
  const rows = [];
  const db = { async query(sql, p) {
    if (/INSERT INTO tariff_usage/.test(sql)) { rows.push({ admin: p[0], endpoint: p[1], units: p[2], period: p[3], key: p[5], request: p[7], status: 'reserved' }); return { rows: [] }; }
    if (/SET status = 'committed', credits/.test(sql)) { const r = rows.find(x => x.key === p[0] && x.status === 'reserved'); if (r) { r.status = 'committed'; r.units = p[1]; } return { rowCount: r ? 1 : 0 }; }
    throw new Error('unexpected: ' + sql);
  } };
  const of = id => ({ kind: 'paid', plan: 'silver', period: { id: 5, ends_at: '2027-01-20T00:00:00Z' }, subjects: ['a:' + id], ...(typeof ent === 'function' ? ent(id) : ent) });
  let chain = Promise.resolve();
  return { rows, db, ledger: {
    resolveEntitlement: async (c, who) => of(who.adminId),
    usedUnits: async (c, ids, service) => { assert.strictEqual(service, 'voice'); return rows.filter(r => ids.includes(r.period) && r.status !== 'released').reduce((n, r) => n + r.units, 0); },
    withLock: (who, fn) => { const run = chain.then(() => fn(db)); chain = run.catch(() => {}); return run; },
    release: async (key) => { const r = rows.find(x => x.key === key && x.status === 'reserved'); if (r) r.status = 'released'; return !!r; },
  } };
}
const make = (ent) => { const f = fakeLedger(ent); return { ...f, limit: createCommandLimit({ ledger: f.ledger, db: f.db, log: quiet }) }; };

(async () => {
  console.log('voice commands: the limit of a period');

  await test('minutes for each plan, as the other limits grow (1 / 3 / 5); the environment changes one at once; the quotas that are sold are as they were', () => {
    assert.deepStrictEqual(['sinov', 'silver', 'gold', 'platinum'].map(p => limitOf(p, {}) / 60), [3, 50, 150, 250]);
    assert.deepStrictEqual(['80', '2.5', '2,5', '0', 'many', '-3', ' '].map(v => limitOf('silver', { VOICE_LIMIT_SILVER: v })), [4800, 150, 150, 0, 3000, 3000, 3000], 'minutes; not a number: the catalogue');
    assert.ok(!ledger.SERVICES.includes('voice') && ledger.PLAN_CATALOG.silver.quotas.voice === undefined);
    // what a plan's minutes cost when all are used: under 5 % of its price
    for (const p of ledger.PAID_PLAN_ORDER) {
      const usd = limitOf(p, {}) / 60 * ledger.VOICE_COMMANDS.minuteUsd;
      assert.ok(usd * ledger.PLANNING.uzsPerUsd < ledger.PLAN_CATALOG[p].priceUzs * 0.05, `${p}: $${usd}`);
    }
  });

  await test('counted in whole seconds of sound; written as minutes', () => {
    assert.deepStrictEqual([0, 0.4, 2.4, 3, 10.02, 34.1].map(secondsOf), [1, 1, 3, 3, 10, 35]);
    assert.deepStrictEqual([0, 9, 60, 185, 3000].map(clock), ['0:00', '0:09', '1:00', '3:05', '50:00']);
    const J = { lang: 'uz' };
    const src = read('public', 'app', 'command.js');
    new Function('J', src.match(/ {2}J\.voiceTime = function[\s\S]*?\n {2}\};/u)[0] + src.match(/ {2}J\.voiceClock = .*/u)[0])(J);
    assert.deepStrictEqual([3000, 272, 18, 0].map(J.voiceTime), ['50 daqiqa', '4 daqiqa 32 soniya', '18 soniya', '0 soniya']);
    J.lang = 'ru'; assert.strictEqual(J.voiceTime(90), '1 мин 30 сек');
    assert.deepStrictEqual([0, 185, 3000].map(J.voiceClock), [0, 185, 3000].map(clock), 'the page writes them as the server does');
  });

  await test('held before the engine is called, kept when heard with its real length, given back when nothing was heard', async () => {
    const t = make();
    const a = await t.limit.take(7, { endpoint: '/api/voice/live', requestId: 'r1' });
    assert.deepStrictEqual([a.ok, t.rows[0].units, t.rows[0].status, t.rows[0].request], [true, 35, 'reserved', 'r1']);
    const after = await t.limit.liveEnded(7, a, { seconds: 3.4, heard: true, answered: true });
    assert.deepStrictEqual([after.used, after.left, t.rows[0].units, t.rows[0].status], [4, 2996, 4, 'committed']);
    const b = await t.limit.take(7, {});
    await t.limit.liveEnded(7, b, { seconds: 4, heard: false, answered: false });
    assert.deepStrictEqual([t.rows[1].status, (await t.limit.state(7)).used], ['released', 4]);
    const c = await t.limit.take(7, {});
    await t.limit.liveEnded(7, c, { seconds: 30, heard: false, answered: false });
    assert.deepStrictEqual([t.rows[2].status, t.rows[2].units], ['committed', 30], 'half a minute of silence was paid for');
  });

  await test('ten at once with nine seconds left: one passes, holds the nine and is finished; the refusal says how much and until when', async () => {
    const t = make();
    t.rows.push({ period: 5, units: 2991, status: 'committed', key: 'old' });
    const all = await Promise.all(Array.from({ length: 10 }, () => t.limit.take(7, {})));
    assert.strictEqual(all.filter(x => x.ok).length, 1);
    const no = all.find(x => !x.ok);
    assert.deepStrictEqual([no.key, no.state.left, no.state.limit, no.state.endsAt], [null, 0, 3000, '2027-01-20T00:00:00Z']);
    const end = await t.limit.liveEnded(7, all.find(x => x.ok), { seconds: 12, heard: true, answered: true });
    assert.deepStrictEqual([end.used, end.left], [3003, 0]);
    assert.match(refusal(end, 'uz').message, /tugadi \(50:00 \/ 50:00\)/u);
    assert.match(refusal(no.state, 'ru').message, /исчерпан \(50:00 \/ 50:00\)/u);
  });

  await test('live text that broke off after it was heard: its recording is the same sound; the next recording is a new one', async () => {
    const t = make();
    const a = await t.limit.take(7, {});
    await t.limit.liveEnded(7, a, { seconds: 3, heard: true, answered: false });
    const r = await t.limit.takeRecording(7, 3);
    assert.deepStrictEqual([r.ok, r.key, r.state.used, t.rows.length], [true, null, 3, 1]);
    const again = await t.limit.takeRecording(7, 3);
    assert.ok(again.key); assert.deepStrictEqual([t.rows.length, t.rows[1].units], [2, 3]);
    // the live session heard nothing (given back): the recording is counted itself
    const b = await t.limit.take(8, {});
    await t.limit.liveEnded(8, b, { seconds: 2, heard: false, answered: false });
    assert.ok((await t.limit.takeRecording(8, 2)).key);
    // a long recording after a short live session pays the rest
    const c = await t.limit.take(9, {});
    await t.limit.liveEnded(9, c, { seconds: 5, heard: true, answered: false });
    const rest = await t.limit.takeRecording(9, 28);
    assert.deepStrictEqual([rest.rest, rest.held], [23, 23]);
  });

  await test('staff are not metered; the Sinov is given once; VOICE_LIMIT=off; a database that does not answer does not stop a command', async () => {
    const staff = make({ kind: 'staff' });
    assert.deepStrictEqual([await staff.limit.state(1), (await staff.limit.take(1, {})).ok, staff.rows.length], [null, true, 0]);
    const trial = make({ kind: 'trial', plan: 'sinov', period: undefined, periods: [{ id: 3 }, { id: 4 }] });
    trial.rows.push({ period: 4, units: 160, status: 'committed', key: 'x' });
    const s = await trial.limit.state(1);
    assert.deepStrictEqual([s.once, s.limit, s.left, s.endsAt], [true, 180, 20, null]);
    const fresh = make({ kind: 'none', plan: undefined, period: undefined, reason: 'no_plan' });
    assert.deepStrictEqual([(await fresh.limit.state(1)).left], [180], 'a new account sees the Sinov it has not used');
    process.env.VOICE_LIMIT = 'off';
    const off = make(); assert.deepStrictEqual([await off.limit.state(1), (await off.limit.take(1, {})).ok, off.rows.length], [null, true, 0]);
    delete process.env.VOICE_LIMIT;
    const broken = createCommandLimit({ ledger: { withLock: async () => { throw new Error('down'); }, resolveEntitlement: async () => { throw new Error('down'); } }, db: {}, log: quiet });
    assert.deepStrictEqual([await broken.state(1), (await broken.take(1, {})).ok], [null, true]);
  });

  await test('a live session ends once: its result says what is left; closed without one, the sound is still counted', async () => {
    const { createConversation } = require('../src/voice/live-speech');
    const talk = () => {
      const ends = [], out = [], ss = [], ws = new EventEmitter();
      ws.readyState = 1; ws.send = t => out.push(JSON.parse(t)); ws.close = () => { if (ws.readyState === 1) { ws.readyState = 3; ws.emit('close'); } };
      createConversation(ws, { adminId: 7, log: quiet, settleMs: 30, describe: async () => null, onEnd: async (e) => { ends.push(e); return { left: 4 }; },
        openSession: () => { const s = new EventEmitter(); let t = ''; Object.assign(s, { text: () => t, pending: () => false, audio() {}, finish() {}, close() {}, hear(x) { t = x; s.emit('text', x); } }); ss.push(s); return s; } });
      return { ws, ends, out, ss };
    };
    const a = talk();
    a.ws.emit('message', Buffer.alloc(64000), true); a.ss[0].hear('hujjatlarimni och');
    a.ws.emit('message', Buffer.from('{"type":"end","fast":true}'), false);
    await new Promise(r => setTimeout(r, 20));
    assert.deepStrictEqual(a.ends, [{ seconds: 2, heard: true, answered: true }]);
    assert.deepStrictEqual(a.out[a.out.length - 1].voice, { left: 4 });
    const b = talk();
    b.ws.emit('message', Buffer.alloc(32000), true); b.ss[1].hear('назад'); b.ws.close();
    assert.deepStrictEqual(b.ends, [{ seconds: 1, heard: true, answered: false }]);
  });

  await test('the other counters leave voice commands out; the page says few are left, none are left, and takes a typed command', () => {
    const tiers = read('src', 'rag', 'subscription-tiers.js');
    assert.ok(/'\/api\/voice\/%'\s+THEN 0/u.test(tiers) && tiers.includes("AND service IS DISTINCT FROM 'voice'"));
    assert.strictEqual((read('src', 'sales', 'agents.js').match(/IS DISTINCT FROM 'voice'/gu) || []).length, 2);
    const server = read('src', 'api', 'server.js');
    assert.ok(server.includes("u.admin_id = a.id AND u.service IS DISTINCT FROM 'voice'") && server.includes('voiceLimit.takeRecording(req.session.adminId, measured)') && server.includes('limit: voiceLimit'));
    const page = read('public', 'app', 'command.js');
    for (const k of ['left', 'over', 'overOnce', 'overTill', 'plans']) assert.strictEqual((page.match(new RegExp(`[ ,]${k}: '`, 'gu')) || []).length, 3, k);
    assert.strictEqual((read('public', 'app', 'i18n.js').match(/'ac\.svc\.voice':/gu) || []).length, 3);
    assert.ok(read('public', 'app', 'views.js').includes("'draft', 'voice']"));
    assert.strictEqual((read('public', 'app', 'i18n.js').match(/'pl\.f\.vcmd':/gu) || []).length, 3);
    assert.ok(server.includes('voiceSeconds: Object.fromEntries') && read('public', 'app', 'onboarding.js').includes('J.commandOn()) f.push(t(\'pl.f.vcmd\''));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
