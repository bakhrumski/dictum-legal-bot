'use strict';
// Gemini 3.5 Transcribe adapter and the STT engine choice (no network: fake fetch).
const assert = require('assert');
const path = require('path');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}
function resp(status, body, headers = {}) {
  return { ok: status < 300, status, headers: { get: k => headers[k.toLowerCase()] || null }, json: async () => body, text: async () => JSON.stringify(body) };
}

(async () => {
  console.log('gemini transcribe');
  process.env.GEMINI_API_KEY = 'test-key';
  const g = require(path.join(__dirname, '..', 'src', 'ai', 'gemini-transcribe'));
  const calls = [];
  const fake = async (url, opt) => {
    calls.push({ method: opt.method || 'GET', url, body: typeof opt.body === 'string' ? JSON.parse(opt.body) : null, headers: opt.headers || {} });
    if (url.includes('/upload/v1beta/files')) return resp(200, {}, { 'x-goog-upload-url': 'https://upload.example/s1' });
    if (url === 'https://upload.example/s1') return resp(200, { file: { name: 'files/abc', uri: 'https://files.example/abc', state: 'ACTIVE' } });
    if (url.endsWith('/v1beta/interactions')) return resp(200, { steps: [{ content: [{ type: 'text', text: 'Salom dunyo. Yaxshimisiz?', annotations: [
      { type: 'word_info', text: 'Salom', speaker: 'spk_1', start_offset: '0.1s', end_offset: '0.5s' },
      { type: 'word_info', text: 'dunyo.', speaker: 'spk_1', start_offset: '0.5s', end_offset: '0.9s' },
      { type: 'word_info', text: 'Yaxshimisiz?', speaker: 'spk_2', start_offset: '1.2s', end_offset: '2.0s' }] }] }],
      usage: { total_input_tokens: 1500, total_output_tokens: 12 } });
    return resp(200, {});
  };

  await test('uploads through the Files API, transcribes through /v1beta/interactions, deletes the file', async () => {
    const r = await g.transcribeDetailed(Buffer.from('audio'), { contentType: 'audio/ogg', language: 'uz', diarize: true, fetchImpl: fake });
    assert.strictEqual(r.text, 'Salom dunyo. Yaxshimisiz?');
    assert.deepStrictEqual(calls.map(c => c.method + ' ' + c.url.replace(/\?.*/, '')), [
      'POST https://generativelanguage.googleapis.com/upload/v1beta/files', 'POST https://upload.example/s1',
      'POST https://generativelanguage.googleapis.com/v1beta/interactions', 'DELETE https://generativelanguage.googleapis.com/v1beta/files/abc']);
    assert.strictEqual(calls[0].headers['x-goog-api-key'], 'test-key', 'key in a header, never in the url');
    assert.ok(!calls.some(c => /key=/.test(c.url)));
  });
  await test('request: model, audio by uri, uz-UZ, verbatim with speaker diarization', () => {
    const body = calls.find(c => c.url.endsWith('/interactions')).body;
    assert.strictEqual(body.model, 'gemini-3.5-transcribe');
    assert.deepStrictEqual(body.input, [{ type: 'audio', uri: 'https://files.example/abc', mime_type: 'audio/ogg' }]);
    assert.deepStrictEqual(body.generation_config.transcription_config, { language_codes: ['uz-UZ'], mode: { type: 'verbatim', diarization_mode: 'speaker' } });
  });
  await test('word_info annotations become speaker turns', async () => {
    const r = await g.transcribeDetailed(Buffer.from('a'), { diarize: true, fetchImpl: fake });
    assert.deepStrictEqual(r.segments, [{ speaker: 'spk_1', start: 0.1, end: 0.9, text: 'Salom dunyo.' }, { speaker: 'spk_2', start: 1.2, end: 2, text: 'Yaxshimisiz?' }]);
  });
  // 2026-12-25: an iPhone's browser records audio/mp4, which the docs do not list; it was sent as it came
  const vl = require(path.join(__dirname, '..', 'src', 'ai', 'voicelab-speech'));
  const { execFileSync } = require('child_process');
  let ffmpeg = null; try { ffmpeg = require('ffmpeg-static'); } catch (_) { ffmpeg = null; }
  const iphone = ffmpeg ? execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=f=220:d=2', '-ac', '1', '-c:a', 'aac',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1']) : null;
  const sent = () => calls.filter(c => c.url.endsWith('/interactions')).map(c => c.body.input[0].mime_type);
  await test('an iPhone recording (audio/mp4) is decoded to WAV; a type on the list goes as it is', async () => {
    assert.ok(iphone, 'ffmpeg-static is needed');
    assert.ok(!g.ACCEPTED.has('audio/mp4') && g.ACCEPTED.has('audio/webm') && g.ACCEPTED.size === 13);
    calls.length = 0;
    await g.transcribeDetailed(iphone, { contentType: 'audio/mp4;codecs=mp4a.40.2', durationSec: 2, fetchImpl: fake });
    await g.transcribeDetailed(Buffer.from('x'), { contentType: 'audio/webm;codecs=opus', fetchImpl: fake });
    assert.deepStrictEqual(sent(), ['audio/wav', 'audio/webm']);
    assert.strictEqual(calls[0].headers['X-Goog-Upload-Header-Content-Type'], 'audio/wav');
    const wav = (await g.toAccepted(iphone, 'audio/mp4', { durationSec: 2 })).data;
    assert.strictEqual(wav.toString('ascii', 0, 4), 'RIFF');
    assert.ok(Math.abs((wav.length - 44) / 32000 - 2) < 0.2, 'two seconds of 16 kHz mono');
    assert.strictEqual((await g.toAccepted(iphone, 'audio/x-m4a', { durationSec: 600 })).mime, 'audio/ogg', 'a long one is packed smaller');
  });
  await test('a recording the API refuses is decoded and sent once more; a second refusal does not pause the engine', async () => {
    calls.length = 0; let n = 0;
    const once400 = async (url, opt) => { if (url.endsWith('/interactions') && n++ === 0) { await fake(url, opt); return resp(400, { error: { message: 'Unsupported audio' } }); } return fake(url, opt); };
    const r = await g.transcribeDetailed(iphone, { contentType: 'audio/webm', durationSec: 2, fetchImpl: once400 });
    assert.ok(r.text); assert.deepStrictEqual(sent(), ['audio/webm', 'audio/wav']);
    calls.length = 0;
    const always = async (url, opt) => { if (url.endsWith('/interactions')) { await fake(url, opt); return resp(400, { error: { message: 'Unsupported audio' } }); } return fake(url, opt); };
    await assert.rejects(g.transcribeDetailed(iphone, { contentType: 'audio/mp4', durationSec: 2, fetchImpl: always }), /400/);
    assert.deepStrictEqual(sent(), ['audio/wav'], 'already decoded: not sent twice');
    assert.ok((await g.transcribeDetailed(iphone, { contentType: 'audio/mp4', durationSec: 2, fetchImpl: fake })).text, 'the next recording is still read');
    // a wrong key is not the recording's fault: one call, and the engine does pause
    calls.length = 0;
    const key = async (url, opt) => url.endsWith('/interactions') ? (await fake(url, opt), resp(400, { error: { message: 'API key not valid' } })) : fake(url, opt);
    await assert.rejects(g.transcribeDetailed(iphone, { contentType: 'audio/webm', durationSec: 2, fetchImpl: key }), /API key/);
    assert.strictEqual(sent().length, 1);
    require(path.join(__dirname, '..', 'src', 'ai', 'provider-health')).recordSuccess('gemini', 'gemini-3.5-transcribe');
  });
  // the site's failure of 2026-12-25: cheerio 1.2 loads undici 7.30, every fetch of the process goes through it,
  // and it refuses the doubled Content-Length ("fetch failed", no answer from Google at all)
  await test('the upload really leaves the process, with cheerio loaded as on the server', async () => {
    require('cheerio');
    const got = [];
    const srv = require('http').createServer((q, s) => { const b = []; q.on('data', d => b.push(d)); q.on('end', () => {
      got.push({ url: q.url, size: Buffer.concat(b).length, length: q.headers['content-length'] });
      if (q.url.startsWith('/upload/')) s.setHeader('x-goog-upload-url', 'http://up.local/s1');
      s.setHeader('content-type', 'application/json');
      s.end(JSON.stringify(q.url === '/s1' ? { file: { name: 'files/a', uri: 'https://f/a', state: 'ACTIVE' } } : { steps: [{ content: [{ text: 'salom' }] }] }));
    }); });
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    const real = (url, opt) => fetch(url.replace(/^https?:\/\/[^/]+/u, `http://127.0.0.1:${srv.address().port}`), opt);
    try {
      const audio = Buffer.alloc(70000, 1);
      const old = await real('http://x/s1', { method: 'POST', headers: { 'Content-Length': '70000' }, body: audio }).then(r => `HTTP ${r.status}`, e => `${e.message}: ${e.cause && e.cause.message}`);
      console.log(`    (Node ${process.version}, the old header: ${old})`);
      got.length = 0;
      const r = await g.transcribeDetailed(audio, { contentType: 'audio/webm', fetchImpl: real });
      assert.strictEqual(r.text, 'salom');
      const up = got.find(x => x.url === '/s1');
      assert.deepStrictEqual([up.size, up.length], [70000, '70000']);
    } finally { srv.close(); if (srv.closeAllConnections) srv.closeAllConnections(); }
  });
  await test('a network failure names the step and its cause', async () => {
    const down = async (url, opt) => { if (url === 'https://upload.example/s1') throw Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('invalid content-length header'), { code: 'UND_ERR_INVALID_ARG' }) }); return fake(url, opt); };
    await assert.rejects(g.transcribeDetailed(Buffer.from('a'), { contentType: 'audio/ogg', fetchImpl: down }), /Gemini upload: fetch failed \(UND_ERR_INVALID_ARG invalid content-length header\)/);
    require(path.join(__dirname, '..', 'src', 'ai', 'provider-health')).recordSuccess('gemini', 'gemini-3.5-transcribe');
  });
  await test('mixed: no language is assumed, the engine hears it', async () => {
    calls.length = 0;
    await g.transcribeDetailed(Buffer.from('a'), { contentType: 'audio/ogg', language: 'ru', mixed: true, fetchImpl: fake });
    assert.strictEqual(calls.find(c => c.url.endsWith('/interactions')).body.generation_config, undefined);
  });
  await test('text and usage are read from any documented shape', () => {
    assert.strictEqual(g.textOf({ output_text: 'a' }), 'a');
    assert.strictEqual(g.textOf({ outputs: [{ type: 'text', text: 'b' }] }), 'b');
    assert.deepStrictEqual(g.usageOf({ usage: { input_tokens: 5, output_tokens: 2 } }), { inTokens: 5, outTokens: 2 });
    assert.strictEqual(g.langCode('auto'), null);
    assert.strictEqual(g.langCode('ru'), 'ru-RU');
  });
  await test('priced at $2 / $12 per 1M tokens with its source', () => {
    const c = require(path.join(__dirname, '..', 'src', 'ai', 'model-pricing')).costForUsage('gemini-3.5-transcribe', { inTokens: 1500, outTokens: 170 });
    assert.ok(Math.abs(c.costUsd - 0.00504) < 1e-9);
    assert.strictEqual(c.snapshot.checkedAt, '2026-10-14');
  });

  console.log('stt engine choice');
  const stt = require(path.join(__dirname, '..', 'src', 'ai', 'stt'));
  await test('STT_PROVIDER unset: Gemini first when its key is set (owner, 2026-11-11), VoiceLab behind it; no Gemini key: VoiceLab alone', () => {
    delete process.env.STT_PROVIDER; delete process.env.STT_FALLBACK;
    process.env.VOICELAB_API_KEY = 'vl'; process.env.GEMINI_API_KEY = 'g';
    assert.deepStrictEqual(stt.chain(), ['gemini', 'voicelab']);
    assert.strictEqual(stt.primary(), 'gemini');
    delete process.env.VOICELAB_API_KEY;
    assert.deepStrictEqual(stt.chain(), ['gemini'], 'Gemini alone is enough');
    delete process.env.GEMINI_API_KEY; process.env.VOICELAB_API_KEY = 'vl';
    assert.deepStrictEqual(stt.chain(), ['voicelab'], 'no Gemini key: as before');
    process.env.GEMINI_API_KEY = 'g'; process.env.STT_PROVIDER = 'voicelab';
    assert.deepStrictEqual(stt.chain(), ['voicelab', 'gemini'], 'STT_PROVIDER=voicelab puts it back first');
    delete process.env.STT_PROVIDER; delete process.env.VOICELAB_API_KEY;
  });

  await test('STT_PROVIDER=gemini: Gemini first, VoiceLab as fallback unless STT_FALLBACK=off', () => {
    process.env.STT_PROVIDER = 'gemini'; process.env.VOICELAB_API_KEY = 'vl';
    assert.deepStrictEqual(stt.chain(), ['gemini', 'voicelab']);
    process.env.STT_FALLBACK = 'off';
    assert.deepStrictEqual(stt.chain(), ['gemini']);
    delete process.env.STT_FALLBACK; delete process.env.STT_PROVIDER; delete process.env.VOICELAB_API_KEY;
  });

  await test('every engine failed: each one is named with its reason, a key is never in it; only a master sees that', async () => {
    const health = require(path.join(__dirname, '..', 'src', 'ai', 'provider-health'));
    process.env.VOICELAB_API_KEY = 'vl'; process.env.GEMINI_API_KEY = 'g';
    const ot = g.transcribeDetailed, ov = vl.transcribe;
    g.transcribeDetailed = async () => { throw Object.assign(new Error('Gemini transcribe 400: Unsupported audio key=AIzaSyA1234567890abc'), { status: 400 }); };
    vl.transcribe = async () => { throw Object.assign(new Error('out of credits'), { status: 402 }); };
    let err = null; try { await stt.transcribeDetailed(Buffer.from('a'), {}); } catch (e) { err = e; }
    g.transcribeDetailed = ot; vl.transcribe = ov; health.recordSuccess('voicelab', 'voicelab/stt');
    assert.deepStrictEqual(err.engines.map(x => [x.engine, x.code]), [['gemini', 'HTTP_400_REQUEST'], ['voicelab', 'HTTP_402_PAYMENT']]);
    assert.ok(!/AIza/.test(JSON.stringify(err.engines)));
    const say = require(path.join(__dirname, '..', 'src', 'voice', 'dictate-messages'));
    assert.deepStrictEqual(say.failure('ru', err.engines, false), { error: 'stt_failed', message: 'Не удалось превратить голос в текст.' });
    assert.match(say.failure('uz', err.engines, true).message, /^Ovozni matnga aylantirib bo'lmadi\. Gemini: HTTP 400, Unsupported audio .* · VoiceLab: HTTP 402, out of credits$/);
    for (const k of ['off', 'empty', 'too_long', 'unreadable', 'no_speech', 'failed']) { assert.ok(/[а-я]/iu.test(say.say(k, 'ru'))); assert.ok(!/[а-я]/iu.test(say.say(k, 'uz'))); }
    delete process.env.VOICELAB_API_KEY;
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
