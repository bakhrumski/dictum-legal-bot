'use strict';

/**
 * Live text of the "Buyruq" button (2026-12-25): one Gemini Live session
 * against a local server that speaks its protocol; the choice between the two
 * readings while the person speaks; the socket of our own server - who may
 * open it, and the whole way from the sound to the command. No network.
 */

const assert = require('assert');
const http = require('http');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('waited too long: ' + fn); await wait(5); } };
const quiet = { log() {}, warn() {} };

process.env.GEMINI_API_KEY = 'test-key';
const live = require('../src/ai/gemini-live-transcribe');
const { createConversation, attachVoiceLive } = require('../src/voice/live-speech');

/** A stand-in for Gemini Live. script(send, message) sees every message of the client. */
async function fakeGemini(script) {
  const seen = [];
  const wss = new WebSocket.WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise(r => wss.on('listening', r));
  wss.on('connection', (ws, req) => {
    const me = { url: req.url, key: req.headers['x-goog-api-key'], messages: [], lang: null };
    seen.push(me);
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()); me.messages.push(m);
      if (m.setup) me.lang = ((m.setup.inputAudioTranscription || {}).languageCodes || [])[0] || null;
      script(o => ws.send(JSON.stringify(o)), m, me, ws);
    });
  });
  return { url: `ws://127.0.0.1:${wss.address().port}/ws`, seen, close: () => new Promise(r => { for (const c of wss.clients || []) c.terminate(); wss.close(() => r()); setTimeout(r, 200).unref(); }) };
}
const interim = text => ({ serverContent: { interimInputTranscription: { text } } });
const final = text => ({ serverContent: { inputTranscription: { text } } });

(async () => {
  console.log('voice agent: live text');

  await test('a session: setup first, the sound waits for it, a guess is replaced and a settled piece stays; the key is in a header', async () => {
    const g = await fakeGemini((send, m, me) => {
      if (m.setup) setTimeout(() => send({ setupComplete: {} }), 30);
      const n = me.messages.filter(x => x.realtimeInput && x.realtimeInput.audio).length;
      if (m.realtimeInput && m.realtimeInput.audio && n === 2) { send(interim('karimov')); send(interim('Karimov ishiga')); send(final('Karimov ishiga')); send(interim("yozuv qo'sh")); }
      if (m.realtimeInput && m.realtimeInput.audioStreamEnd) send(final("yozuv qo'sh: avans keldi"));
    });
    const s = live.openSession({ language: 'uz-UZ', url: g.url });
    const texts = []; let settled = 0;
    s.on('text', t => texts.push(t)); s.on('settled', () => { settled++; });
    s.audio(Buffer.from([1, 2])); s.audio(Buffer.from([3, 4]));
    await until(() => texts.length >= 4);
    assert.deepStrictEqual(texts, ['karimov', 'Karimov ishiga', 'Karimov ishiga', "Karimov ishiga yozuv qo'sh"]);
    assert.ok(s.pending());
    s.finish();
    await until(() => settled === 2);
    assert.strictEqual(s.text(), "Karimov ishiga yozuv qo'sh: avans keldi");
    s.close();
    const c = g.seen[0];
    assert.deepStrictEqual([c.key, /key=/u.test(c.url)], ['test-key', false]);
    assert.deepStrictEqual(c.messages[0], { setup: { model: 'models/gemini-transcribe-live-1', generationConfig: { responseModalities: ['TEXT'] }, inputAudioTranscription: { languageCodes: ['uz-UZ'] } } });
    assert.deepStrictEqual(c.messages.slice(1), [
      { realtimeInput: { audio: { data: 'AQI=', mimeType: 'audio/pcm;rate=16000' } } }, { realtimeInput: { audio: { data: 'AwQ=', mimeType: 'audio/pcm;rate=16000' } } }, { realtimeInput: { audioStreamEnd: true } }]);
    await g.close();
  });

  await test('a session that is refused or cut says so once, and never as a success', async () => {
    const g = await fakeGemini((send, m, me, ws) => { if (m.setup) ws.close(1008, 'model not found'); });
    const s = live.openSession({ url: g.url }); const errors = []; let ends = 0;
    s.on('fail', e => errors.push(e)); s.on('end', () => { ends++; });
    await until(() => errors.length);
    await wait(30);
    assert.deepStrictEqual([errors.length, ends, /1008.*model not found/u.test(errors[0].message)], [1, 0, true]);
    await g.close();
  });

  /** A conversation with two sessions driven by hand. */
  function talk(o = {}) {
    const sessions = {}; const out = []; const ws = new EventEmitter();
    ws.readyState = 1; ws.send = t => out.push(JSON.parse(t)); ws.close = () => { if (ws.readyState === 1) { ws.readyState = 3; ws.emit('close'); } };
    createConversation(ws, { adminId: 7, master: o.master, log: quiet, settleMs: o.settleMs || 200, describe: async text => { const c = require('../src/voice/commands').parse(text, { place: 'button', voice: true }); return c && { action: c.action }; },
      openSession: ({ language }) => { const s = new EventEmitter(); let t = '', p = false; Object.assign(s, { bytes: 0, finished: false, closed: false, text: () => t, pending: () => p, audio(b) { s.bytes += b.length; }, finish() { s.finished = true; }, close() { s.closed = true; }, guess(x) { t = x; p = true; s.emit('text', t); }, settle(x) { t = x; p = false; s.emit('text', t); s.emit('settled'); } }); sessions[language.slice(0, 2)] = s; return s; } });
    return { ws, out, uz: sessions.uz, ru: sessions.ru, say: b => ws.emit('message', b, true), tell: m => ws.emit('message', Buffer.from(JSON.stringify(m)), false), last: () => out[out.length - 1] };
  }

  await test('the words are shown as they are heard; the Uzbek reading, unless only the Russian one is a command or the speech is Russian', async () => {
    const a = talk();
    a.say(Buffer.alloc(3200));
    assert.deepStrictEqual([a.uz.bytes, a.ru.bytes], [3200, 3200]);
    a.ru.guess('Худжат'); a.uz.guess('hujjat'); a.uz.guess('hujjatlarimni och'); a.ru.guess('Худжатларымны');
    assert.deepStrictEqual(a.out, [{ type: 'text', text: 'Худжат', plain: false }, { type: 'text', text: 'hujjat', plain: false }, { type: 'text', text: 'hujjatlarimni och', plain: true }]);
    const b = talk();
    b.uz.guess('atkroy moi dokumenti'); b.ru.guess('открой мои документы');
    assert.deepStrictEqual(b.last(), { type: 'text', text: 'открой мои документы', plain: true });
    const c = talk();
    c.uz.guess('yangi ish och Karimov');
    assert.strictEqual(c.last().plain, false, 'a command with a name is not cut short');
  });

  await test('the end: "fast" answers with the words on the screen; else the settled text is waited for, a plain command from the first reading', async () => {
    const a = talk();
    a.uz.guess('hujjatlarimni och'); a.tell({ type: 'end', fast: true }); await wait(5);
    assert.deepStrictEqual(a.last(), { type: 'result', text: 'hujjatlarimni och', texts: ['hujjatlarimni och'], command: { action: 'documents' }, voice: null });
    assert.ok(a.uz.closed && a.ru.closed && a.ws.readyState === 3);
    const b = talk();
    b.uz.guess('orqaga qay'); b.tell({ type: 'end' }); await wait(20);
    assert.ok(b.uz.finished && b.ru.finished && b.last().type === 'text');
    b.uz.settle('Orqaga qayt.'); await wait(5);
    assert.deepStrictEqual([b.last().type, b.last().command.action], ['result', 'back'], 'the other reading is not waited for');
    const c = talk();
    c.uz.guess("yangi ish och Karimov"); c.tell({ type: 'end' }); c.uz.settle('Yangi ish och Karimov ijarasi'); await wait(10);
    assert.strictEqual(c.last().type, 'text', 'a name waits for both');
    c.ru.settle('Янги иш оч Каримов'); await wait(5);
    assert.deepStrictEqual([c.last().text, c.last().texts.length], ['Yangi ish och Karimov ijarasi', 2]);
    const d = talk({ settleMs: 60 });
    d.uz.guess('penya qancha'); d.tell({ type: 'end' }); await wait(120);
    assert.deepStrictEqual([d.last().type, d.last().text, d.last().command], ['result', 'penya qancha', null], 'nothing settles: what was heard is the answer');
  });

  await test('nothing heard, or no session: the page goes on with its recording; one reading is enough; the reason is for a master', async () => {
    const a = talk({ settleMs: 30 }); a.tell({ type: 'end' }); await wait(60);
    assert.deepStrictEqual(a.last(), { type: 'off', reason: null });
    const b = talk({ master: true }); b.uz.emit('fail', new Error('Gemini live 404')); b.ru.guess('назад');
    assert.strictEqual(b.last().text, 'назад');
    b.ru.emit('fail', Object.assign(new Error('x'), { status: 404 }));
    assert.strictEqual(b.last().type, 'off'); assert.ok(b.last().reason);
    const c = talk(); c.uz.emit('fail', new Error('x')); c.ru.emit('fail', new Error('x'));
    assert.deepStrictEqual(c.last(), { type: 'off', reason: null });
    const d = talk(); d.say(Buffer.alloc(36 * 32000)); assert.strictEqual(d.uz.bytes, 0, 'not more than 35 seconds of sound');
  });

  await test('our own socket: another site, a stranger and an account without the button are refused; the sound becomes the command', async () => {
    const g = await fakeGemini((send, m, me) => {
      if (m.setup) send({ setupComplete: {} });
      if (m.realtimeInput && m.realtimeInput.audio) send(interim(me.lang === 'uz-UZ' ? 'hujjatlarimni och' : 'худжатларымны ач'));
    });
    process.env.GEMINI_LIVE_URL = g.url;
    const server = http.createServer((q, s) => s.end('x'));
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const asked = [];
    const hub = attachVoiceLive(server, { log: quiet, mayUse: async id => id === 7, allowedOrigin: req => req.headers.origin === 'https://juristai.uz',
      sessionMiddleware: (req, res, next) => { req.session = { adminId: Number(req.headers['x-id']) || null, role: 'master' }; next(); },
      describe: async (text, id, o) => { asked.push([text, id, o]); return { action: 'documents' }; } });
    const base = `ws://127.0.0.1:${server.address().port}`;
    const connect = (p, headers) => new Promise((r) => { const w = new WebSocket(base + p, { headers }); const got = []; w.on('message', d => got.push(JSON.parse(d.toString()))); w.on('open', () => r({ w, got })); w.on('error', () => r(null)); });
    assert.strictEqual(await connect('/api/voice/live', { origin: 'https://evil.example', 'x-id': '7' }), null);
    assert.strictEqual(await connect('/api/voice/live', { origin: 'https://juristai.uz' }), null);
    assert.strictEqual(await connect('/api/voice/live', { origin: 'https://juristai.uz', 'x-id': '8' }), null);
    process.env.VOICE_LIVE = 'off';
    assert.strictEqual(await connect('/api/voice/live', { origin: 'https://juristai.uz', 'x-id': '7' }), null);
    delete process.env.VOICE_LIVE;
    const c = await connect('/api/voice/live', { origin: 'https://juristai.uz', 'x-id': '7' });
    assert.ok(c); assert.strictEqual(hub.size(), 1);
    c.w.send(Buffer.alloc(3200));
    await until(() => c.got.some(m => m.type === 'text' && m.plain));
    c.w.send(JSON.stringify({ type: 'end', fast: true }));
    await until(() => c.got.some(m => m.type === 'result'));
    const r = c.got.find(m => m.type === 'result');
    assert.deepStrictEqual([r.text, r.command], ['hujjatlarimni och', { action: 'documents' }]);
    assert.deepStrictEqual(asked, [['hujjatlarimni och', 7, { place: 'button', voice: true }]]);
    assert.deepStrictEqual(g.seen.map(x => x.lang).sort(), ['ru-RU', 'uz-UZ']);
    await until(() => hub.size() === 0);
    delete process.env.GEMINI_LIVE_URL;
    server.close(); if (server.closeAllConnections) server.closeAllConnections();
    await g.close();
  });

  await test('the page: the sound is brought to 16 kHz pieces of 100 ms; the recording stays as the way back', () => {
    const sent = []; let Klass = null;
    require('vm').runInNewContext(read('public', 'app', 'pcm-worklet.js'), { sampleRate: 48000, Int16Array, Math, AudioWorkletProcessor: class { constructor() { this.port = { postMessage: b => sent.push(new Int16Array(b.slice(0))) }; } }, registerProcessor: (n, k) => { Klass = k; } });
    const p = new Klass();
    for (let i = 0; i < 375; i++) p.process([[new Float32Array(128).fill(0.5)]]); // one second
    assert.deepStrictEqual([sent.length, sent[0].length, sent[0][10]], [10, 1600, 16383]);
    const page = read('public', 'app', 'command.js');
    assert.ok(page.includes("'/api/voice/live'") && page.includes('if (!spoken || spoken.off) { send(blob, why); return; }'));
    assert.ok(read('src', 'api', 'server.js').includes("require('../voice/live-speech').attachVoiceLive(server, {"));
    const price = require('../src/ai/model-pricing');
    assert.ok(price, 'the live model has a price');
    assert.ok(read('src', 'ai', 'model-pricing.js').includes("'gemini-transcribe-live-1': Object.freeze({ in: 2.50, out: 15.00"));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
