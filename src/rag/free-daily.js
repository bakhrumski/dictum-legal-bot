'use strict';

/**
 * The bot's free daily question (B1 of docs/design/fokus-2-mahsulot.md; the
 * owner, 2026-12-04: one a day for one person, at most $1 of AI a person a
 * month, $200 a month for everyone together).
 *
 * Who: a Telegram user with no paid (or test) plan who is a member of the
 * required channel. What: `perDay` delivered legal answers a Tashkent day -
 * a question only, never a document service. It is used BEFORE the one-time
 * Sinov and before questions bought one at a time, so those stay for a
 * second question on the same day. People with a paid plan are not touched.
 *
 * The answer is an ordinary tariff_usage row with no period and
 * meta.pool = 'daily_free' (the way one-time purchases are written), so
 * reserve / commit / release by job key, the one-answer-at-a-time rule and
 * the cost reports work unchanged: an answer that was not delivered, or had
 * nothing substantive left, is released and does not use up the day.
 *
 * The caps are AI spend, read from the usage ledger (llm_spend_log) by the
 * request ids of this pool's rows in the Tashkent calendar month - released
 * rows too: a failed attempt cost money. A call whose cost is unknown is
 * priced at `unknownCallUsd`, a row with no ledger request at the planning
 * price of an answer; unknown is never $0. A cap is "no room for one more
 * planned answer", so it can be passed by at most one request's own limit.
 * When spend cannot be read, nothing free is given.
 *
 * Membership comes from the bot (setMembershipCheck): without a registered
 * check nothing free is given; "could not check" follows
 * TELEGRAM_CHANNEL_GATE_ON_ERROR (open by default), as the channel gate does.
 *
 * Env: FREE_DAILY=off, FREE_DAILY_USER_USD (1), FREE_DAILY_TOTAL_USD (200,
 * `off` = no total cap), FREE_DAILY_UNKNOWN_CALL_USD (0.001).
 */

const crypto = require('crypto');
const { pool } = require('../database/db');

const L = () => require('./tariff-ledger');
const TZ_MS = 5 * 3600e3; // Asia/Tashkent: UTC+5, no daylight saving
const POOL = 'daily_free';
const POOL_SQL = `u.period_id IS NULL AND u.meta->>'pool' = '${POOL}'`;

function num(v, d) {
  if (v === undefined || v === null || String(v).trim() === '') return d;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : d;
}

function config(env = process.env) {
  const c = L().FREE_DAILY;
  const total = String(env.FREE_DAILY_TOTAL_USD == null ? '' : env.FREE_DAILY_TOTAL_USD).trim().toLowerCase();
  return {
    on: String(env.FREE_DAILY || 'on').trim().toLowerCase() !== 'off',
    perDay: c.perDay,
    userUsd: num(env.FREE_DAILY_USER_USD, c.userUsdMonth),
    totalUsd: total === 'off' ? null : num(env.FREE_DAILY_TOTAL_USD, c.totalUsdMonth),
    unknownCallUsd: num(env.FREE_DAILY_UNKNOWN_CALL_USD, c.unknownCallUsd),
    // an answer with no ledger request, and the room one more answer needs under a cap
    answerUsd: L().PLANNING.unitUsd.chat,
    onError: String(env.TELEGRAM_CHANNEL_GATE_ON_ERROR || 'open').trim().toLowerCase() === 'closed' ? 'closed' : 'open',
  };
}

// ── Tashkent days and months ──────────────────────────────────────────────
function dayStart(now = new Date()) {
  return new Date(Math.floor((now.getTime() + TZ_MS) / 86400e3) * 86400e3 - TZ_MS);
}
function monthStart(now = new Date()) {
  const d = new Date(now.getTime() + TZ_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - TZ_MS);
}
function nextMonthStart(now = new Date()) {
  const d = new Date(now.getTime() + TZ_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - TZ_MS);
}
function dayLabel(now = new Date()) {
  return new Date(now.getTime() + TZ_MS).toISOString().slice(0, 10);
}

// ── Channel membership ────────────────────────────────────────────────────
let memberCheck = null;
let channelLabel = '';
const memberCache = new Map(); // telegram user id -> { state, at }

/** The bot registers how membership is read: fn(telegramUserId) -> { member: true | false | null }. */
function setMembershipCheck(fn, { channel = '' } = {}) {
  memberCheck = typeof fn === 'function' ? fn : null;
  channelLabel = String(channel || '').trim();
  memberCache.clear();
}
function channel() { return channelLabel; }

/** 'member' | 'not_member' | 'unknown' (could not check) | 'no_check' (nothing registered). */
async function membership(telegramUserId, nowMs = Date.now()) {
  if (!memberCheck) return 'no_check';
  const key = String(telegramUserId);
  const hit = memberCache.get(key);
  // a member stays one for a few minutes; "no" and "unknown" are asked again soon, so joining works at once
  if (hit && nowMs - hit.at < (hit.state === 'member' ? 5 * 60e3 : 15e3)) return hit.state;
  let state = 'unknown';
  try {
    const r = await memberCheck(telegramUserId);
    state = r && r.member === true ? 'member' : r && r.member === false ? 'not_member' : 'unknown';
  } catch (_) { state = 'unknown'; }
  if (memberCache.size > 5000) memberCache.clear();
  memberCache.set(key, { state, at: nowMs });
  return state;
}

function memberReason(state, cfg) {
  if (state === 'member') return null;
  if (state === 'unknown') return cfg.onError === 'open' ? null : 'member_unknown';
  return state === 'not_member' ? 'not_member' : 'no_check';
}

// ── Spend (the caps) ──────────────────────────────────────────────────────
/** Per subject: attempts of this pool since `since` and the AI spend of their requests. */
async function spendRows(db, since, subjects = null) {
  const args = [since];
  let scope = '';
  if (subjects) { args.push(subjects); scope = 'AND u.subject = ANY($2)'; }
  const r = await db.query(`
    WITH jobs AS (
      SELECT u.subject, u.request_id FROM tariff_usage u WHERE ${POOL_SQL} AND u.ts >= $1 ${scope}),
    cost AS (
      SELECT l.request_id,
             COALESCE(SUM(l.cost_usd), 0) AS known_usd,
             COUNT(*) FILTER (WHERE l.cost_usd IS NULL AND COALESCE(l.status, 'success') <> 'skipped') AS unknown_calls
        FROM llm_spend_log l
       WHERE l.request_id IN (SELECT request_id FROM jobs WHERE request_id IS NOT NULL)
       GROUP BY l.request_id)
    SELECT j.subject,
           COUNT(*)::int AS attempts,
           COUNT(*) FILTER (WHERE j.request_id IS NULL)::int AS without_request,
           COALESCE(SUM(c.known_usd), 0)::float AS known_usd,
           COALESCE(SUM(c.unknown_calls), 0)::int AS unknown_calls
      FROM jobs j LEFT JOIN cost c ON c.request_id = j.request_id
     GROUP BY j.subject`, args);
  return r.rows;
}

function sumSpend(rows, cfg) {
  const s = { attempts: 0, withoutRequest: 0, knownUsd: 0, unknownCalls: 0 };
  for (const r of rows) {
    s.attempts += Number(r.attempts) || 0;
    s.withoutRequest += Number(r.without_request) || 0;
    s.knownUsd += Number(r.known_usd) || 0;
    s.unknownCalls += Number(r.unknown_calls) || 0;
  }
  s.assumedUsd = s.unknownCalls * cfg.unknownCallUsd + s.withoutRequest * cfg.answerUsd;
  s.usd = s.knownUsd + s.assumedUsd;
  return s;
}

let totalCache = null; // { at, month, spend }
async function totalSpend(db, now, cfg) {
  const month = monthStart(now).getTime();
  if (totalCache && totalCache.month === month && Date.now() - totalCache.at < 60e3) return totalCache.spend;
  const spend = sumSpend(await spendRows(db, monthStart(now)), cfg);
  totalCache = { at: Date.now(), month, spend };
  return spend;
}

async function usedToday(db, subjects, now) {
  const r = await db.query(
    `SELECT COUNT(*)::int AS n FROM tariff_usage u
      WHERE u.subject = ANY($1) AND ${POOL_SQL} AND u.ts >= $2 AND ${L().LIVE_USAGE_SQL}`, [subjects, dayStart(now)]);
  return r.rows[0].n;
}

/**
 * Everything but the one-at-a-time rule: may this person have a free answer
 * now? `member` is the membership state read beforehand (no network here).
 * Returns { available, reason, ... }; reasons: off, no_identity, staff,
 * has_plan, no_check, not_member, member_unknown, used_today, user_cap,
 * total_cap, spend_unreadable.
 */
async function check(db, { adminId = null, telegramUserId = null }, member, { now = new Date(), cfg = config() } = {}) {
  const out = (available, reason, extra = {}) => ({ on: cfg.on, available, reason, perDay: cfg.perDay, channel: channelLabel, ...extra });
  if (!cfg.on) return out(false, 'off');
  if (telegramUserId == null || !/^\d+$/u.test(String(telegramUserId))) return out(false, 'no_identity');
  const ent = await L().resolveEntitlement(db, { adminId, telegramUserId }, { now, createTrial: false });
  if (ent.kind === 'staff') return out(false, 'staff');
  if (ent.kind === 'paid' || ent.kind === 'test') return out(false, 'has_plan');
  const subjects = ent.subjects && ent.subjects.length ? ent.subjects : [];
  if (!subjects.length) return out(false, 'no_identity');
  const why = memberReason(member, cfg);
  if (why) return out(false, why, { subjects });
  const used = await usedToday(db, subjects, now);
  if (used >= cfg.perDay) return out(false, 'used_today', { subjects, usedToday: used });
  let mine, all = null;
  try {
    mine = sumSpend(await spendRows(db, monthStart(now), subjects), cfg);
    if (cfg.totalUsd != null) all = await totalSpend(db, now, cfg);
  } catch (error) {
    console.warn('[FREE-DAILY] spend could not be read, no free answer given:', error.message);
    return out(false, 'spend_unreadable', { subjects });
  }
  const resetAt = nextMonthStart(now).toISOString();
  if (mine.usd + cfg.answerUsd > cfg.userUsd) return out(false, 'user_cap', { subjects, usedToday: used, userUsd: mine.usd, resetAt });
  if (all && all.usd + cfg.answerUsd > cfg.totalUsd) return out(false, 'total_cap', { subjects, usedToday: used, resetAt });
  return out(true, null, { subjects, usedToday: used, userUsd: mine.usd });
}

/**
 * Whom the free question does not concern at all - staff, a paid or test
 * plan, no Telegram identity - read before Telegram is asked about
 * membership, so those people cost no getChatMember call.
 */
async function notConcerned(db, { adminId = null, telegramUserId = null }, now) {
  if (telegramUserId == null || !/^\d+$/u.test(String(telegramUserId))) return 'no_identity';
  const ent = await L().resolveEntitlement(db, { adminId, telegramUserId }, { now, createTrial: false });
  if (ent.kind === 'staff') return 'staff';
  if (ent.kind === 'paid' || ent.kind === 'test') return 'has_plan';
  return null;
}

/** Read-only: is a free answer waiting for this person? (the bot's preflight, /balance) */
async function status(identity = {}, { db = pool, now = new Date(), env = process.env } = {}) {
  const cfg = config(env);
  const no = (reason) => ({ on: cfg.on, available: false, reason, perDay: cfg.perDay, channel: channelLabel });
  if (!cfg.on) return no('off');
  const skip = await notConcerned(db, identity, now);
  if (skip) return no(skip);
  const r = await check(db, identity, await membership(identity.telegramUserId), { now, cfg });
  delete r.subjects;
  return r;
}

/**
 * Reserve today's free answer: { allowed: true, jobKey } or
 * { allowed: false, pending? , reason }. Atomic under the payer's lock (the
 * one tariff-ledger.reserve takes), so a parallel message cannot take a
 * second one or run beside another answer.
 */
async function claim({ adminId = null, telegramUserId = null, endpoint = '/telegram/answer', channel: via = 'telegram',
  now = new Date(), env = process.env, requestId = undefined } = {}) {
  const cfg = config(env);
  if (!cfg.on) return { allowed: false, reason: 'off' };
  if (telegramUserId == null) return { allowed: false, reason: 'no_identity' };
  if (requestId === undefined) {
    try { const st = require('../ai/usage-ledger').current(); requestId = st ? st.requestId : null; } catch (_) { requestId = null; }
  }
  const skip = await notConcerned(pool, { adminId, telegramUserId }, now);
  if (skip) return { allowed: false, reason: skip };
  // the Telegram call happens before the lock: no connection is held over the network
  const member = await membership(telegramUserId);
  return L().withLock({ adminId, telegramUserId }, async (db) => {
    const r = await check(db, { adminId, telegramUserId }, member, { now, cfg });
    if (!r.available) return { allowed: false, reason: r.reason, resetAt: r.resetAt || null, channel: channelLabel };
    const busy = await db.query(
      `SELECT 1 FROM tariff_usage u WHERE u.subject = ANY($1) AND u.service = 'chat' AND u.status = 'reserved'
          AND u.channel = $2 AND ${L().LIVE_USAGE_SQL} LIMIT 1`, [r.subjects, via]);
    if (busy.rows.length) return { allowed: false, pending: true, reason: 'pending' };
    const jobKey = crypto.randomUUID();
    await db.query(
      `INSERT INTO tariff_usage
         (admin_id, endpoint, credits, service, status, period_id, subject, job_key, actor_id, workspace_id, channel, meta, ts, request_id)
       VALUES ($1, $2, 1, 'chat', 'reserved', NULL, $3, $4, $1, NULL, $5, $6, $7, $8)`,
      [adminId, String(endpoint).slice(0, 50), r.subjects[0], jobKey, via,
        JSON.stringify({ pool: POOL, day: dayLabel(now) }), now, requestId || null]);
    return { allowed: true, jobKey, perDay: cfg.perDay, usedToday: (r.usedToday || 0) + 1, day: dayLabel(now) };
  });
}

/** Master's view: this month and the last days - counts and dollars, never a question. */
async function report({ db = pool, now = new Date(), days = 14, env = process.env } = {}) {
  const cfg = config(env);
  const since = monthStart(now);
  const rows = await spendRows(db, since);
  const month = sumSpend(rows, cfg);
  const atCap = rows.filter(r => sumSpend([r], cfg).usd + cfg.answerUsd > cfg.userUsd).length;
  const counts = await db.query(
    `SELECT COUNT(*) FILTER (WHERE u.status = 'committed')::int AS answers,
            COUNT(DISTINCT u.subject) FILTER (WHERE u.status = 'committed')::int AS users,
            COUNT(*) FILTER (WHERE u.status = 'committed' AND u.ts >= $2)::int AS answers_today,
            COUNT(DISTINCT u.subject) FILTER (WHERE u.status = 'committed' AND u.ts >= $2)::int AS users_today
       FROM tariff_usage u WHERE ${POOL_SQL} AND u.ts >= $1`, [since, dayStart(now)]);
  const n = Math.max(1, Math.min(62, Number(days) || 14));
  const byDay = await db.query(
    `SELECT to_char((u.ts AT TIME ZONE 'Asia/Tashkent')::date, 'YYYY-MM-DD') AS day,
            COUNT(*) FILTER (WHERE u.status = 'committed')::int AS answers,
            COUNT(*) FILTER (WHERE u.status = 'released')::int AS not_delivered,
            COUNT(DISTINCT u.subject)::int AS users
       FROM tariff_usage u WHERE ${POOL_SQL} AND u.ts >= $1
      GROUP BY 1 ORDER BY 1 DESC`, [new Date(dayStart(now).getTime() - (n - 1) * 86400e3)]);
  const c = counts.rows[0] || {};
  return {
    on: cfg.on,
    membershipCheck: !!memberCheck,
    channel: channelLabel,
    limits: { perDay: cfg.perDay, userUsd: cfg.userUsd, totalUsd: cfg.totalUsd, unknownCallUsd: cfg.unknownCallUsd, answerUsd: cfg.answerUsd },
    month: {
      since: since.toISOString(), resetAt: nextMonthStart(now).toISOString(),
      answers: c.answers || 0, users: c.users || 0, attempts: month.attempts,
      knownUsd: Number(month.knownUsd.toFixed(4)), unknownCalls: month.unknownCalls, withoutRequest: month.withoutRequest,
      assumedUsd: Number(month.assumedUsd.toFixed(4)), usd: Number(month.usd.toFixed(4)),
      totalCapReached: cfg.totalUsd != null && month.usd + cfg.answerUsd > cfg.totalUsd,
      usersAtCap: atCap,
    },
    today: { answers: c.answers_today || 0, users: c.users_today || 0 },
    days: byDay.rows,
  };
}

function _resetForTests() { memberCache.clear(); totalCache = null; }

module.exports = {
  POOL, config, status, claim, report, setMembershipCheck, membership, channel,
  dayStart, monthStart, nextMonthStart, dayLabel, _resetForTests,
};
