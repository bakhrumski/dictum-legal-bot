'use strict';

/**
 * The "Buyruq" button hears the person while they speak (voice agent, live
 * text; 2026-12-25, owner: "Ha, chiqar va boshla"): a WebSocket on our own
 * server, `/api/voice/live`. The page sends the microphone's sound, the
 * server passes it to Gemini Live twice - as Uzbek and as Russian, as
 * command-speech.js does with a recording - and sends the text back as it is
 * heard. The key never leaves the server.
 *
 *   page -> server   binary: PCM, 16 bit, 16 kHz, mono; text: { type: 'end',
 *                    fast } - no more speech; fast: the words on the screen
 *                    are the command, do not wait for the settled text
 *   server -> page   { type: 'text', text, plain }   heard so far; plain: a
 *                      command that carries no name, complete as it stands
 *                    { type: 'result', text, texts, command }  the same as
 *                      /api/voice/dictate answers for the button
 *                    { type: 'off', reason }  no live text: the page goes on
 *                      with its recording (reason: for a master only)
 *
 * Nothing runs here: the page gets the command with its token, exactly as
 * before. Who: a signed-in account that sees the button (VOICE_BUTTON), this
 * site's Origin, one session an account, MAX_SESSIONS in all, 35 seconds.
 * VOICE_LIVE=off leaves the recording alone.
 */

const { URL } = require('url');
const commands = require('./commands');
const { better, plain } = require('./command-speech');

const MAX_MS = 35000;
const MAX_BYTES = 35 * 32000;
const MAX_SESSIONS = 20;
const SETTLE_MS = 1500; // after the last word: how long the settled text is waited for
const MAX_FRAME = 64 * 1024;

const LANGS = [['uz', 'uz-UZ'], ['ru', 'ru-RU']];

const liveOn = () => String(process.env.VOICE_LIVE || 'on').toLowerCase() !== 'off' && require('../ai/gemini-live-transcribe').hasKey();

/**
 * One person's speech. ws: { send, close, on('message'|'close') }.
 * openSession: src/ai/gemini-live-transcribe.js; describe: command-routes.js.
 */
function createConversation(ws, { adminId, master = false, describe, openSession, log = console, settleMs = SETTLE_MS, maxMs = MAX_MS }) {
  let done = false, ended = 0, bytes = 0, shown = '', waiting = null, limit = null;
  const failed = [];
  const say = (obj) => { if (ws.readyState === undefined || ws.readyState === 1) ws.send(JSON.stringify(obj)); };
  const parse = text => (text && text.length <= 300 ? commands.parse(text, { place: 'button', voice: true }) : null);
  const readings = LANGS.map(([lang, code]) => ({ lang, s: openSession({ language: code }), dead: false, settled: false }));
  const heard = () => readings.map(r => ({ lang: r.lang, text: r.s.text() })).map(r => ({ ...r, cmd: parse(r.text) }));

  function close() {
    if (done) return;
    done = true;
    clearTimeout(limit); clearTimeout(waiting);
    for (const r of readings) r.s.close();
    try { ws.close(1000); } catch (_) { /* gone */ }
  }
  function off(error) {
    if (done) return;
    const { classifyError } = require('../ai/provider-health');
    const c = classifyError(error);
    log.warn('[VOICE-LIVE] no live text:', c.code, c.reason);
    say({ type: 'off', reason: master ? `${c.code}${c.reason ? `: ${c.reason}` : ''}`.slice(0, 160) : null });
    close();
  }
  async function answer() {
    if (done) return;
    const got = heard().filter(r => r.text), best = better(got);
    if (!best) { say({ type: 'off', reason: null }); close(); return; } // nothing heard live: the recording decides
    done = true; clearTimeout(limit); clearTimeout(waiting);
    try {
      const command = best.text.length <= 300 ? await describe(best.text, adminId, { place: 'button', voice: true }) : null;
      say({ type: 'result', text: best.text.slice(0, 4000), texts: [best, ...got.filter(r => r !== best)].map(r => r.text.slice(0, 300)), command });
      log.log(`[VOICE-LIVE] ${(bytes / 32000).toFixed(1)}s of speech, answered ${Date.now() - ended} ms after it ended (${best.lang}${command ? '' : ', no command'})`);
    } catch (e) { log.warn('[VOICE-LIVE]', e.message); say({ type: 'off', reason: null }); }
    done = false; close();
  }
  /** After the last word: a plain command at once, else both readings settled. */
  function look() {
    if (!ended || done) return;
    const alive = readings.filter(r => !r.dead);
    const now = heard();
    if (alive.some(r => r.settled && plain(now.find(x => x.lang === r.lang).cmd))) { answer(); return; }
    if (alive.every(r => r.settled)) answer();
  }

  for (const r of readings) {
    r.s.on('text', () => {
      if (done) return;
      r.settled = false;
      const best = better(heard().filter(x => x.text));
      if (!best || best.text === shown) return;
      shown = best.text;
      say({ type: 'text', text: shown.slice(0, 4000), plain: plain(best.cmd) });
    });
    r.s.on('settled', () => { r.settled = true; look(); });
    r.s.on('end', () => { r.dead = true; if (!done && ended) look(); });
    r.s.on('fail', (e) => {
      r.dead = true; failed.push(e);
      // one reading is enough
      if (failed.length === readings.length) off(failed[0]); else look();
    });
  }

  ws.on('message', (data, isBinary) => {
    if (done) return;
    if (isBinary) {
      bytes += data.length;
      if (ended || bytes > MAX_BYTES) return;
      for (const r of readings) r.s.audio(data);
      return;
    }
    let m;
    try { m = JSON.parse(data.toString()); } catch (_) { return; }
    if (!m || m.type !== 'end' || ended) return;
    ended = Date.now();
    if (m.fast) { answer(); return; }
    for (const r of readings) { r.settled = r.settled && !r.s.pending(); r.s.finish(); }
    waiting = setTimeout(answer, settleMs);
    look();
  });
  ws.on('close', close);
  ws.on('error', close);
  limit = setTimeout(close, maxMs);
  return { close };
}

/**
 * Attach to the HTTP server, beside the editor's own socket.
 * mayUse(adminId) -> whether the account sees the button; role is read from the session for the reason line only.
 */
function attachVoiceLive(server, { sessionMiddleware, allowedOrigin, mayUse, describe, openSession = require('../ai/gemini-live-transcribe').openSession, log = console }) {
  const { WebSocketServer } = require('ws');
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: false });
  const open = new Map(); // adminId -> conversation
  const refuse = (socket, code, text) => { try { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch (_) { /* gone */ } socket.destroy(); };
  server.on('upgrade', (req, socket, head) => {
    let url;
    try { url = new URL(req.url, 'http://x'); } catch (_) { return; }
    if (url.pathname !== '/api/voice/live') return; // not ours
    if (allowedOrigin && !allowedOrigin(req)) return refuse(socket, 403, 'Forbidden');
    sessionMiddleware(req, {}, async () => {
      try {
        const adminId = Number(req.session && req.session.adminId);
        if (!adminId) return refuse(socket, 401, 'Unauthorized');
        if (!liveOn() || !await mayUse(adminId)) return refuse(socket, 404, 'Not Found');
        if (!open.has(adminId) && open.size >= MAX_SESSIONS) return refuse(socket, 503, 'Busy');
        wss.handleUpgrade(req, socket, head, (ws) => {
          const old = open.get(adminId);
          if (old) old.close(); // pressed again, or in another tab
          const talk = createConversation(ws, { adminId, master: req.session.role === 'master', describe, openSession, log });
          open.set(adminId, talk);
          ws.on('close', () => { if (open.get(adminId) === talk) open.delete(adminId); });
        });
      } catch (e) { log.warn('[VOICE-LIVE] upgrade:', e.message); refuse(socket, 500, 'Error'); }
    });
  });
  return { shutdown() { for (const t of open.values()) t.close(); }, size: () => open.size };
}

module.exports = { attachVoiceLive, createConversation, liveOn };
