'use strict';

/** The PDF worker thread (see pdf-pool.js): one build at a time, in the order they arrive. */

const { parentPort } = require('worker_threads');
const { htmlToPdf } = require('./pdf');

let chain = Promise.resolve();
parentPort.on('message', (m) => {
  chain = chain.then(async () => {
    try {
      const buf = await htmlToPdf(m.html, m.opts || {});
      const pdf = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      parentPort.postMessage({ id: m.id, ok: true, pdf });
    } catch (e) {
      parentPort.postMessage({ id: m.id, ok: false, error: String((e && e.message) || e).slice(0, 300) });
    }
  });
});
