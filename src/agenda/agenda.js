'use strict';

/**
 * The day's plan (2026-12-26, owner: "bugun nima ishlarim bor" should show
 * the day's court hearings and their times, meetings with clients - whatever
 * is on the dashboard). One list from what the platform already holds:
 *
 *   - `matter_deadlines` (migration 058): hearings, meetings, deadlines and
 *     tasks, of a matter the person reaches, or their own with no matter;
 *   - Workspace tasks assigned to them, by their due date;
 *   - what waits for them: unread words of clients.
 *
 * Dates are the days of Tashkent; a time is the clock there. No AI, no unit.
 * Rights are the matter's own (src/matters/store.js accessOf): a viewer sees
 * a matter's dates and changes nothing; another person's own rows are 404.
 */

const { accessOf, MatterError } = require('../matters/store');

const KINDS = ['hearing', 'meeting', 'deadline', 'task'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const isUuid = v => typeof v === 'string' && UUID.test(v);
const DAY = 86400000;
const MAX_OWN = 1000;
const LATE_DAYS = 30; // what was not done stays in sight this long
const fail = (status, code, message) => new MatterError(status, code, message);
const clean = (v, max) => String(v == null ? '' : v).replace(/\s+/gu, ' ').trim().slice(0, max);

/** Today in Tashkent (UTC+5, no summer time), and a day by its distance. */
const today = (now = Date.now()) => new Date(now + 5 * 3600000).toISOString().slice(0, 10);
const addDays = (ymd, n) => new Date(Date.parse(ymd) + n * DAY).toISOString().slice(0, 10);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/u.test(String(v || '')) && !Number.isNaN(Date.parse(v)) && new Date(Date.parse(v)).toISOString().slice(0, 10) === v;
const isTime = v => /^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(String(v || ''));

/** A missing table (an older database) drops only that part. */
async function safe(fn, none) { try { return await fn(); } catch (e) { if (e && (e.code === '42P01' || e.code === '42703')) return none; throw e; } }

const SELECT = `SELECT d.id, d.title, to_char(d.due_on, 'YYYY-MM-DD') AS date, to_char(d.at_time, 'HH24:MI') AS time, d.kind, d.done_at, d.client_visible,
         d.owner_id, d.matter_id, m.title AS matter_title, m.owner_id AS matter_owner, m.workspace_id, m.status AS matter_status
    FROM matter_deadlines d LEFT JOIN matters m ON m.id = d.matter_id`;
// the matters the person reaches: their own, or of a live Workspace they are in
const MINE = `(d.matter_id IS NULL AND d.owner_id = $1 OR d.matter_id IN (
    SELECT mm.id FROM matters mm LEFT JOIN workspace_members wm ON wm.workspace_id = mm.workspace_id AND wm.user_id = $1
      LEFT JOIN workspaces w ON w.id = mm.workspace_id
     WHERE mm.deleted_at IS NULL AND (mm.owner_id = $1 OR (wm.user_id IS NOT NULL AND w.deleted_at IS NULL))))`;
const view = r => ({ id: r.id, source: 'agenda', kind: r.kind, title: r.title, date: r.date, time: r.time || null, done: !!r.done_at,
  matterId: r.matter_id || null, matterTitle: r.matter_title || null, clientVisible: !!r.client_visible });
const byTime = (a, b) => (a.date === b.date ? (a.time || '99').localeCompare(b.time || '99') : a.date.localeCompare(b.date));

function createAgenda({ db }) {
  /** What is between two days (at most 31 of them). */
  async function between(adminId, from, to, { open = false } = {}) {
    const [rows, tasks] = await Promise.all([
      safe(async () => (await db.query(`${SELECT} WHERE ${MINE} AND d.due_on BETWEEN $2 AND $3 ${open ? 'AND d.done_at IS NULL' : ''}
          AND (d.matter_id IS NULL OR m.status = 'open') ORDER BY d.due_on, d.at_time NULLS LAST, d.created_at LIMIT 300`, [adminId, from, to])).rows.map(view), []),
      safe(async () => (await db.query(
        `SELECT t.id, t.title, to_char(t.due_date, 'YYYY-MM-DD') AS date, t.status, w.name AS ws FROM workspace_tasks t
           JOIN workspace_task_assignees a ON a.workspace_id = t.workspace_id AND a.task_id = t.id AND a.user_id = $1
           JOIN workspaces w ON w.id = t.workspace_id AND w.deleted_at IS NULL
          WHERE t.deleted_at IS NULL AND t.status <> 'cancelled' ${open ? "AND t.status <> 'done'" : ''} AND t.due_date BETWEEN $2 AND $3
          ORDER BY t.due_date LIMIT 100`, [adminId, from, to])).rows
        .map(t => ({ id: t.id, source: 'workspace', kind: 'task', title: t.title, date: t.date, time: null, done: t.status === 'done', matterId: null, matterTitle: t.ws || null })), []),
    ]);
    return rows.concat(tasks).sort(byTime);
  }

  /** What waits for the person whatever the day is. */
  async function waiting(adminId) {
    return safe(async () => {
      const ids = (await db.query('SELECT id FROM matters WHERE deleted_at IS NULL AND owner_id = $1 LIMIT 500', [adminId])).rows.map(r => r.id);
      if (!ids.length) return { messages: 0, messagesMatter: null };
      const got = Object.entries(await require('../matters/portal').createPortal({ db }).unread(adminId, 'lawyer', ids)).filter(([, n]) => n > 0);
      return { messages: got.reduce((sum, [, n]) => sum + Number(n), 0), messagesMatter: got.length === 1 ? got[0][0] : null };
    }, { messages: 0, messagesMatter: null });
  }

  async function plan(adminId, { from, days = 1, now = Date.now() } = {}) {
    const t = today(now);
    const start = isDate(from) ? from : t;
    const n = Math.min(31, Math.max(1, parseInt(days, 10) || 1));
    const [items, late, wait] = await Promise.all([
      between(adminId, start, addDays(start, n - 1)),
      between(adminId, addDays(t, -LATE_DAYS), addDays(t, -1), { open: true }),
      waiting(adminId),
    ]);
    return { today: t, from: start, days: n, items, late: late.filter(x => x.date < start), waiting: wait };
  }

  /** The row for a change: the person's own, or of a matter they may write in; else 404. */
  async function mine(id, adminId) {
    const none = () => fail(404, 'not_found', 'Topilmadi');
    if (!isUuid(id)) throw none();
    const r = (await db.query(`${SELECT} WHERE d.id = $1`, [id])).rows[0];
    if (!r) throw none();
    if (!r.matter_id) { if (Number(r.owner_id) !== Number(adminId)) throw none(); return r; }
    if (await matterAccess(r.matter_id, adminId) !== 'write') throw none();
    return r;
  }
  async function matterAccess(id, adminId) { return accessOf(db, (await db.query('SELECT * FROM matters WHERE id = $1', [id])).rows[0], adminId); }

  function fields({ title, kind, date, time }) {
    const t = clean(title, 160);
    if (t.length < 2) throw fail(400, 'invalid', "Nomi kamida 2 ta harf bo'lsin");
    if (!isDate(date)) throw fail(400, 'invalid', 'Sanani tanlang');
    if (time && !isTime(time)) throw fail(400, 'invalid', "Vaqt 09:30 ko'rinishida bo'lsin");
    return { title: t, kind: KINDS.includes(kind) ? kind : 'task', date, time: time || null };
  }
  const one = async id => view((await db.query(`${SELECT} WHERE d.id = $1`, [id])).rows[0]);

  async function add(adminId, input = {}) {
    const f = fields(input), matterId = input.matterId || null;
    if (matterId && (!isUuid(matterId) || await matterAccess(matterId, adminId) !== 'write')) throw fail(404, 'not_found', 'Ish topilmadi');
    const n = (await db.query(matterId ? 'SELECT count(*)::int AS n FROM matter_deadlines WHERE matter_id = $1' : 'SELECT count(*)::int AS n FROM matter_deadlines WHERE owner_id = $1 AND matter_id IS NULL', [matterId || adminId])).rows[0].n;
    if (n >= (matterId ? 200 : MAX_OWN)) throw fail(409, 'too_many', "Yozuvlar juda ko'p: eskilarini o'chiring.");
    const r = await db.query('INSERT INTO matter_deadlines (matter_id, owner_id, title, due_on, at_time, kind, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [matterId, matterId ? null : adminId, f.title, f.date, f.time, f.kind, adminId]);
    return one(r.rows[0].id);
  }

  /** title, kind, date, time (null: no time), done - what is given changes; the matter stays. */
  async function change(id, adminId, patch = {}) {
    const was = view(await mine(id, adminId));
    const f = fields({ ...was, ...Object.fromEntries(['title', 'kind', 'date', 'time'].filter(k => patch[k] !== undefined).map(k => [k, patch[k]])) });
    const done = typeof patch.done === 'boolean' ? patch.done : was.done;
    await db.query('UPDATE matter_deadlines SET title = $2, kind = $3, due_on = $4, at_time = $5, done_at = CASE WHEN $6 THEN COALESCE(done_at, now()) ELSE NULL END WHERE id = $1',
      [id, f.title, f.kind, f.date, f.time, done]);
    return { item: await one(id), was };
  }

  async function remove(id, adminId) {
    await mine(id, adminId);
    await db.query('DELETE FROM matter_deadlines WHERE id = $1', [id]);
    return { ok: true };
  }

  return { plan, between, add, change, remove };
}

function mountAgendaRoutes(app, { pool, requireAuth, requireSameOrigin }) {
  const agenda = createAgenda({ db: pool });
  const off = () => String(process.env.AGENDA || '').toLowerCase() === 'off';
  const guard = fn => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (off()) return res.status(503).json({ error: 'unavailable' });
    try { res.json(await fn(req)); } catch (e) {
      if (e instanceof MatterError) return res.status(e.status).json({ error: e.code, message: e.message });
      console.error('[AGENDA]', req.method, e.message);
      res.status(500).json({ error: 'failed', message: "So'rovni bajarib bo'lmadi" });
    }
  };
  const me = req => req.session.adminId, W = [requireSameOrigin, requireAuth];
  app.get('/api/agenda', requireAuth, guard(req => agenda.plan(me(req), { from: req.query.from, days: req.query.days })));
  app.post('/api/agenda', ...W, guard(async req => ({ item: await agenda.add(me(req), req.body || {}) })));
  app.patch('/api/agenda/:id', ...W, guard(req => agenda.change(req.params.id, me(req), req.body || {})));
  app.delete('/api/agenda/:id', ...W, guard(req => agenda.remove(req.params.id, me(req))));
  return agenda;
}

module.exports = { createAgenda, mountAgendaRoutes, KINDS, today, addDays, isDate, isTime };
