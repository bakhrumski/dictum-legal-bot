'use strict';

/**
 * Voice commands level 2 over HTTP (V1, docs/design/ovozli-buyruqlar-2.md §4):
 *
 *   GET  /api/voice/command/button -> { button, live, voice }: whether this account sees "Buyruq" on every page (VOICE_BUTTON)
 *   POST /api/voice/command/parse { text, place: 'chat'|'matters'|'button', voice, lang }
 *        -> { command: null } | { command: { kind, action, label, name, route?, href?, token, level, undo, instant } }
 *           instant: the page runs it at once (src/voice/actions.js, VOICE_INSTANT)
 *   POST /api/voice/command/run   { token, lastMatterId, matterId, context: { chatId, title } }
 *        -> open / blocked: { route | href } (the page goes there), by name: { item } or { find, many, items };
 *           matter: what src/matters/commands.js answers (its own confirmations stay);
 *           several under one name: { matters, again } - run again with token: again, matterId;
 *           context: copy / Word / analysis are done by the page; attaching the
 *           chat to a named matter is written here (else the page's picker)
 *
 *   POST /api/voice/command/event { token, outcome: 'as_question'|'cancel' }
 *        -> the card was sent as a question or cancelled (V5): counted, the token dropped
 *   GET  /api/admin/voice-commands?days=7 (master): the weekly counts
 *
 * Every shown, run, cancelled or questioned command is one code-only row
 * (src/voice/command-events.js; no text, no account).
 * Nothing is run by parse; run needs the token parse gave this account. No AI,
 * no tariff unit. VOICE_COMMANDS=off stops it (the app then treats the text as
 * typed, as before).
 */

const commands = require('./commands');
const events = require('./command-events');
const actions = require('./actions');

function mountVoiceCommandRoutes(app, { requireAuth, requireSameOrigin, requireMasterAdmin = null, pool, matterStore = null, dictationOn = () => true, limit = null }) {
  const off = () => String(process.env.VOICE_COMMANDS || '').toLowerCase() === 'off';
  const me = req => req.session.adminId;
  const startsAtOnce = actions.createInstantGate({ pool });
  const hasButton = actions.createInstantGate({ pool, name: 'VOICE_BUTTON' });
  const guard = fn => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (off()) return res.status(503).json({ error: 'unavailable' });
    try { await fn(req, res); } catch (e) {
      console.error('[VOICE-CMD]', req.path, e.message);
      if (!res.headersSent) res.status(500).json({ error: 'failed' });
    }
  };

  /** The human queue and Boshqaruv are for staff: for anyone else they are not a command. */
  async function isStaff(adminId) {
    try { const r = await pool.query('SELECT role FROM admins WHERE id = $1', [adminId]); return !!(r.rows[0] && r.rows[0].role && r.rows[0].role !== 'user'); } catch (e) { return false; }
  }

  /** What the page gets for a text: the command with its token, or null. Also used by /api/voice/dictate for the button. */
  async function describe(text, adminId, { place, voice }) {
    const cmd = commands.parse(text, { place, voice });
    if (!cmd || (cmd.staff && !await isStaff(adminId))) return null;
    const via = voice ? 'voice' : 'text';
    const token = commands.issue(cmd, adminId, Date.now(), { place, via });
    events.note(pool, { place, kind: cmd.kind, action: cmd.action, outcome: 'shown', via, lang: cmd.lang });
    const rule = actions.ruleOf(cmd);
    const instant = rule.starts && await startsAtOnce(adminId);
    // direct: the page is known already, so it opens without waiting for /run
    const direct = cmd.kind === 'open' && !cmd.q && !!cmd.route;
    return { kind: cmd.kind, action: cmd.action, label: cmd.label, name: cmd.name || null, route: cmd.route, href: cmd.href, token, level: rule.level, undo: rule.undo, leaves: !!cmd.leaves, direct, instant };
  }

  app.get('/api/voice/command/button', requireAuth, guard(async (req, res) => {
    const button = !!dictationOn() && await hasButton(me(req));
    // live: the text appears while the person speaks (src/voice/live-speech.js)
    // voice: the seconds left in this period (command-limit.js); null - not metered
    res.json({ button, live: button && require('./live-speech').liveOn(), voice: button && limit ? await limit.state(me(req)) : null });
  }));

  app.post('/api/voice/command/parse', requireSameOrigin, requireAuth, guard(async (req, res) => {
    const b = req.body || {};
    const place = ['chat', 'matters', 'button'].includes(b.place) ? b.place : 'chat';
    res.json({ command: await describe(b.text, me(req), { place, voice: b.voice === true }) });
  }));

  app.post('/api/voice/command/run', requireSameOrigin, requireAuth, guard(async (req, res) => {
    const b = req.body || {};
    const store = matterStore || require('../matters/store').createMatterStore({ db: pool, resolveEntitlement: require('../rag/tariff-ledger').resolveEntitlement });
    const ctx = b.context && typeof b.context === 'object' ? { chatId: b.context.chatId, title: b.context.title } : null;
    const held = commands.peek(b.token, me(req));
    const out = await commands.run(b.token, { adminId: me(req), store, db: pool, lastMatterId: b.lastMatterId || null, matterId: b.matterId || null, context: ctx });
    if (!out.ok) return res.status(out.status || 400).json({ error: out.error, message: out.message || null });
    // run, or run and it asked something back (a name, a matter to pick, a confirmation)
    if (held) events.note(pool, { ...held, outcome: out.needsTitle || out.needsPick || out.confirm || out.again || out.kind === 'agenda' ? 'ask' : 'run' });
    const { ok, ...rest } = out;
    res.json(rest);
  }));

  app.post('/api/voice/command/event', requireSameOrigin, requireAuth, guard(async (req, res) => {
    const b = req.body || {};
    const outcome = ['as_question', 'cancel'].includes(b.outcome) ? b.outcome : null;
    if (!outcome) return res.status(400).json({ error: 'outcome' });
    const held = commands.peek(b.token, me(req));
    // before a run, or right after one (taken back with "Orqaga" / "Qaytarish", or it was a question)
    const codes = held || commands.takeDone(b.token, me(req));
    if (codes) {
      commands.drop(b.token, me(req));
      events.note(pool, { ...codes, outcome });
    }
    res.json({ ok: true });
  }));

  if (requireMasterAdmin) {
    app.get('/api/admin/voice-commands', requireMasterAdmin, async (req, res) => {
      res.set('Cache-Control', 'no-store');
      try { res.json(await events.summary(pool, { days: req.query.days })); } catch (e) {
        if (/does not exist/u.test(String(e && e.message))) return res.json({ days: 7, items: [], total: null, unavailable: true });
        console.error('[VOICE-CMD] summary failed:', e.message);
        res.status(500).json({ error: 'failed' });
      }
    });
  }
  return { describe, hasButton };
}

module.exports = { mountVoiceCommandRoutes };
