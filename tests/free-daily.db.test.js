'use strict';

/**
 * The bot's free daily question (B1, src/rag/free-daily.js) on a real
 * Postgres: who gets it, one a Tashkent day, before the Sinov, a released
 * answer does not use the day up, one answer at a time, the per-person and
 * total monthly caps read from the usage ledger (unknown cost never $0), a
 * paid plan untouched, and nothing free without a membership check.
 *
 * Needs TEST_DATABASE_URL pointing at a THROWAWAY database; skips without
 * it, refuses a hosted one.
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/jai PGSSL=disable node tests/free-daily.db.test.js
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

if (!process.env.TEST_DATABASE_URL) {
  console.log('free daily (db): skipped, TEST_DATABASE_URL not set');
  process.exit(0);
}
if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) {
  console.error('refusing to run against what looks like a hosted database');
  process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
for (const k of ['FREE_DAILY', 'FREE_DAILY_USER_USD', 'FREE_DAILY_TOTAL_USD', 'FREE_DAILY_UNKNOWN_CALL_USD', 'TELEGRAM_CHANNEL_GATE_ON_ERROR']) delete process.env[k];

const { pool } = require('../src/database/db');
const tiers = require('../src/rag/subscription-tiers');
const ledger = require('../src/rag/tariff-ledger');
const economy = require('../src/services/telegram-economy');
const free = require('../src/rag/free-daily');
const texts = require('../src/bot/tariff-texts');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

const rnd = () => Math.floor(Math.random() * 1e9);
const newTg = () => 710000000 + rnd() % 1e8;
const made = { admins: [], subjects: [], requests: [] };

async function ensureSchema() {
  await pool.query(`CREATE TABLE IF NOT EXISTS admins (id serial PRIMARY KEY, username varchar(100) UNIQUE, password text, full_name text, role varchar(20) DEFAULT 'user', telegram_chat_id bigint, telegram_user_id bigint)`);
  for (const col of ['created_at timestamptz DEFAULT now()', 'telegram_username varchar(100)', 'tariff_plan varchar(20)', 'tariff_starts_at timestamptz', 'tariff_expires_at timestamptz',
    'channel_verified_at timestamptz', 'survey_completed_at timestamptz', 'free_gate_since timestamptz']) {
    await pool.query(`ALTER TABLE admins ADD COLUMN IF NOT EXISTS ${col}`);
  }
  await tiers.initSubscriptionSchema();
  await pool.query(fs.readFileSync(path.join(__dirname, '../migrations/20261004_013_tariff_periods.sql'), 'utf8'));
  await pool.query(fs.readFileSync(path.join(__dirname, '../migrations/20261021_017_one_time_credits.sql'), 'utf8'));
  // the pool's own index; applying it twice changes nothing
  const mig = fs.readFileSync(path.join(__dirname, '../migrations/20261204_051_free_daily.sql'), 'utf8');
  await pool.query(mig);
  await pool.query(mig);
  await require('../src/rag/llm-spend-log').initSpendLog();
}

async function makeUser({ plan = null, telegramUserId = null } = {}) {
  const r = await pool.query(
    `INSERT INTO admins (username, password, full_name, role, tariff_plan, tariff_starts_at, tariff_expires_at, telegram_user_id, channel_verified_at, survey_completed_at, free_gate_since)
     VALUES ($1, 'x', 'Free Daily Test', 'user', $2, $3, $4, $5, NOW(), NOW(), NOW()) RETURNING id`,
    [`fd_${Date.now()}_${rnd()}`, plan, plan ? new Date(Date.now() - 864e5) : null, plan ? new Date(Date.now() + 20 * 864e5) : null, telegramUserId]);
  made.admins.push(r.rows[0].id);
  return r.rows[0].id;
}

/** AI calls of one request in the usage ledger: known costs and calls whose cost is unknown. */
async function spend(requestId, { known = [], unknown = 0, skipped = 0, at = new Date() } = {}) {
  made.requests.push(requestId);
  const row = (cost, status) => pool.query(
    `INSERT INTO llm_spend_log (ts, day, month, model, stage, cost_usd, request_id, status) VALUES ($1::timestamptz, ($1::timestamptz)::date, to_char($1::timestamptz, 'YYYY-MM'), 'test-model', 'answer', $2, $3::uuid, $4)`,
    [at, cost, requestId, status]);
  for (const c of known) await row(c, 'success');
  for (let i = 0; i < unknown; i++) await row(null, 'success');
  for (let i = 0; i < skipped; i++) await row(null, 'skipped');
}

const poolRows = async (subject) => (await pool.query(
  `SELECT status, period_id, meta, request_id FROM tariff_usage WHERE subject = $1 AND meta->>'pool' = 'daily_free' ORDER BY id`, [subject])).rows;

// membership as the bot would report it, per Telegram user
const members = new Map();
const asMember = (tg, member = true) => { members.set(String(tg), member); free._resetForTests(); };
let memberCalls = 0;
const register = () => free.setMembershipCheck(async (id) => { memberCalls++; return { member: members.has(String(id)) ? members.get(String(id)) : false }; }, { channel: '@test_channel' });

(async () => {
  console.log('free daily (db)');
  await ensureSchema();

  await test('Tashkent day and month starts (UTC+5)', async () => {
    const t = new Date('2026-12-04T20:30:00Z'); // 01:30 on 5 December in Tashkent
    assert.strictEqual(free.dayLabel(t), '2026-12-05');
    assert.strictEqual(free.dayStart(t).toISOString(), '2026-12-04T19:00:00.000Z');
    assert.strictEqual(free.monthStart(t).toISOString(), '2026-11-30T19:00:00.000Z');
    assert.strictEqual(free.nextMonthStart(t).toISOString(), '2026-12-31T19:00:00.000Z');
    // the last evening of a month in UTC is already the next month in Tashkent
    assert.strictEqual(free.monthStart(new Date('2026-12-31T19:00:00Z')).toISOString(), '2026-12-31T19:00:00.000Z');
  });

  await test('with no membership check registered nothing free is given: the Sinov is used as before', async () => {
    free.setMembershipCheck(null);
    const tg = newTg();
    made.subjects.push(`t:${tg}`);
    const st = await free.status({ telegramUserId: tg });
    assert.deepStrictEqual([st.available, st.reason], [false, 'no_check']);
    const a = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([a.allowed, a.kind, a.dailyFree], [true, 'trial', undefined]);
    assert.strictEqual((await poolRows(`t:${tg}`)).length, 0);
    await economy.finalizeAnswerEntitlement(tg, a);
  });

  register();

  await test('a channel member with no plan: the first answer of the day is free, the second is the Sinov; a released one does not use the day up', async () => {
    const tg = newTg(); asMember(tg);
    made.subjects.push(`t:${tg}`);
    const st = await economy.getTelegramAnswerStatus(tg, { telegramUserId: tg });
    assert.deepStrictEqual([st.allowed, st.freeDaily.available, st.freeDaily.reason], [true, true, null]);

    // generation failed: the day is still there
    const lost = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([lost.allowed, lost.dailyFree, lost.source, lost.kind], [true, true, 'tariff', 'free_daily']);
    await economy.releaseAnswerEntitlement(tg, lost);

    const a = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([a.allowed, a.dailyFree, a.limit], [true, true, 1]);
    // the Sinov is neither created nor touched: all 5 questions wait for a second question of the day
    assert.deepStrictEqual(a.more, { trial: 5, oneTime: 0 });
    const rows = await poolRows(`t:${tg}`);
    assert.deepStrictEqual(rows.map(r => [r.status, r.period_id, r.meta.pool]), [['released', null, 'daily_free'], ['reserved', null, 'daily_free']]);
    assert.strictEqual((await pool.query(`SELECT count(*)::int AS n FROM tariff_periods WHERE subject = $1`, [`t:${tg}`])).rows[0].n, 0);

    // one answer at a time: while the free one is being written a second message waits
    const second = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([second.allowed, second.pending], [false, true]);

    assert.strictEqual(await economy.finalizeAnswerEntitlement(tg, a), true);
    const used = await free.status({ telegramUserId: tg });
    assert.deepStrictEqual([used.available, used.reason], [false, 'used_today']);

    // the second question today: the Sinov, 4 left
    const b = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([b.allowed, b.kind, b.dailyFree, b.remaining], [true, 'trial', undefined, 4]);
    await economy.finalizeAnswerEntitlement(tg, b);

    // tomorrow in Tashkent: free again (the module's own clock)
    const tomorrow = new Date(free.dayStart(new Date()).getTime() + 86400e3 + 60e3);
    const next = await free.claim({ telegramUserId: tg, now: tomorrow });
    assert.strictEqual(next.allowed, true);
    await ledger.release(next.jobKey, 'test');
  });

  await test('not a member: no free answer; when the Sinov is spent the refusal says why, and joining gives it at once', async () => {
    const tg = newTg(); asMember(tg, false);
    made.subjects.push(`t:${tg}`);
    for (let i = 0; i < 5; i++) {
      const a = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
      assert.deepStrictEqual([a.allowed, a.kind], [true, 'trial']);
      await economy.finalizeAnswerEntitlement(tg, a);
    }
    const no = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([no.allowed, no.freeDaily.reason, no.freeDaily.channel], [false, 'not_member', '@test_channel']);
    const st = await economy.getTelegramAnswerStatus(tg, { telegramUserId: tg });
    assert.deepStrictEqual([st.allowed, st.freeDaily.reason], [false, 'not_member']);
    assert.ok(texts.freeDailyLine(st.freeDaily).includes('@test_channel'));

    asMember(tg, true); // subscribed
    const yes = await economy.claimTelegramAnswer(tg, { telegramUserId: tg });
    assert.deepStrictEqual([yes.allowed, yes.dailyFree], [true, true]);
    assert.deepStrictEqual(yes.more, { trial: 0, oneTime: 0 });
    await economy.finalizeAnswerEntitlement(tg, yes);
  });

  await test('"could not check" follows TELEGRAM_CHANNEL_GATE_ON_ERROR: open gives it, closed does not', async () => {
    const tg = newTg(); asMember(tg, null);
    made.subjects.push(`t:${tg}`);
    assert.deepStrictEqual((await free.status({ telegramUserId: tg })).available, true);
    free._resetForTests();
    const closed = await free.status({ telegramUserId: tg }, { env: { TELEGRAM_CHANNEL_GATE_ON_ERROR: 'closed' } });
    assert.deepStrictEqual([closed.available, closed.reason], [false, 'member_unknown']);
  });

  await test('a paid plan is untouched: no free row, the plan\'s own question is used', async () => {
    const tg = newTg(); asMember(tg);
    const id = await makeUser({ plan: 'silver', telegramUserId: tg });
    made.subjects.push(`a:${id}`, `t:${tg}`);
    const who = { adminId: id, telegramUserId: tg };
    const before = memberCalls;
    const st = await free.status(who);
    assert.deepStrictEqual([st.available, st.reason], [false, 'has_plan']);
    const a = await economy.claimTelegramAnswer(tg, who);
    assert.deepStrictEqual([a.allowed, a.kind, a.dailyFree], [true, 'paid', undefined]);
    assert.strictEqual(memberCalls, before, 'Telegram is not asked about the membership of a person with a plan');
    assert.strictEqual((await poolRows(`a:${id}`)).length, 0);
    await economy.finalizeAnswerEntitlement(tg, a);
    assert.strictEqual(texts.freeDailyLine(st), '');
  });

  await test('a linked account: one free answer a day for the person, whichever identity asks', async () => {
    const tg = newTg(); asMember(tg);
    made.subjects.push(`t:${tg}`);
    const first = await free.claim({ telegramUserId: tg });       // before linking
    assert.strictEqual(first.allowed, true);
    await ledger.commit(first.jobKey);
    const id = await makeUser({ telegramUserId: tg });             // then registered
    made.subjects.push(`a:${id}`);
    const again = await free.claim({ adminId: id, telegramUserId: tg });
    assert.deepStrictEqual([again.allowed, again.reason], [false, 'used_today']);
  });

  await test('the person\'s monthly cap: known cost + unknown-cost calls at the assumed rate + a row with no ledger request; released attempts count', async () => {
    const tg = newTg(); asMember(tg);
    made.subjects.push(`t:${tg}`);
    const start = free.monthStart(new Date());
    const day = (n) => new Date(start.getTime() + n * 86400e3 + 3600e3);
    // day 1: a delivered answer, $0.40 known + 100 calls of unknown cost (100 x 0.001) + 5 skipped (nothing was called)
    const r1 = crypto.randomUUID();
    const a1 = await free.claim({ telegramUserId: tg, now: day(0), requestId: r1 });
    await ledger.commit(a1.jobKey);
    await spend(r1, { known: [0.25, 0.15], unknown: 100, skipped: 5 });
    // day 2: generation failed and the reservation was released - its $0.46 was still spent
    const r2 = crypto.randomUUID();
    const a2 = await free.claim({ telegramUserId: tg, now: day(1), requestId: r2 });
    await ledger.release(a2.jobKey, 'failed');
    await spend(r2, { known: [0.46] });
    // $0.96 + room for one planned answer ($0.025) fits under $1
    const ok = await free.status({ telegramUserId: tg }, { now: day(1) });
    assert.strictEqual(ok.available, true);
    assert.ok(Math.abs(ok.userUsd - 0.96) < 1e-9, `userUsd ${ok.userUsd}`);
    // same day: an answer whose request the ledger never saw is priced at the planning price of an answer ($0.985 now)
    const a3 = await free.claim({ telegramUserId: tg, now: day(1), requestId: null });
    await ledger.commit(a3.jobKey);
    const capped = await free.status({ telegramUserId: tg }, { now: day(2) });
    assert.deepStrictEqual([capped.available, capped.reason], [false, 'user_cap']);
    assert.strictEqual(capped.resetAt, free.nextMonthStart(day(2)).toISOString());
    assert.ok(/chegarasiga yetdingiz/u.test(texts.freeDailyLine(capped)));
    const refused = await free.claim({ telegramUserId: tg, now: day(2) });
    assert.deepStrictEqual([refused.allowed, refused.reason], [false, 'user_cap']);
    // a higher personal cap lets the next day through; the next month starts clean
    assert.strictEqual((await free.status({ telegramUserId: tg }, { now: day(2), env: { FREE_DAILY_USER_USD: '2' } })).available, true);
    assert.strictEqual((await free.status({ telegramUserId: tg }, { now: new Date(free.nextMonthStart(new Date()).getTime() + 3600e3) })).available, true);
  });

  await test('the total monthly cap stops everyone; "off" removes it; the feature can be switched off', async () => {
    const tg = newTg(); asMember(tg);
    made.subjects.push(`t:${tg}`);
    free._resetForTests();
    const month = (await free.report()).month;
    assert.ok(month.usd > 0.9, 'the earlier tests spent into the month');
    const tight = { FREE_DAILY_TOTAL_USD: String(month.usd) };
    const st = await free.status({ telegramUserId: tg }, { env: tight });
    assert.deepStrictEqual([st.available, st.reason], [false, 'total_cap']);
    assert.ok(/ajratilgan bepul savollar tugadi/u.test(texts.freeDailyLine(st)));
    free._resetForTests();
    assert.strictEqual((await free.status({ telegramUserId: tg }, { env: { FREE_DAILY_TOTAL_USD: 'off' } })).available, true);
    assert.strictEqual((await free.status({ telegramUserId: tg }, { env: { FREE_DAILY_TOTAL_USD: String(month.usd + 1) } })).available, true);
    const off = await free.status({ telegramUserId: tg }, { env: { FREE_DAILY: 'off' } });
    assert.deepStrictEqual([off.on, off.available, off.reason], [false, false, 'off']);
    assert.deepStrictEqual((await free.claim({ telegramUserId: tg, env: { FREE_DAILY: 'off' } })).allowed, false);
  });

  await test('the master\'s report: counts and dollars, known and assumed apart, people at their cap', async () => {
    free._resetForTests();
    const r = await free.report({ days: 3 });
    assert.strictEqual(r.on, true);
    assert.strictEqual(r.membershipCheck, true);
    assert.strictEqual(r.channel, '@test_channel');
    assert.deepStrictEqual(r.limits, { perDay: 1, userUsd: 1, totalUsd: 200, unknownCallUsd: 0.001, answerUsd: 0.025 });
    assert.ok(r.month.answers >= 4 && r.month.users >= 3 && r.month.attempts > r.month.answers);
    assert.ok(r.month.knownUsd >= 0.84 && r.month.unknownCalls >= 100 && r.month.withoutRequest >= 1);
    assert.ok(Math.abs(r.month.usd - (r.month.knownUsd + r.month.assumedUsd)) < 1e-3);
    assert.ok(r.month.usersAtCap >= 1);
    assert.strictEqual(r.month.totalCapReached, false);
    assert.ok(Array.isArray(r.days) && r.days.every(d => /^\d{4}-\d\d-\d\d$/u.test(d.day)));
    assert.ok(!JSON.stringify(r).includes('Free Daily Test'), 'no names in the report');
  });

  await test('texts: the offer and the lines come from the catalogue and vanish when the feature is off', async () => {
    assert.ok(texts.freeDailyOffer().includes('Har kuni 1 ta huquqiy savol bepul') && texts.freeDailyOffer().includes('@test_channel'));
    assert.ok(texts.planLines()[0].startsWith('• Kunlik — bepul: har kuni 1 ta'));
    assert.ok(texts.START_LIMIT_TEXT().startsWith('Har kuni 1 ta huquqiy savol bepul'));
    assert.strictEqual(texts.freeDailyLine({ on: true, available: true, perDay: 1 }), '🎁 Bugungi bepul savolingiz bor (kuniga 1 ta).');
    assert.ok(texts.freeDailyLine({ on: true, available: false, reason: 'used_today', perDay: 1 }).includes('ertaga yana 1 ta'));
    assert.strictEqual(texts.freeDailyLine({ on: true, available: false, reason: 'has_plan' }), '');
    assert.strictEqual(texts.freeDailyLine(null), '');
    const bal = texts.balanceText({ balance: { kind: 'none', trialAvailable: true, oneTime: {} }, freeDaily: { on: true, available: true, perDay: 1 } });
    assert.ok(bal.includes('Bugungi bepul savolingiz bor'));
    process.env.FREE_DAILY = 'off';
    try {
      assert.strictEqual(texts.freeDailyOffer(), '');
      assert.ok(texts.planLines()[0].startsWith('• Sinov'));
      assert.ok(texts.START_LIMIT_TEXT().startsWith('Sinov tarifida'));
    } finally { delete process.env.FREE_DAILY; }
  });

  // clean up what this run made
  try {
    if (made.requests.length) await pool.query('DELETE FROM llm_spend_log WHERE request_id = ANY($1::uuid[])', [made.requests]);
    if (made.subjects.length) {
      await pool.query('DELETE FROM tariff_usage WHERE subject = ANY($1)', [made.subjects]);
      await pool.query('DELETE FROM tariff_periods WHERE subject = ANY($1)', [made.subjects]);
    }
    if (made.admins.length) await pool.query('DELETE FROM admins WHERE id = ANY($1)', [made.admins]);
  } catch (e) { console.warn('cleanup:', e.message); }
  await pool.end();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
