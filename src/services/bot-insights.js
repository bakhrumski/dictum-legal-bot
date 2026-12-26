'use strict';

/**
 * The master's /stats in the bot (owner, 2026-12-18): how many questions the bot answered and
 * how many failed, how many people liked an answer, what the bot's AI cost, and whether its
 * people are in the required channel. Counts and dollars only - never a question, an answer
 * or a name.
 *
 * Where each number comes from:
 * - questions: ai_requests rows of the bot (service 'telegram', a text or voice message), by the
 *   outcome the bot writes there (src/bot/bot.js). Since this change a failed answer is written
 *   as 'agent_error' / 'not_delivered'; before it a failure left no outcome, so older failures are
 *   in "no outcome". A message where no AI ran at all (a menu, a file for the lawyer) has no row.
 * - AI cost: llm_spend_log calls of those bot requests (every message and button of the bot).
 *   A call whose cost is unknown is counted apart, never as $0.
 * - 👍 / 👎: tg_answer_votes (migration 054), one press per answer - from this change on.
 * - channel: Telegram's own subscriber count, and tg_channel_membership - the membership the bot
 *   saw when it checked a person (the free daily question checks it), plus the people active this
 *   month that the master's /stats checks itself when they were not checked in the last day.
 */

const TZ_MS = 5 * 3600e3; // Asia/Tashkent: UTC+5, no daylight saving

function dayStart(now = new Date()) {
  return new Date(Math.floor((now.getTime() + TZ_MS) / 86400e3) * 86400e3 - TZ_MS);
}
function monthStart(now = new Date()) {
  const d = new Date(now.getTime() + TZ_MS);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - TZ_MS);
}
function tashkentDate(value) {
  if (!value) return null;
  const d = new Date(new Date(value).getTime() + TZ_MS);
  return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;
}

const MISSING_TABLE = '42P01';
const tolerate = (fallback) => (error) => {
  if (error && error.code === MISSING_TABLE) return fallback;
  throw error;
};

// ── Outcomes of a bot message (agentResult.action in src/bot/bot.js) ─────────
const BUCKET = Object.freeze({
  limit: ['quota_exceeded', 'quota_unavailable', 'answer_pending', 'test_budget_exhausted'],
  lawyer: ['attorney_matches', 'attorney_request', 'attorney_intake_started', 'attorney_problem_required',
    'attorney_choice_required', 'attorney_compare', 'attorney_contact_shared', 'paid_service', 'escalate',
    'human_takeover', 'document_intake_started'],
  failed: ['agent_error', 'not_delivered', 'agent_failed', 'agent_unavailable', 'tool_failed', 'matter_failed',
    'attorney_contact_unavailable'],
  conversation: ['greeting', 'clarify', 'offtopic', 'account_help', 'identity', 'menu_selection_required',
    'intake_cancelled', 'attorney_contact_cancelled', 'agent_cancelled'],
});

function bucketOf(outcome, delivered) {
  if (outcome === 'answered') return delivered === 'false' ? 'failed' : 'answered';
  if (!outcome) return 'unknown';
  for (const [name, list] of Object.entries(BUCKET)) if (list.includes(outcome)) return name;
  return 'other';
}

const emptyPeriod = () => ({ answered: 0, escalated: 0, limit: 0, lawyer: 0, failed: 0, conversation: 0, other: 0, unknown: 0 });

async function questionStats(db, { day, month }) {
  const r = await db.query(`
    SELECT r.outcome,
           COALESCE(r.legal_check->>'delivered', '') AS delivered,
           COALESCE(r.legal_check->>'escalate', '') AS escalate,
           COUNT(*) FILTER (WHERE r.started_at >= $1)::int AS today,
           COUNT(*) FILTER (WHERE r.started_at >= $2)::int AS month,
           COUNT(*)::int AS total
      FROM ai_requests r
     WHERE r.service = 'telegram' AND r.kind IN ('text', 'voice')
     GROUP BY 1, 2, 3`, [day, month]);
  const out = { today: emptyPeriod(), month: emptyPeriod(), total: emptyPeriod() };
  for (const row of r.rows) {
    const b = bucketOf(row.outcome, row.delivered);
    for (const p of ['today', 'month', 'total']) {
      const n = Number(row[p]) || 0;
      out[p][b] += n;
      if (b === 'answered' && row.escalate === 'true') out[p].escalated += n;
    }
  }
  const people = await db.query(`
    SELECT COUNT(DISTINCT r.chat_id) FILTER (WHERE r.started_at >= $1)::int AS month_people,
           COUNT(DISTINCT r.chat_id)::int AS total_people,
           MIN(r.started_at) AS since
      FROM ai_requests r
     WHERE r.service = 'telegram' AND r.kind IN ('text', 'voice') AND r.outcome = 'answered'
       AND COALESCE(r.legal_check->>'delivered', '') <> 'false'`, [month]);
  const p = people.rows[0] || {};
  const since = await db.query(`SELECT MIN(started_at) AS since FROM ai_requests WHERE service = 'telegram'`);
  out.people = { month: Number(p.month_people) || 0, total: Number(p.total_people) || 0 };
  out.since = (since.rows[0] && since.rows[0].since) || null;
  return out;
}

async function costStats(db, { day, month }) {
  const r = await db.query(`
    SELECT COALESCE(SUM(l.cost_usd) FILTER (WHERE r.started_at >= $1), 0)::float AS today_usd,
           COALESCE(SUM(l.cost_usd) FILTER (WHERE r.started_at >= $2), 0)::float AS month_usd,
           COALESCE(SUM(l.cost_usd), 0)::float AS total_usd,
           COUNT(*) FILTER (WHERE r.started_at >= $2 AND l.cost_usd IS NULL AND COALESCE(l.status, 'success') <> 'skipped')::int AS month_unknown,
           COUNT(*) FILTER (WHERE l.cost_usd IS NULL AND COALESCE(l.status, 'success') <> 'skipped')::int AS total_unknown,
           MIN(r.started_at) AS since
      FROM ai_requests r JOIN llm_spend_log l ON l.request_id = r.request_id
     WHERE r.service = 'telegram'`, [day, month]);
  const row = r.rows[0] || {};
  return {
    todayUsd: Number(row.today_usd) || 0,
    monthUsd: Number(row.month_usd) || 0,
    totalUsd: Number(row.total_usd) || 0,
    monthUnknownCalls: Number(row.month_unknown) || 0,
    totalUnknownCalls: Number(row.total_unknown) || 0,
    since: row.since || null,
  };
}

async function voteStats(db, { month }) {
  const r = await db.query(`
    SELECT COUNT(*) FILTER (WHERE helpful AND created_at >= $1)::int AS month_up,
           COUNT(*) FILTER (WHERE NOT helpful AND created_at >= $1)::int AS month_down,
           COUNT(*) FILTER (WHERE helpful)::int AS total_up,
           COUNT(*) FILTER (WHERE NOT helpful)::int AS total_down,
           MIN(created_at) AS since
      FROM tg_answer_votes`, [month]);
  const row = r.rows[0] || {};
  return {
    month: { up: Number(row.month_up) || 0, down: Number(row.month_down) || 0 },
    total: { up: Number(row.total_up) || 0, down: Number(row.total_down) || 0 },
    since: row.since || null,
  };
}

async function channelStats(db, { month }) {
  const r = await db.query(`
    WITH active AS (
      SELECT DISTINCT chat_id FROM tg_bot_daily_activity WHERE activity_day >= ($1::timestamptz AT TIME ZONE 'Asia/Tashkent')::date AND chat_id > 0)
    SELECT COUNT(*)::int AS active,
           COUNT(m.telegram_user_id) FILTER (WHERE m.is_member)::int AS active_members,
           COUNT(m.telegram_user_id) FILTER (WHERE NOT m.is_member)::int AS active_not_members,
           (SELECT COUNT(*) FILTER (WHERE is_member) FROM tg_channel_membership)::int AS seen_members,
           (SELECT COUNT(*) FROM tg_channel_membership)::int AS seen,
           (SELECT COUNT(*) FROM tg_channel_membership WHERE joined_at >= $1)::int AS joined_month,
           (SELECT COUNT(*) FROM tg_channel_membership WHERE joined_at IS NOT NULL)::int AS joined_total,
           (SELECT COUNT(*) FROM tg_channel_membership WHERE left_at >= $1)::int AS left_month,
           (SELECT MIN(first_checked_at) FROM tg_channel_membership) AS since
      FROM active a LEFT JOIN tg_channel_membership m ON m.telegram_user_id = a.chat_id`, [month]);
  const row = r.rows[0] || {};
  const active = Number(row.active) || 0;
  const members = Number(row.active_members) || 0;
  const notMembers = Number(row.active_not_members) || 0;
  return {
    active: { people: active, members, notMembers, unknown: Math.max(0, active - members - notMembers) },
    seen: { people: Number(row.seen) || 0, members: Number(row.seen_members) || 0 },
    joined: { month: Number(row.joined_month) || 0, total: Number(row.joined_total) || 0 },
    leftMonth: Number(row.left_month) || 0,
    since: row.since || null,
  };
}

// ── Writers ─────────────────────────────────────────────────────────────────
/** One 👍 / 👎 per answer message; a second press on the same message changes nothing. */
async function recordVote(db, { chatId, messageId, helpful }) {
  if (chatId == null || messageId == null || typeof helpful !== 'boolean') return false;
  const r = await db.query(
    `INSERT INTO tg_answer_votes (chat_id, message_id, helpful) VALUES ($1, $2, $3)
     ON CONFLICT (chat_id, message_id) DO NOTHING RETURNING chat_id`, [chatId, messageId, helpful]);
  return r.rows.length > 0;
}

// The same answer is not written again within this time (the free question checks on every message).
const MEMBERSHIP_WRITE_MS = 10 * 60e3;
const lastWritten = new Map();

/** The channel membership the bot just saw (true / false; "could not check" is not written). */
async function recordMembership(db, { telegramUserId, member, nowMs = Date.now() }) {
  if (telegramUserId == null || typeof member !== 'boolean' || !(Number(telegramUserId) > 0)) return false;
  const key = String(telegramUserId);
  const hit = lastWritten.get(key);
  if (hit && hit.member === member && nowMs - hit.at < MEMBERSHIP_WRITE_MS) return false;
  await db.query(`
    INSERT INTO tg_channel_membership (telegram_user_id, is_member) VALUES ($1, $2)
    ON CONFLICT (telegram_user_id) DO UPDATE SET
      joined_at = CASE WHEN NOT tg_channel_membership.is_member AND EXCLUDED.is_member THEN now() ELSE tg_channel_membership.joined_at END,
      left_at   = CASE WHEN tg_channel_membership.is_member AND NOT EXCLUDED.is_member THEN now() ELSE tg_channel_membership.left_at END,
      is_member = EXCLUDED.is_member,
      checked_at = now()`, [telegramUserId, member]);
  if (lastWritten.size > 5000) lastWritten.clear();
  lastWritten.set(key, { member, at: nowMs });
  return true;
}

/**
 * People active this month whose membership was not checked in the last day (at most `limit`).
 * The master's /stats checks them, so the channel line covers this month's people at once.
 */
async function staleActiveMembers(db, { now = new Date(), limit = 100 } = {}) {
  const r = await db.query(`
    SELECT DISTINCT a.chat_id
      FROM tg_bot_daily_activity a
      LEFT JOIN tg_channel_membership m ON m.telegram_user_id = a.chat_id
     WHERE a.activity_day >= ($1::timestamptz AT TIME ZONE 'Asia/Tashkent')::date AND a.chat_id > 0
       AND (m.telegram_user_id IS NULL OR m.checked_at < now() - interval '1 day')
     LIMIT $2`, [monthStart(now), limit]);
  return r.rows.map(row => row.chat_id);
}

/**
 * Check `ids` with `check(id)` -> { member: true | false | null }, a few at a time, and write the
 * answers. Returns how many were checked and how many Telegram could not answer.
 */
async function refreshMembership(db, ids, check, { concurrency = 4 } = {}) {
  const queue = [...ids];
  let checked = 0, unknown = 0;
  const worker = async () => {
    while (queue.length) {
      const id = queue.shift();
      let r = null;
      try { r = await check(id); } catch (_) { r = null; }
      if (r && typeof r.member === 'boolean') {
        await recordMembership(db, { telegramUserId: id, member: r.member }).catch(() => {});
        checked++;
      } else unknown++;
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, queue.length)) }, worker));
  return { checked, unknown };
}

// ── The report ──────────────────────────────────────────────────────────────
async function report(db, { now = new Date(), users = null, channelCount = null } = {}) {
  const day = dayStart(now);
  const month = monthStart(now);
  const [questions, cost, votes, channel, ai] = await Promise.all([
    questionStats(db, { day, month }).catch(tolerate(null)),
    costStats(db, { day, month }).catch(tolerate(null)),
    voteStats(db, { month }).catch(tolerate(null)),
    channelStats(db, { month }).catch(tolerate(null)),
    // the whole platform's AI spend and the OpenAI credit (src/services/ai-credit.js, 2026-12-22)
    require('./ai-credit').report(db, { now }).catch(() => null),
  ]);
  return { users, questions, cost, votes, channel, channelCount, ai, generatedAt: now };
}

// ── The message (Telegram HTML) ─────────────────────────────────────────────
const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const b = (v) => `<b>${esc(v)}</b>`;
function usd(v) {
  const n = Number(v) || 0;
  if (n === 0) return '$0';
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`;
}
const pct = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—');

function formatReport(rep, { channel = '' } = {}) {
  const lines = ['📊 <b>JuristAI bot statistikasi — master uchun</b>', ''];

  if (rep.users) {
    lines.push('👥 <b>Foydalanuvchilar</b>',
      `Bugun: ${b(rep.users.dailyUsers)} · Shu oy: ${b(rep.users.monthlyUsers)} · Jami: ${b(rep.users.totalUsers)}`, '');
  }

  const q = rep.questions;
  if (q) {
    const asked = (p) => p.answered + p.limit + p.lawyer + p.failed + p.other + p.unknown;
    lines.push('❓ <b>Savollar</b> (shu oy / jami)',
      `AI javob berdi: ${b(q.month.answered)} / ${b(q.total.answered)} — ${q.people.month} / ${q.people.total} kishiga`,
      `   shundan yuristga ham yuborildi: ${q.month.escalated} / ${q.total.escalated}`,
      `Limit tugagan, javob berilmadi: ${q.month.limit} / ${q.total.limit}`,
      `Yurist yoki xizmatga yo'naltirildi: ${q.month.lawyer} / ${q.total.lawyer}`,
      `Xato, javob yetib bormadi: ${q.month.failed} / ${q.total.failed}`);
    if (q.month.unknown || q.total.unknown) lines.push(`Natijasi yozilmagan: ${q.month.unknown} / ${q.total.unknown}`);
    if (q.month.other || q.total.other) lines.push(`Boshqa amallar (hujjatlar, ishlar): ${q.month.other} / ${q.total.other}`);
    lines.push(`Suhbat (salom, aniqlashtirish): ${q.month.conversation} / ${q.total.conversation}`,
      `Shu oy javob ulushi: ${b(pct(q.month.answered, asked(q.month)))} (suhbatsiz)`,
      `Bugun: javob ${q.today.answered}, xato ${q.today.failed}, limit ${q.today.limit}`, '');
  } else lines.push('❓ Savollar: hisob jadvali hali yo\'q.', '');

  const v = rep.votes;
  if (v) {
    lines.push('👍 <b>Baholar</b> (shu oy / jami)',
      `Foydali: ${b(v.month.up)} / ${b(v.total.up)} · Noto'g'ri yoki to'liq emas: ${b(v.month.down)} / ${b(v.total.down)}`,
      `Qoniqish (shu oy): ${b(pct(v.month.up, v.month.up + v.month.down))}`);
    if (q && q.month.answered) lines.push(`Baho qoldirgani: ${pct(v.month.up + v.month.down, q.month.answered)} javobga`);
    lines.push('');
  } else lines.push('👍 Baholar: jadval hali yo\'q (yangilanish chiqqanda paydo bo\'ladi).', '');

  const c = rep.cost;
  if (c) {
    const perAnswer = q && q.month.answered ? c.monthUsd / q.month.answered : null;
    lines.push('💵 <b>AI xarajati (bot)</b>',
      `Bugun: ${b(usd(c.todayUsd))} · Shu oy: ${b(usd(c.monthUsd))} · Jami: ${b(usd(c.totalUsd))}`);
    if (perAnswer != null) lines.push(`Bir javobga o'rtacha (shu oy): ${b(usd(perAnswer))}`);
    if (c.monthUnknownCalls || c.totalUnknownCalls) lines.push(`Narxi noma'lum chaqiruvlar (hisobga kirmagan): ${c.monthUnknownCalls} / ${c.totalUnknownCalls}`);
    lines.push('');
  } else lines.push('💵 AI xarajati: hisob jadvali hali yo\'q.', '');

  if (rep.ai) lines.push('💳 <b>Butun platforma va OpenAI krediti</b>', esc(require('./ai-credit').statsLine(rep.ai)), '');

  const ch = rep.channel;
  lines.push(`📢 <b>Kanal</b>${channel ? ` (${esc(channel)})` : ''}`);
  if (rep.channelCount != null) lines.push(`Obunachilar: ${b(rep.channelCount)}`);
  if (ch) {
    lines.push(`Shu oy faol ${ch.active.people} kishidan: a'zo ${b(ch.active.members)}, a'zo emas ${b(ch.active.notMembers)}` +
      (ch.active.unknown ? `, tekshirib bo'lmadi ${ch.active.unknown}` : ''),
    `Bot tekshirgandan keyin obuna bo'ldi: ${ch.joined.month} (shu oy) / ${ch.joined.total} (jami)` +
      (ch.leftMonth ? ` · shu oy chiqib ketdi: ${ch.leftMonth}` : ''));
  } else if (rep.channelCount == null) lines.push('Ma\'lumot yo\'q.');
  lines.push('');

  const since = [];
  if (q && q.since) since.push(`savollar ${tashkentDate(q.since)}`);
  if (c && c.since) since.push(`xarajat ${tashkentDate(c.since)}`);
  if (v) since.push(`baholar ${v.since ? tashkentDate(v.since) : 'shu yangilanishdan'}`);
  if (ch) since.push(`kanal ${ch.since ? tashkentDate(ch.since) : 'shu yangilanishdan'}`);
  if (since.length) lines.push(`<i>Hisob boshlangan sana: ${since.join(', ')}. Xabarlar matni va ismlar ko'rsatilmaydi.</i>`);
  else lines.push('<i>Xabarlar matni va ismlar ko\'rsatilmaydi.</i>');
  return lines.join('\n');
}

function _resetForTests() { lastWritten.clear(); }

module.exports = {
  report, formatReport, recordVote, recordMembership, staleActiveMembers, refreshMembership,
  bucketOf, BUCKET, dayStart, monthStart, _resetForTests,
};
