'use strict';

/**
 * The lex.uz page worker thread (see lex-parse-pool.js): reads one page at a
 * time, in the order they arrive, and sends back what the server would have
 * read from it in its own thread:
 *   kind 'page'    (fetch-lex)            the parsed act, and the citator's change notes
 *   kind 'anchors' (lex-anchor-resolver)  article / part / band -> lex.uz element id
 */

const { parentPort } = require('worker_threads');
const { parseLexHtml } = require('./fetch-lex');
const { parseChanges } = require('../citator/changes');

parentPort.on('message', (m) => {
  try {
    if (m.kind === 'anchors') {
      const { buildAnchorIndexFromHtml } = require('./lex-anchor-resolver');
      const index = buildAnchorIndexFromHtml(m.html, m.url);
      parentPort.postMessage({ id: m.id, ok: true, index: { ...index } });
      return;
    }
    const parsed = parseLexHtml(m.html, m.url);
    let changes = null;
    if (m.changes) {
      try { changes = parseChanges(m.html); } catch (_) { changes = null; }
    }
    parentPort.postMessage({ id: m.id, ok: true, parsed, changes });
  } catch (e) {
    parentPort.postMessage({ id: m.id, ok: false, error: String((e && e.message) || e).slice(0, 300) });
  }
});
