/**
 * The document editor's live hub (src/editor/live.js) without a database:
 * the page's first sync message can arrive while the room is still loading
 * the saved state. It must not be lost (the page would open empty).
 *
 *   node tests/editor-live.test.js
 */
const assert = require('assert');
const { EventEmitter } = require('events');
const Y = require('yjs');
const syncProtocol = require('y-protocols/sync');
const encoding = require('lib0/encoding');
const decoding = require('lib0/decoding');
const { createHub } = require('../src/editor/live');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const tick = () => new Promise(r => setImmediate(r));

/** A socket as the hub sees it, with a Y.Doc on the page side. */
function fakeSocket() {
  const ws = new EventEmitter();
  ws.readyState = 1;
  ws.doc = new Y.Doc();
  ws.controls = [];
  ws.send = (data, opts) => {
    if (!opts || !opts.binary) { ws.controls.push(JSON.parse(String(data))); return; }
    const d = decoding.createDecoder(new Uint8Array(data));
    if (decoding.readVarUint(d) !== 0) return;
    const e = encoding.createEncoder(); encoding.writeVarUint(e, 0);
    syncProtocol.readSyncMessage(d, e, ws.doc, 'server');
  };
  ws.close = () => { ws.readyState = 3; ws.emit('close'); };
  ws.step1 = () => { const e = encoding.createEncoder(); encoding.writeVarUint(e, 0); syncProtocol.writeSyncStep1(e, ws.doc); ws.emit('message', Buffer.from(encoding.toUint8Array(e)), true); };
  ws.text = () => ws.doc.getText('t').toString();
  return ws;
}

(async () => {
  console.log('document editor: live hub (no database)');
  const saved = new Y.Doc(); saved.getText('t').insert(0, 'Salom dunyo');
  const state = Buffer.from(Y.encodeStateAsUpdate(saved));

  await test('the page\'s first sync message, sent while the saved state is still loading, is answered with the text', async () => {
    let release;
    const store = { liveState: () => new Promise(r => { release = () => r(state); }), saveLiveState: async () => {} };
    const hub = createHub({ store, log: { warn() {} } });
    const ws = fakeSocket();
    const joining = hub.join(ws, 'd1', 1, 'editor', 'A');
    ws.step1(); // the page speaks as soon as the socket opens
    await tick();
    release();
    await joining;
    await tick();
    assert.strictEqual(ws.text(), 'Salom dunyo');
    assert.strictEqual(hub.people('d1'), 1);
    ws.close(); await tick();
  });

  await test('a socket that closed while the room loaded is not counted as present', async () => {
    let release;
    const store = { liveState: () => new Promise(r => { release = () => r(state); }), saveLiveState: async () => {} };
    const hub = createHub({ store, log: { warn() {} } });
    const ws = fakeSocket();
    const joining = hub.join(ws, 'd2', 1, 'editor', 'A');
    ws.close();
    release();
    await joining;
    assert.strictEqual(hub.people('d2'), 0);
  });

  await test('a room closed (a restore) while it was being opened: the newcomer joins the current room', async () => {
    let calls = 0;
    const store = { liveState: async () => { calls++; return state; }, saveLiveState: async () => {} };
    const hub = createHub({ store, log: { warn() {} } });
    const a = fakeSocket();
    await hub.join(a, 'd3', 1, 'editor', 'A');
    const b = fakeSocket();
    const joining = hub.join(b, 'd3', 2, 'editor', 'B');
    await hub.close('d3', { code: 4000 }); // a restore drops the room while b waits for it
    await joining;
    b.step1(); await tick();
    assert.strictEqual(hub._rooms.get('d3').conns.has(b), true, 'b is in the room the hub now holds');
    assert.ok(calls >= 2, 'the current room loaded the state again');
    b.close(); await tick();
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
