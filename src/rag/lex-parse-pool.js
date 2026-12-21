'use strict';

/**
 * Large lex.uz pages are read in a worker thread (2026-12-19).
 *
 * A code page on lex.uz is 2-4 MB of HTML. Reading it (cheerio, then the
 * walk over every article) is one block of pure CPU: about a second on a
 * laptop and several on the Render instance. Done in the server's own thread,
 * that block stops every other request, and Render's health check (5 s) failed
 * and restarted the site on 2026-12-19 when one question read ~25 acts, among
 * them the Labour, Criminal-procedure and Criminal codes.
 *
 * So a page of LEX_PARSE_WORKER_MIN_KB (200) or more is read in one worker
 * thread, started with the first such page and kept for the next ones. Pages
 * wait their turn on this side, one in the worker at a time, so a long queue
 * never runs into a timer. Smaller pages are read in this thread as before.
 *
 * - A page still being read after LEX_PARSE_TIMEOUT_MS (30 s) ends the worker
 *   (the next page starts a new one) and fails with an error; the caller
 *   treats it as a page that could not be read.
 * - A page whose request was cancelled while it waited is not read.
 * - The worker leaving for any reason (memory limit included) fails the page
 *   it was reading; the next page restarts it.
 * - If worker threads cannot start, or LEX_PARSE_WORKER=off, every page is
 *   read in this thread as before.
 *
 * Memory: the worker's heap is capped at LEX_PARSE_WORKER_MAX_MB (176; a 4.5 MB
 * page fits) with a small young generation, and the worker is ended after
 * LEX_PARSE_WORKER_IDLE_MS (10 s) with nothing to read, so its memory is not
 * held between questions. Before a page is sent, the server's memory is
 * checked against LEX_PARSE_MAX_RSS_MB (280; 'off' turns it off): the instance
 * has 512 MB and Render restarted it three times for memory on 2026-12-19/20.
 * A page past the cap or the limit fails like any page that could not be
 * read; the instance does not.
 *
 * Two kinds of work go here (2026-12-21): 'page' (fetch-lex: the act's text)
 * and 'anchors' (lex-anchor-resolver: the article / part / band ids for links
 * to a cited act, which built two DOMs of every cited code in this thread).
 */

const path = require('path');
let Worker;
try { ({ Worker } = require('worker_threads')); } catch (e) { Worker = null; }

const WORKER_FILE = path.join(__dirname, 'lex-parse-worker.js');
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
const minBytes = () => num(process.env.LEX_PARSE_WORKER_MIN_KB, 200) * 1024;
const timeoutMs = () => num(process.env.LEX_PARSE_TIMEOUT_MS, 30000);
const off = () => String(process.env.LEX_PARSE_WORKER || '').toLowerCase() === 'off';

function createPool({ file = WORKER_FILE, timeout = timeoutMs, maxOldMb = () => num(process.env.LEX_PARSE_WORKER_MAX_MB, 176), idleMs = () => num(process.env.LEX_PARSE_WORKER_IDLE_MS, 10000),
  maxRssMb = () => (String(process.env.LEX_PARSE_MAX_RSS_MB || '').toLowerCase() === 'off' ? 0 : num(process.env.LEX_PARSE_MAX_RSS_MB, 280)),
  rssMb = () => process.memoryUsage().rss / 1048576, log = console } = {}) {
  let worker = null, seq = 0, busy = null, idleTimer = null;
  const queue = [];

  function fail(job, err) { if (job.done) return; job.done = true; clearTimeout(job.timer); job.cleanup(); job.reject(err); }
  function finish(job, value) { if (job.done) return; job.done = true; clearTimeout(job.timer); job.cleanup(); job.resolve(value); }

  function start() {
    const w = new Worker(file, { resourceLimits: { maxOldGenerationSizeMb: maxOldMb(), maxYoungGenerationSizeMb: num(process.env.LEX_PARSE_WORKER_YOUNG_MB, 16) } });
    w.unref(); // an idle worker never keeps the process alive (it is held while it reads: pump)
    w.on('message', (m) => {
      if (!busy || busy.id !== (m && m.id)) return;
      const job = busy; busy = null;
      if (m.ok) finish(job, job.kind === 'anchors' ? Object.assign(Object.create(null), m.index || {}) : { parsed: m.parsed, changes: m.changes || null });
      else fail(job, Object.assign(new Error(m.error || 'lex.uz page could not be read'), { code: 'LEX_PARSE_FAILED' }));
      pump();
    });
    w.on('error', (e) => { log.warn('[FETCH-LEX] parse worker error:', e.message); });
    w.on('exit', () => {
      if (worker === w) worker = null;
      if (busy && busy.worker === w) {
        const job = busy; busy = null;
        fail(job, Object.assign(new Error('lex.uz page worker stopped'), { code: 'LEX_PARSE_FAILED' }));
      }
      pump();
    });
    return w;
  }

  function pump() {
    if (busy) return;
    let job;
    while ((job = queue.shift()) && job.done) { /* cancelled while waiting */ }
    if (!job) {
      // idle: the worker's heap (a code page's DOM is 150-250 MB) is given
      // back by ending it after LEX_PARSE_WORKER_IDLE_MS; the next page starts a new one
      if (worker) {
        const w = worker;
        w.unref();
        clearTimeout(idleTimer);
        idleTimer = setTimeout(() => { if (worker === w && !busy) { worker = null; w.terminate().catch(() => {}); } }, idleMs());
        if (idleTimer.unref) idleTimer.unref();
      }
      return;
    }
    clearTimeout(idleTimer);
    // memory: a code page's DOM needs 150-250 MB more; the instance has 512 MB
    // (2026-12-20: three restarts for memory). Above LEX_PARSE_MAX_RSS_MB the
    // idle worker is ended first (its heap is the likeliest to give back); if
    // that is not enough the page is not read and fails like an unreadable page.
    const limit = maxRssMb();
    if (limit && rssMb() > limit) {
      if (worker && !busy) { const old = worker; worker = null; old.terminate().catch(() => {}); }
      if (!job.memoryRetried) {
        job.memoryRetried = true;
        queue.unshift(job);
        setTimeout(pump, 300);
        return;
      }
      if (rssMb() > limit) {
        fail(job, Object.assign(new Error(`not read: the server uses ${Math.round(rssMb())} MB (limit ${limit})`), { code: 'LEX_PARSE_MEMORY' }));
        log.warn(`[FETCH-LEX] page not read, memory ${Math.round(rssMb())} MB > ${limit} MB: ${job.url}`);
        pump();
        return;
      }
    }
    if (!worker) worker = start();
    const w = worker;
    busy = job; job.worker = w;
    w.ref(); // a script awaiting this page must not exit before the answer comes
    job.timer = setTimeout(() => {
      if (busy !== job) return;
      busy = null;
      fail(job, Object.assign(new Error(`lex.uz page took longer than ${timeout()} ms to read`), { code: 'LEX_PARSE_TIMEOUT' }));
      if (worker === w) worker = null;
      w.terminate().catch(() => {});
      pump();
    }, timeout());
    w.postMessage({ id: job.id, kind: job.kind, html: job.html, url: job.url, changes: job.changes });
    job.html = null; // the worker has its copy
  }

  /** (html, url, { signal, changes }) -> Promise<{ parsed, changes }>, read in the worker. */
  function parse(html, url, opts = {}) { return submit('page', html, url, opts); }
  /** (html, url, { signal }) -> Promise<anchor index> (lex-anchor-resolver), read in the worker. */
  function anchors(html, url, opts = {}) { return submit('anchors', html, url, opts); }

  function submit(kind, html, url, { signal, changes = false } = {}) {
    return new Promise((resolve, reject) => {
      const job = { id: ++seq, kind, html: String(html || ''), url, changes: !!changes, resolve, reject, done: false, timer: null, worker: null, cleanup: () => {} };
      if (signal) {
        if (signal.aborted) { reject(Object.assign(new Error('cancelled before the page was read'), { name: 'AbortError' })); return; }
        const onAbort = () => {
          if (busy === job) return; // already in the worker: its own timer bounds it
          fail(job, Object.assign(new Error('cancelled before the page was read'), { name: 'AbortError' }));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        job.cleanup = () => signal.removeEventListener('abort', onAbort);
      }
      queue.push(job);
      pump();
    });
  }

  async function close() {
    clearTimeout(idleTimer);
    const w = worker; worker = null;
    queue.splice(0).forEach(j => fail(j, new Error('lex.uz page worker closed')));
    if (w) await w.terminate();
  }

  return { parse, anchors, close, get waiting() { return queue.filter(j => !j.done).length + (busy ? 1 : 0); } };
}

let shared = null;
function lexParsePool() { return shared || (shared = createPool()); }

/** Whether a page of this many characters goes to the worker. */
function useWorker(html) {
  return !!Worker && !off() && String(html || '').length >= minBytes();
}

module.exports = { createPool, lexParsePool, useWorker };
