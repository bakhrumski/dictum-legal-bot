'use strict';

/**
 * Speech to text while the person is still speaking: one Gemini Live session.
 *
 *   model     gemini-transcribe-live-1 (stable, 2026-12-10; 88 languages with
 *             uz-UZ; GEMINI_LIVE_STT_MODEL, gemini-3.5-transcribe-live speaks
 *             the same protocol)
 *   endpoint  wss://generativelanguage.googleapis.com/ws/...BidiGenerateContent
 *   audio     raw PCM, 16 bit, 16 kHz, mono, little-endian, ~100 ms a piece
 *   answers   serverContent.interimInputTranscription - a guess that is
 *             replaced by the next one; serverContent.inputTranscription - the
 *             settled text of a finished piece, added to the ones before
 *
 *   price     $2.50 / 1M audio-input tokens, $15.00 / 1M output (~ $0.0064 a minute)
 *
 * Docs: https://aistudio.google.com/docs/live-api/live-transcribe (read 2026-12-25)
 *
 * The key goes in a header, never in the address. The session is one row of
 * the usage ledger, like every other provider call.
 */

const { EventEmitter } = require('events');
const usageLedger = require('./usage-ledger');

const MODEL = () => String(process.env.GEMINI_LIVE_STT_MODEL || 'gemini-transcribe-live-1').trim();
const URL_WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
const BYTES_PER_SEC = 32000;
const EST_AUDIO_TOKENS_PER_SEC = 25; // as gemini-transcribe.js: only when the answer carries no counts
const OPEN_MS = 6000;

function apiKey() { return String(process.env.GEMINI_API_KEY || '').trim(); }
const hasKey = () => apiKey().length > 0;
const clean = t => String(t || '').replace(/\s+/gu, ' ').trim();

/** What both transcription messages carry; older field spelling accepted too. */
const textOf = x => (x && typeof x.text === 'string' ? x.text : '');

/**
 * Open one session. Events: 'ready', 'text' (the whole text so far),
 * 'settled' (nothing is being guessed any more), 'end' (closed), 'fail' (error, once).
 * Methods: audio(buffer), finish() - no more speech, text(), close().
 */
function openSession({ language = null, WebSocketImpl = null, url = process.env.GEMINI_LIVE_URL || URL_WS } = {}) {
  const s = new EventEmitter();
  let ws = null, ready = false, over = false, ending = false, bytes = 0, interim = '', usage = null, settleRow = null, held = [];
  const settled = [];

  s.text = () => clean([...settled, interim].join(' '));
  s.pending = () => interim !== '';
  s.isReady = () => ready;
  const send = obj => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); };
  const audioMsg = buf => send({ realtimeInput: { audio: { data: buf.toString('base64'), mimeType: 'audio/pcm;rate=16000' } } });
  s.audio = (buf) => {
    if (over || ending || !buf || !buf.length) return;
    bytes += buf.length;
    if (ready) audioMsg(buf); else held.push(buf);
  };
  s.finish = () => {
    if (over || ending) return;
    ending = true;
    if (ready) send({ realtimeInput: { audioStreamEnd: true } });
  };
  function stop(error) {
    if (over) return;
    over = true;
    held = [];
    clearTimeout(openTimer);
    try { if (ws) ws.close(); } catch (_) { /* already gone */ }
    if (settleRow) settleRow(error || null);
    if (error) s.emit('fail', error); else s.emit('end');
  }
  s.close = () => stop(null);

  const openTimer = setTimeout(() => { if (!ready) stop(new Error('Gemini live: no answer in time')); }, OPEN_MS);
  if (openTimer.unref) openTimer.unref();

  // the ledger row lives as long as the session
  usageLedger.track({ provider: 'gemini', model: MODEL(), stage: 'stt', bound: { usd: null, reason: 'a live session of at most half a minute' }, retryTransient: 0 }, (call) => new Promise((resolve, reject) => {
    settleRow = (error) => {
      const audioMs = Math.round(bytes / BYTES_PER_SEC * 1000);
      if (usage) call.usage({ inTokens: usage.promptTokenCount || 0, outTokens: usage.responseTokenCount || usage.candidatesTokenCount || 0, audioMs });
      else if (bytes) call.usage({ inTokens: Math.round(audioMs / 1000 * EST_AUDIO_TOKENS_PER_SEC), outTokens: Math.ceil(s.text().length / 4), audioMs, estimated: true });
      if (error) reject(error); else resolve();
    };
    if (over) { resolve(); return; }
    connect();
  })).catch((e) => { stop(e); });

  function connect() {
    const WebSocket = WebSocketImpl || require('ws');
    ws = new WebSocket(url, { headers: { 'x-goog-api-key': apiKey() }, handshakeTimeout: OPEN_MS });
    ws.on('open', () => send({ setup: {
      model: `models/${MODEL()}`,
      generationConfig: { responseModalities: ['TEXT'] },
      inputAudioTranscription: language ? { languageCodes: [language] } : {},
    } }));
    ws.on('message', (data) => {
      let m;
      try { m = JSON.parse(data.toString()); } catch (_) { return; }
      if (m.error) { stop(Object.assign(new Error(`Gemini live ${m.error.code || ''}: ${m.error.message || 'error'}`), { status: Number(m.error.code) || undefined })); return; }
      if (m.usageMetadata) usage = m.usageMetadata;
      if (m.setupComplete && !ready) {
        ready = true;
        clearTimeout(openTimer);
        held.forEach(audioMsg); held = [];
        if (ending) send({ realtimeInput: { audioStreamEnd: true } });
        s.emit('ready');
      }
      const c = m.serverContent;
      if (!c) return;
      if (c.inputTranscription) { const t = textOf(c.inputTranscription); if (t) settled.push(t); interim = ''; }
      if (c.interimInputTranscription) interim = textOf(c.interimInputTranscription);
      if (c.inputTranscription || c.interimInputTranscription) s.emit('text', s.text());
      if ((c.inputTranscription || c.turnComplete || c.generationComplete) && interim === '') s.emit('settled');
    });
    ws.on('unexpected-response', (req, res) => stop(Object.assign(new Error(`Gemini live ${res.statusCode}`), { status: res.statusCode })));
    ws.on('error', e => stop(e));
    ws.on('close', (code, reason) => stop(over || ending ? null : Object.assign(new Error(`Gemini live closed ${code}: ${String(reason || '').slice(0, 200)}`), { code: `WS_${code}` })));
  }
  return s;
}

module.exports = { openSession, hasKey, MODEL, URL_WS };
