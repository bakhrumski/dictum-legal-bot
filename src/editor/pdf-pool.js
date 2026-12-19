'use strict';

/**
 * PDF builds in a worker thread (2026-12-14 audit, item 10).
 *
 * Laying out a long document takes about a second of pure CPU. Done in the
 * server's own thread, that second stops every other request: chats, the live
 * editor, payments. So the build runs in one worker thread that is started on
 * the first PDF and kept for the next ones; builds wait their turn there.
 *
 * - A build that runs longer than TIMEOUT_MS ends the worker (a new one starts
 *   for the next build) and is answered with an error, never with half a file.
 * - The worker leaving for any reason fails its builds; the next one restarts it.
 * - If worker threads cannot start at all, the build runs in this thread as before.
 */

const path = require('path');
let Worker;
try { ({ Worker } = require('worker_threads')); } catch (e) { Worker = null; }

const TIMEOUT_MS = 30 * 1000;
const WORKER_FILE = path.join(__dirname, 'pdf-worker.js');

function createPool({ timeoutMs = TIMEOUT_MS, file = WORKER_FILE, log = console } = {}) {
  let worker = null, seq = 0;
  const waiting = new Map(); // id -> { resolve, reject, timer, worker }

  /** Fails the builds that were sent to this worker (a newer worker's builds go on). */
  function failAll(of, err) {
    for (const [id, job] of waiting) {
      if (job.worker !== of) continue;
      clearTimeout(job.timer); waiting.delete(id); job.reject(err);
    }
  }

  function start() {
    const w = new Worker(file);
    w.unref(); // an idle PDF worker never keeps the process alive
    w.on('message', (m) => {
      const job = waiting.get(m && m.id);
      if (!job) return;
      waiting.delete(m.id); clearTimeout(job.timer);
      if (m.ok) job.resolve(Buffer.from(m.pdf.buffer, m.pdf.byteOffset, m.pdf.byteLength));
      else job.reject(Object.assign(new Error(m.error || 'PDF build failed'), { code: 'PDF_FAILED' }));
    });
    w.on('error', (e) => { log.warn('[EDITOR-PDF] worker error:', e.message); });
    w.on('exit', () => {
      if (worker === w) worker = null;
      failAll(w, Object.assign(new Error('PDF worker stopped'), { code: 'PDF_FAILED' }));
    });
    return w;
  }

  /** The same contract as pdf.js htmlToPdf: (html, opts) -> Promise<Buffer>. */
  function build(html, opts = {}) {
    if (!Worker) return require('./pdf').htmlToPdf(html, opts);
    if (!worker) worker = start();
    const w = worker, id = ++seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!waiting.has(id)) return;
        waiting.delete(id);
        reject(Object.assign(new Error('PDF build took too long'), { code: 'PDF_TIMEOUT' }));
        // the worker is stuck on this build: end it; the builds queued behind it fail and may be retried
        if (worker === w) worker = null;
        w.terminate().catch(() => {});
      }, timeoutMs);
      waiting.set(id, { resolve, reject, timer, worker: w });
      w.postMessage({ id, html: String(html || ''), opts });
    });
  }

  async function close() {
    const w = worker; worker = null;
    if (w) await w.terminate();
  }

  return { build, close, get size() { return waiting.size; } };
}

let shared = null;
function pdfPool() { return shared || (shared = createPool()); }

module.exports = { createPool, pdfPool, TIMEOUT_MS };
