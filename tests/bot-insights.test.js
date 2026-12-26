'use strict';

/**
 * The master's /stats in the bot (src/services/bot-insights.js): answered vs failed questions,
 * 👍 / 👎, the bot's AI cost, channel membership - counts only.
 *
 *   node tests/bot-insights.test.js
 *   TEST_DATABASE_URL=postgresql://… node tests/bot-insights.test.js   (also the SQL on real Postgres)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const DB_OK = !!process.env.TEST_DATABASE_URL && !/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL);
if (DB_OK) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const I = require('../src/services/bot-insights');
const bot = fs.readFileSync(path.join(__dirname, '..', 'src', 'bot', 'bot.js'), 'utf8');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

(async () => {
  console.log('\nbot-insights');

  await test('outcomes fall in the buckets the master reads', () => {
    assert.strictEqual(I.bucketOf('answered', ''), 'answered');
    assert.strictEqual(I.bucketOf('answered', 'false'), 'failed');
    assert.strictEqual(I.bucketOf('quota_exceeded'), 'limit');
    assert.strictEqual(I.bucketOf('attorney_matches'), 'lawyer');
    assert.strictEqual(I.bucketOf('agent_error'), 'failed');
    assert.strictEqual(I.bucketOf('not_delivered'), 'failed');
    assert.strictEqual(I.bucketOf('greeting'), 'conversation');
    assert.strictEqual(I.bucketOf(null), 'unknown');
    assert.strictEqual(I.bucketOf('tool_documents_list'), 'other');
  });

  await test('Tashkent day and month start (UTC+5)', () => {
    const now = new Date('2026-12-01T02:00:00Z'); // 07:00 in Tashkent, Dec 1
    assert.strictEqual(I.dayStart(now).toISOString(), '2026-11-30T19:00:00.000Z');
    assert.strictEqual(I.monthStart(now).toISOString(), '2026-11-30T19:00:00.000Z');
    const late = new Date('2026-11-30T20:30:00Z'); // 01:30 Dec 1 in Tashkent
    assert.strictEqual(I.monthStart(late).toISOString(), '2026-11-30T19:00:00.000Z');
  });

  await test('the message: counts, cost, votes, channel - HTML-safe, no text or names', () => {
    const z = () => ({ answered: 0, escalated: 0, limit: 0, lawyer: 0, failed: 0, conversation: 0, other: 0, unknown: 0 });
    const month = { ...z(), answered: 40, escalated: 3, limit: 5, failed: 2, conversation: 10, unknown: 3 };
    const total = { ...z(), answered: 300, escalated: 20, limit: 50, failed: 2, conversation: 80, unknown: 25 };
    const text = I.formatReport({
      users: { dailyUsers: 1, monthlyUsers: 20, totalUsers: 228 },
      questions: { today: z(), month, total, people: { month: 15, total: 180 }, since: new Date('2026-10-04T10:00:00Z') },
      cost: { todayUsd: 0.01, monthUsd: 1.2345, totalUsd: 9.5, monthUnknownCalls: 1, totalUnknownCalls: 4, since: new Date('2026-10-04T10:00:00Z') },
      votes: { month: { up: 6, down: 2 }, total: { up: 6, down: 2 }, since: null },
      channel: { active: { people: 20, members: 12, notMembers: 6, unknown: 2 }, seen: { people: 30, members: 15 }, joined: { month: 3, total: 3 }, leftMonth: 0, since: null },
      channelCount: 1500,
    }, { channel: '@bakhrom_abdimuminov' });
    assert.ok(text.includes('AI javob berdi: <b>40</b> / <b>300</b>'));
    assert.ok(text.includes('Xato, javob yetib bormadi: 2 / 2'));
    assert.ok(text.includes('Natijasi yozilmagan: 3 / 25'));
    assert.ok(text.includes('Shu oy javob ulushi: <b>80%</b>')); // 40 of 50 (conversation left out)
    assert.ok(text.includes('Qoniqish (shu oy): <b>75%</b>'));
    assert.ok(text.includes('Shu oy: <b>$1.23</b>'));
    assert.ok(text.includes("Bir javobga o'rtacha (shu oy): <b>$0.03</b>"));
    assert.ok(text.includes('Obunachilar: <b>1500</b>'));
    assert.ok(text.includes("a'zo <b>12</b>, a'zo emas <b>6</b>, tekshirib bo'lmadi 2"));
    assert.ok(text.includes('(@bakhrom_abdimuminov)'));
    assert.ok(text.includes('savollar 04.10.2026'));
    assert.ok(text.length < 4096);
    const evil = I.formatReport({ users: null, questions: null, cost: null, votes: null, channel: null, channelCount: null }, { channel: '<b>x&' });
    assert.ok(evil.includes('&lt;b&gt;x&amp;'));
  });

  await test('membership: yes/no only, the same answer not written again for 10 minutes', async () => {
    I._resetForTests();
    const calls = [];
    const db = { query: async (sql, params) => { calls.push(params); return { rows: [] }; } };
    assert.strictEqual(await I.recordMembership(db, { telegramUserId: 7, member: null }), false);
    assert.strictEqual(await I.recordMembership(db, { telegramUserId: -100, member: true }), false); // a group
    assert.strictEqual(await I.recordMembership(db, { telegramUserId: 7, member: true, nowMs: 1000 }), true);
    assert.strictEqual(await I.recordMembership(db, { telegramUserId: 7, member: true, nowMs: 2000 }), false);
    assert.strictEqual(await I.recordMembership(db, { telegramUserId: 7, member: false, nowMs: 3000 }), true);
    assert.strictEqual(await I.recordMembership(db, { telegramUserId: 7, member: false, nowMs: 3000 + 11 * 60e3 }), true);
    assert.deepStrictEqual(calls, [[7, true], [7, false], [7, false]]);
  });

  await test('refreshing membership: a few at a time, "could not check" counted apart', async () => {
    I._resetForTests();
    const written = [];
    const db = { query: async (sql, params) => { written.push(params); return { rows: [] }; } };
    let running = 0, peak = 0;
    const check = async (id) => {
      running++; peak = Math.max(peak, running);
      await new Promise(r => setTimeout(r, 5));
      running--;
      if (id === 3) throw new Error('boom');
      return { member: id === 4 ? null : id % 2 === 0 };
    };
    const r = await I.refreshMembership(db, [1, 2, 3, 4, 5, 6, 7, 8], check, { concurrency: 3 });
    assert.deepStrictEqual(r, { checked: 6, unknown: 2 });
    assert.ok(peak <= 3);
    assert.strictEqual(written.length, 6);
  });

  await test('a vote needs the message and a yes/no; a second press on the same answer is not counted', async () => {
    const seen = new Set();
    const db = { query: async (sql, [c, m]) => (seen.has(`${c}:${m}`) ? { rows: [] } : (seen.add(`${c}:${m}`), { rows: [{ chat_id: c }] })) };
    assert.strictEqual(await I.recordVote(db, { chatId: 1, messageId: null, helpful: true }), false);
    assert.strictEqual(await I.recordVote(db, { chatId: 1, messageId: 5, helpful: 'yes' }), false);
    assert.strictEqual(await I.recordVote(db, { chatId: 1, messageId: 5, helpful: true }), true);
    assert.strictEqual(await I.recordVote(db, { chatId: 1, messageId: 5, helpful: false }), false);
  });

  await test('a missing table is "no data yet", not a failed /stats', async () => {
    const db = { query: async () => { const e = new Error('relation does not exist'); e.code = '42P01'; throw e; } };
    const rep = await I.report(db, { users: { dailyUsers: 1, monthlyUsers: 2, totalUsers: 3 } });
    assert.deepStrictEqual([rep.questions, rep.cost, rep.votes, rep.channel], [null, null, null, null]);
    assert.ok(I.formatReport(rep).includes('Bugun: <b>1</b>'));
    const broken = { query: async () => { throw new Error('connection lost'); } };
    await assert.rejects(() => I.report(broken, {}));
  });

  await test('bot wiring: master-only view, 👍 / 👎 row under answers, failures get an outcome, membership kept', () => {
    assert.ok(/async function sendStats\(chatId, msgOrQuery\) \{[\s\S]{0,400}chat\.type === 'private'[\s\S]{0,300}isMasterRole\(account\.role\)\) return sendPublicStats\(chatId\);/.test(bot));
    assert.ok(bot.includes("await sendStats(msg.chat.id, msg);") && bot.includes('await sendStats(chatId, callbackQuery);'));
    assert.ok(bot.includes("callback_data: 'afy' }") && bot.includes('rows.push(answerRatingRow('));
    assert.ok(/if \(data === 'afy'\) \{[\s\S]{0,300}recordAnswerVote\(callbackQuery, true\)/.test(bot));
    assert.ok(/if \(data === 'afb'\) \{[\s\S]{0,300}recordAnswerVote\(callbackQuery, false\)/.test(bot));
    assert.ok(bot.includes("failedOutcome = 'not_delivered';") && bot.includes("failedOutcome = 'agent_error';"));
    assert.ok(bot.includes('usageLedger.annotate({ outcome: failedOutcome });'));
    assert.ok(/async function checkAndKeepMembership\(userId\) \{[\s\S]{0,300}recordMembership\(pool, \{ telegramUserId: userId, member: result\.member \}\)/.test(bot));
    assert.ok(bot.includes("setMembershipCheck(checkAndKeepMembership, { channel: REQUIRED_CHANNEL })"));
    const svc = fs.readFileSync(path.join(__dirname, '..', 'src', 'services', 'bot-insights.js'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.ok(!/request_text|request_data|answer_text|first_name|full_name|username|callAI/.test(svc), 'counts only');
  });

  if (DB_OK) {
    const { pool } = require('../src/database/db');
    const { initSpendLog } = require('../src/rag/llm-spend-log');
    const economy = require('../src/services/telegram-economy');
    await initSpendLog();
    await economy.getTelegramUserStats(); // creates tg_bot_daily_activity
    await pool.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', '20261218_054_bot_master_stats.sql'), 'utf8'));
    const base = 9100000000 + Math.floor(Math.random() * 1e6);
    const ids = [base, base + 1, base + 2];
    const reqIds = [];
    try {
      await test('DB: the report counts what was written this month', async () => {
        const before = await I.report(pool, {});
        const crypto = require('crypto');
        const add = async (chatId, outcome, legal, cost, kind = 'text') => {
          const id = crypto.randomUUID(); reqIds.push(id);
          await pool.query(`INSERT INTO ai_requests (request_id, service, kind, chat_id, started_at, outcome, legal_check) VALUES ($1, 'telegram', $2, $3, now(), $4, $5)`,
            [id, kind, chatId, outcome, legal ? JSON.stringify(legal) : null]);
          await pool.query(`INSERT INTO llm_spend_log (day, month, model, stage, cost_usd, request_id, status) VALUES (current_date, to_char(now(), 'YYYY-MM'), 'test', 'answer', $1, $2, 'success')`, [cost, id]);
        };
        await add(ids[0], 'answered', { delivered: true, escalate: true }, 0.02);
        await add(ids[1], 'answered', null, 0.01, 'voice');
        await add(ids[1], 'agent_error', null, null);
        await add(ids[2], 'quota_exceeded', null, 0);
        await add(ids[2], null, null, 0.005);
        await add(ids[2], 'answered', null, 0.5, 'file'); // a file is not a question, its cost still counts
        for (const id of ids) await economy.recordTelegramActivity(id);
        assert.strictEqual(await I.recordVote(pool, { chatId: ids[0], messageId: 11, helpful: true }), true);
        assert.strictEqual(await I.recordVote(pool, { chatId: ids[0], messageId: 11, helpful: false }), false);
        await I.recordVote(pool, { chatId: ids[1], messageId: 12, helpful: false });
        I._resetForTests();
        await I.recordMembership(pool, { telegramUserId: ids[0], member: false });
        I._resetForTests();
        await I.recordMembership(pool, { telegramUserId: ids[0], member: true });
        await I.recordMembership(pool, { telegramUserId: ids[1], member: false });

        const after = await I.report(pool, {});
        const d = (k) => after.questions.month[k] - before.questions.month[k];
        assert.deepStrictEqual([d('answered'), d('escalated'), d('failed'), d('limit'), d('unknown')], [2, 1, 1, 1, 1]);
        assert.strictEqual(after.questions.people.month - before.questions.people.month, 2);
        assert.ok(Math.abs((after.cost.monthUsd - before.cost.monthUsd) - 0.535) < 1e-6);
        assert.strictEqual(after.cost.monthUnknownCalls - before.cost.monthUnknownCalls, 1);
        assert.deepStrictEqual([after.votes.month.up - before.votes.month.up, after.votes.month.down - before.votes.month.down], [1, 1]);
        assert.strictEqual(after.channel.active.people - before.channel.active.people, 3);
        assert.strictEqual(after.channel.active.members - before.channel.active.members, 1);
        assert.strictEqual(after.channel.active.notMembers - before.channel.active.notMembers, 1);
        assert.strictEqual(after.channel.joined.month - before.channel.joined.month, 1);
        const stale = await I.staleActiveMembers(pool, { limit: 100000 });
        assert.ok(stale.map(String).includes(String(ids[2])) && !stale.map(String).includes(String(ids[0])));
        assert.ok(I.formatReport(after).includes('AI javob berdi'));
      });
    } finally {
      await pool.query(`DELETE FROM llm_spend_log WHERE request_id = ANY($1::uuid[])`, [reqIds]);
      await pool.query(`DELETE FROM ai_requests WHERE request_id = ANY($1::uuid[])`, [reqIds]);
      await pool.query(`DELETE FROM tg_bot_daily_activity WHERE chat_id = ANY($1::bigint[])`, [ids]);
      await pool.query(`DELETE FROM tg_answer_votes WHERE chat_id = ANY($1::bigint[])`, [ids]);
      await pool.query(`DELETE FROM tg_channel_membership WHERE telegram_user_id = ANY($1::bigint[])`, [ids]);
      await pool.end().catch(() => {});
    }
  } else {
    console.log('  (database part skipped: TEST_DATABASE_URL not set)');
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
