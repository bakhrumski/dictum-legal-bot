'use strict';

/**
 * How many voice commands an account may give in a period (owner, 2026-12-26:
 * "bitta user uchun oylik ovozli buyruqlar limitini o'rnatish kerak").
 *
 * The numbers are VOICE_COMMANDS in src/rag/tariff-ledger.js, one a plan;
 * VOICE_LIMIT_SINOV / _SILVER / _GOLD / _PLATINUM change them with no release
 * and at once for everybody (they are not copied into a sold period).
 * VOICE_LIMIT=off stops counting. As with every other limit: the Sinov is
 * given once, a paid period is 30 days, staff accounts are not metered.
 *
 * One command is up to 10 seconds of sound; longer speech is several, because
 * the engine is paid by the second. Counted: the "Buyruq" button - its live
 * text and, when that does not work, its recording (once, not twice). Not
 * counted: a command typed there (no engine is called), dictation into a
 * field, and voice notes in the bot (they have the limits of what they ask).
 * A command is taken before the sound goes to the engine and given back when
 * nothing was heard.
 *
 * The rows are tariff_usage's own, service 'voice': reserve -> settle /
 * release, under the ledger's lock, so ten tabs cannot pass the limit. The
 * other counters of that table leave this service out.
 */

const crypto = require('crypto');

const SERVICE = 'voice';
const SILENCE_FREE_SEC = 10; // that much silence is given back; more was paid for
const GRACE_MS = 20000;

const isOff = () => String(process.env.VOICE_LIMIT || 'on').trim().toLowerCase() === 'off';

/** The limit of a plan now: the environment's number, else the catalogue's. */
function limitOf(plan, env = process.env) {
  const own = require('../rag/tariff-ledger').VOICE_COMMANDS;
  const v = String(env[`VOICE_LIMIT_${String(plan).toUpperCase()}`] == null ? '' : env[`VOICE_LIMIT_${String(plan).toUpperCase()}`]).trim();
  if (/^\d{1,6}$/u.test(v)) return Number(v);
  return own.perPeriod[plan] || 0;
}

/** Commands a piece of speech counts as. */
function unitsOf(seconds) {
  return Math.max(1, Math.ceil(Math.max(0, Number(seconds) || 0) / require('../rag/tariff-ledger').VOICE_COMMANDS.unitSec - 0.001));
}

function createCommandLimit({ ledger = require('../rag/tariff-ledger'), db = null, log = console, now = () => new Date() } = {}) {
  const pool = () => db || require('../database/db').pool;
  // a live session that was charged but gave the page no answer: its recording comes next and is the same command
  const paid = new Map(); // adminId -> { units, until }

  function view(ent, used) {
    const plan = ent.plan || 'sinov', limit = limitOf(plan);
    return { metered: true, plan, once: ent.kind === 'trial' || ent.kind === 'none', limit, used, left: Math.max(0, limit - used), endsAt: ent.period ? ent.period.ends_at : null };
  }
  const idsOf = ent => (ent.period ? [ent.period.id] : (ent.periods || []).map(p => p.id));

  /** What is left, read-only; null: not metered (staff, switched off) or not known now. */
  async function state(adminId) {
    if (isOff() || !adminId) return null;
    try {
      const ent = await ledger.resolveEntitlement(pool(), { adminId }, { now: now(), createTrial: false });
      if (ent.kind === 'staff' || ent.reason === 'unknown_user') return null;
      return view(ent, await ledger.usedUnits(pool(), idsOf(ent), SERVICE));
    } catch (e) { log.warn('[VOICE-LIMIT] state:', e.message); return null; }
  }

  /**
   * Take `units` before the engine is called: { ok, key, state }. key null:
   * nothing to settle. A command that starts inside the limit may end a
   * little over it (its length is known at the end); the next one is refused.
   * The database does not answer: the command goes on, as chat does (D-5).
   */
  async function take(adminId, { units = 1, endpoint, requestId = null } = {}) {
    if (isOff() || !adminId) return { ok: true, key: null, state: null };
    try {
      return await ledger.withLock({ adminId }, async (c) => {
        const at = now();
        const ent = await ledger.resolveEntitlement(c, { adminId }, { now: at });
        if (ent.kind === 'staff') return { ok: true, key: null, state: null };
        if (ent.kind === 'none') return { ok: false, key: null, state: view(ent, limitOf('sinov')) };
        const ids = idsOf(ent);
        const before = view(ent, await ledger.usedUnits(c, ids, SERVICE));
        if (before.left < 1) return { ok: false, key: null, state: before };
        const key = crypto.randomUUID();
        await c.query(
          `INSERT INTO tariff_usage (admin_id, endpoint, credits, service, status, period_id, subject, job_key, actor_id, channel, ts, request_id)
           VALUES ($1, $2, $3, '${SERVICE}', 'reserved', $4, $5, $6, $1, 'web', $7, $8)`,
          [adminId, endpoint, units, ids[0], ent.subjects[0], key, at, requestId]);
        return { ok: true, key, units, state: view(ent, before.used + units) };
      });
    } catch (e) { log.warn('[VOICE-LIMIT] take:', e.message); return { ok: true, key: null, state: null }; }
  }

  /** The command was heard: it counts, with its real length. Returns the state after it. */
  async function settle(taken, seconds) {
    if (!taken || !taken.key) return taken ? taken.state : null;
    const units = unitsOf(seconds);
    try {
      await pool().query(`UPDATE tariff_usage SET status = 'committed', credits = $2, finalized_at = now() WHERE job_key = $1 AND status = 'reserved'`, [taken.key, units]);
    } catch (e) { log.warn('[VOICE-LIMIT] settle:', e.message); }
    const s = taken.state, used = s.used - taken.units + units;
    return { ...s, used, left: Math.max(0, s.limit - used) };
  }

  /** Nothing was heard: the command is given back. */
  async function giveBack(taken, reason = 'nothing_heard') {
    if (!taken || !taken.key) return;
    try { await ledger.release(taken.key, reason, { db: pool() }); } catch (e) { log.warn('[VOICE-LIMIT] release:', e.message); }
  }

  /** The end of a live session. answered: the page has its result; false: it may send the recording of the same words. */
  function liveEnded(adminId, taken, { seconds, heard, answered }) {
    if (!heard && seconds < SILENCE_FREE_SEC) return giveBack(taken);
    if (!answered && taken && taken.key) paid.set(adminId, { units: unitsOf(seconds), until: Date.now() + GRACE_MS });
    return settle(taken, seconds);
  }

  /** take() for the recording: free when the live session of the same words was already counted. */
  async function takeRecording(adminId, seconds) {
    const p = paid.get(adminId);
    paid.delete(adminId);
    const units = unitsOf(seconds) - (p && p.until > Date.now() ? p.units : 0);
    if (units <= 0) return { ok: true, key: null, state: await state(adminId) };
    let requestId = null;
    try { const st = require('../ai/usage-ledger').current(); requestId = st ? st.requestId : null; } catch (_) { /* no request scope */ }
    return { ...await take(adminId, { units, endpoint: '/api/voice/dictate', requestId }), extra: units };
  }

  return { state, take, takeRecording, settle, giveBack, liveEnded };
}

/** What a refused command says; the page writes its own words from `voice`. */
function refusal(state, lang = 'uz') {
  const ru = lang === 'ru';
  return { error: 'voice_limit', voice: state,
    message: ru ? `Лимит голосовых команд исчерпан (${state.used}/${state.limit}).` : `Ovozli buyruqlar limiti tugadi (${state.used}/${state.limit}).` };
}

module.exports = { createCommandLimit, limitOf, unitsOf, refusal, SERVICE };
