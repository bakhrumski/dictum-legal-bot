'use strict';

/**
 * What kept the server's thread busy during one step of the model comparison
 * (2026-12-19). After PR 645 moved large lex.uz pages to a worker, the run
 * still showed the event loop stuck for 4-17 s in every chat step, and that
 * number alone does not say which code it was.
 *
 * A step is sampled with V8's own CPU profiler (node:inspector, every
 * MODEL_COMPARE_PROFILE_US = 5 ms) and summed up: the longest stretch with no
 * idle sample (that is the stall the health check sees) and, inside it and in
 * the whole step, the functions of this app (src/...) the time went to, each
 * counted once per sample at its nearest own frame. Only the comparison run
 * uses it (master-only); MODEL_COMPARE_PROFILE=off turns it off.
 */

const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const OWN = `${path.sep}src${path.sep}`;

function where(cf) {
  let url = String(cf.url || '').replace(/^file:\/\//u, '');
  if (url.startsWith(ROOT)) url = url.slice(ROOT.length + 1);
  else if (url.includes('node_modules')) url = url.slice(url.lastIndexOf('node_modules'));
  return `${url || '(native)'}:${(cf.lineNumber || 0) + 1}`;
}
const fnName = cf => cf.functionName || '(anonymous)';

/** Profile (Profiler.stop's result) -> a short summary. Pure. */
function summarize(profile, { top = 8 } = {}) {
  if (!profile || !Array.isArray(profile.nodes) || !Array.isArray(profile.samples)) return null;
  const byId = new Map(profile.nodes.map(n => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  // the nearest frame of this app's own code (src/...) above a sample, or the leaf
  const ownOf = new Map();
  const ownFrame = (id) => {
    if (ownOf.has(id)) return ownOf.get(id);
    let cur = id, found = null;
    while (cur != null) {
      const n = byId.get(cur);
      if (!n) break;
      const url = String(n.callFrame.url || '');
      if (url.includes(OWN) && !url.includes('node_modules')) { found = n; break; }
      cur = parent.get(cur);
    }
    const leaf = byId.get(id);
    const out = found ? `${fnName(found.callFrame)} ${where(found.callFrame)}` : (leaf ? `${fnName(leaf.callFrame)} ${where(leaf.callFrame)}` : '?');
    ownOf.set(id, out);
    return out;
  };
  const isIdle = id => { const n = byId.get(id); return !n || n.callFrame.functionName === '(idle)'; };
  const deltas = profile.timeDeltas || [];
  const ms = i => Math.max(0, Number(deltas[i + 1] != null ? deltas[i + 1] : deltas[i]) || 0) / 1000;

  let busyMs = 0, run = 0, runStart = 0, best = { ms: 0, from: 0, to: -1 };
  const all = new Map();
  profile.samples.forEach((id, i) => {
    const d = ms(i);
    if (isIdle(id)) { run = 0; return; }
    busyMs += d;
    if (run === 0) runStart = i;
    run += d;
    if (run > best.ms) best = { ms: run, from: runStart, to: i };
    const k = ownFrame(id);
    all.set(k, (all.get(k) || 0) + d);
  });
  const block = new Map(), leaves = new Map();
  for (let i = best.from; i <= best.to; i++) {
    const id = profile.samples[i];
    const d = ms(i);
    const k = ownFrame(id);
    block.set(k, (block.get(k) || 0) + d);
    const leaf = byId.get(id);
    if (leaf) { const lk = `${fnName(leaf.callFrame)} ${where(leaf.callFrame)}`; leaves.set(lk, (leaves.get(lk) || 0) + d); }
  }
  const list = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, top).map(([at, t]) => ({ at, ms: Math.round(t) }));
  return {
    busyMs: Math.round(busyMs),
    longestBlockMs: Math.round(best.ms),
    // the stall itself: which of this app's functions, and the innermost functions (a library's, often)
    block: list(block),
    blockLeaves: list(leaves).slice(0, 5),
    step: list(all),
  };
}

function createBlockProfiler({ intervalUs = Number(process.env.MODEL_COMPARE_PROFILE_US) || 5000, log = console } = {}) {
  const off = () => String(process.env.MODEL_COMPARE_PROFILE || '').toLowerCase() === 'off';
  let session = null;
  const post = (method, params) => new Promise((resolve, reject) => session.post(method, params || {}, (e, r) => (e ? reject(e) : resolve(r))));
  return {
    async start() {
      if (off() || session) return;
      try {
        const { Session } = require('inspector');
        session = new Session();
        session.connect();
        await post('Profiler.enable');
        await post('Profiler.setSamplingInterval', { interval: intervalUs });
        await post('Profiler.start');
      } catch (e) {
        log.warn('[MODEL-COMPARE] profiler did not start:', e.message);
        try { if (session) session.disconnect(); } catch (_) { /* gone */ }
        session = null;
      }
    },
    async stop() {
      if (!session) return null;
      try {
        const { profile } = await post('Profiler.stop');
        return summarize(profile);
      } catch (e) {
        log.warn('[MODEL-COMPARE] profiler did not stop cleanly:', e.message);
        return null;
      } finally {
        try { session.disconnect(); } catch (_) { /* gone */ }
        session = null;
      }
    },
  };
}

module.exports = { createBlockProfiler, summarize };
