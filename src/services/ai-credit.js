'use strict';

/**
 * AI spend at a glance (owner, 2026-12-22: "AI usage bo'yicha xarajatlarni
 * avtomatik ko'rinib turadigan bo'lishi kerak"), next to the switch to
 * GPT-6.1 Terra / GPT-6 Luna (src/ai/plan-model.js):
 *
 * - the OpenAI credit: spent since it started, what is left, the pace of the
 *   last 7 days and the day it would run out at that pace;
 * - today and this month by provider and by model (OpenAI, DeepSeek, Gemini...).
 *
 * Every number is the usage ledger's own (llm_spend_log, our price table):
 * close to the providers' bills but not the bills themselves. A call whose
 * cost is unknown is counted apart, never as $0.
 *
 *   OPENAI_CREDIT_USD    10000         the credit (OpenAI for Startups, juristAI)
 *   OPENAI_CREDIT_FROM   2026-12-19    the day it was given (UTC)
 *   OPENAI_CREDIT_UNTIL  2027-12-18    the last day it can be used (UTC)
 */

const DAY_MS = 86400e3;

function creditConfig(env = process.env) {
  const n = Number(env.OPENAI_CREDIT_USD);
  const date = (v, d) => (/^\d{4}-\d{2}-\d{2}$/u.test(String(v || '')) ? String(v) : d);
  return {
    usd: env.OPENAI_CREDIT_USD != null && env.OPENAI_CREDIT_USD !== '' && Number.isFinite(n) && n >= 0 ? n : 10000,
    from: date(env.OPENAI_CREDIT_FROM, '2026-12-19'),
    until: date(env.OPENAI_CREDIT_UNTIL, '2027-12-18'),
  };
}

// an OpenAI call: the ledger's provider, or a GPT model name in rows written before it
const IS_OPENAI = `(provider = 'openai' OR (provider IS NULL AND model ILIKE 'gpt%'))`;
const PROVIDER = `COALESCE(provider, CASE WHEN model ILIKE 'gpt%' THEN 'openai' WHEN model ILIKE 'gemini%' THEN 'gemini' WHEN model ILIKE 'deepseek%' THEN 'deepseek' ELSE 'other' END)`;
const UNKNOWN = `cost_usd IS NULL AND COALESCE(status, 'success') <> 'skipped'`;

const round = v => Math.round((Number(v) || 0) * 100) / 100;

/** Pure: the credit's state from what was spent. */
function creditState(cfg, { spentUsd = 0, last7Usd = 0 }, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const leftUsd = Math.max(0, cfg.usd - spentUsd);
  const daysLeft = Math.max(0, Math.round((Date.parse(`${cfg.until}T23:59:59Z`) - now.getTime()) / DAY_MS));
  // the pace: the last 7 days, or the days since the credit started when fewer
  const daysSince = Math.max(1, Math.min(7, Math.ceil((now.getTime() - Date.parse(`${cfg.from}T00:00:00Z`)) / DAY_MS)));
  const perDayUsd = last7Usd / daysSince;
  let runsOutOn = null;
  if (perDayUsd > 0) {
    const d = new Date(now.getTime() + (leftUsd / perDayUsd) * DAY_MS).toISOString().slice(0, 10);
    runsOutOn = d <= cfg.until ? d : null; // null: it lasts until it expires
  }
  return {
    creditUsd: cfg.usd, from: cfg.from, until: cfg.until, expired: today > cfg.until,
    spentUsd: round(spentUsd), leftUsd: round(leftUsd), usedPct: cfg.usd ? Math.round((spentUsd / cfg.usd) * 1000) / 10 : null,
    perDayUsd: round(perDayUsd), perMonthUsd: round(perDayUsd * 30), daysLeft, runsOutOn,
    // what would be left unused on the last day at this pace
    unusedAtExpiryUsd: round(Math.max(0, leftUsd - perDayUsd * daysLeft)),
  };
}

/** The whole report from the database. */
async function report(db, { now = new Date(), env = process.env } = {}) {
  const cfg = creditConfig(env);
  const day = now.toISOString().slice(0, 10);
  const month = day.slice(0, 7);
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS).toISOString().slice(0, 10);
  const [credit, byProvider, byModel] = await Promise.all([
    db.query(`SELECT COALESCE(SUM(cost_usd), 0)::float AS spent,
                     COALESCE(SUM(cost_usd) FILTER (WHERE day > $2), 0)::float AS last7,
                     COUNT(*) FILTER (WHERE ${UNKNOWN})::int AS unknown
                FROM llm_spend_log WHERE day >= $1 AND ${IS_OPENAI}`, [cfg.from, weekAgo]),
    db.query(`SELECT ${PROVIDER} AS provider,
                     COALESCE(SUM(cost_usd) FILTER (WHERE day = $1), 0)::float AS today_usd,
                     COALESCE(SUM(cost_usd), 0)::float AS month_usd,
                     COUNT(*)::int AS calls,
                     COUNT(*) FILTER (WHERE ${UNKNOWN})::int AS unknown
                FROM llm_spend_log WHERE month = $2 GROUP BY 1 ORDER BY month_usd DESC`, [day, month]),
    db.query(`SELECT model, ${PROVIDER} AS provider,
                     COALESCE(SUM(cost_usd) FILTER (WHERE day = $1), 0)::float AS today_usd,
                     COALESCE(SUM(cost_usd), 0)::float AS month_usd,
                     COUNT(*)::int AS calls
                FROM llm_spend_log WHERE month = $2 GROUP BY 1, 2 ORDER BY month_usd DESC LIMIT 20`, [day, month]),
  ]);
  const c = credit.rows[0] || {};
  const providers = byProvider.rows.map(r => ({ provider: r.provider, todayUsd: round(r.today_usd), monthUsd: round(r.month_usd), calls: r.calls, unknownCalls: r.unknown }));
  return {
    day, month,
    credit: { ...creditState(cfg, { spentUsd: Number(c.spent) || 0, last7Usd: Number(c.last7) || 0 }, now), unknownCalls: Number(c.unknown) || 0 },
    todayUsd: round(providers.reduce((a, p) => a + p.todayUsd, 0)),
    monthUsd: round(providers.reduce((a, p) => a + p.monthUsd, 0)),
    providers,
    models: byModel.rows.map(r => ({ model: r.model, provider: r.provider, todayUsd: round(r.today_usd), monthUsd: round(r.month_usd), calls: r.calls })),
  };
}

/** One line for the master's /stats in the bot. */
function statsLine(rep) {
  if (!rep || !rep.credit) return '';
  const c = rep.credit;
  const usd = v => `$${(Number(v) || 0).toFixed(2)}`;
  const tail = c.expired ? 'muddati tugagan'
    : (c.runsOutOn ? `shu sur'atda ${c.runsOutOn} da tugaydi` : `${c.until} gacha yetadi`);
  return `OpenAI krediti: ${usd(c.spentUsd)} ishlatildi, ${usd(c.leftUsd)} qoldi (${tail}). Bugun AI jami: ${usd(rep.todayUsd)}, shu oy: ${usd(rep.monthUsd)}.`;
}

module.exports = { report, creditState, creditConfig, statsLine };
