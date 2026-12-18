'use strict';

/**
 * src/bot/telegram-client.js: the 0.x calls the bots make, sent through
 * node-telegram-bot-api 2.x (audit: package majors). A fake fetch stands in
 * for Telegram, so each test sees exactly what would go on the wire. No network.
 *
 *   node tests/telegram-client.test.js
 */

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const TelegramClient = require('../src/bot/telegram-client');

let passed = 0, failed = 0;
async function test(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n    ${e.stack}`); failed++; }
}

// a fake Telegram: records each call (method + params, files as { name, type, bytes }) and answers
function fakeTelegram(answer = () => ({ ok: true, result: true })) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const method = String(url).split('/').pop();
    let params = {};
    const body = init.body;
    if (body && typeof body.entries === 'function') {          // multipart (FormData)
      for (const [k, v] of body.entries()) {
        if (typeof v === 'string') params[k] = v;
        else params[k] = { name: v.name, type: v.type, bytes: Buffer.from(await v.arrayBuffer()).toString() };
      }
    } else if (body != null) {
      const text = typeof body === 'string' ? body : await new Response(body).text();
      const type = String((init.headers && (init.headers['content-type'] || init.headers['Content-Type'])) || (init.headers && init.headers.get && init.headers.get('content-type')) || '');
      if (/multipart/u.test(type)) {
        // a streamed multipart body: read the parts back
        const fd = await new Response(text, { headers: { 'content-type': type } }).formData();
        for (const [k, v] of fd.entries()) params[k] = typeof v === 'string' ? v : { name: v.name, type: v.type, bytes: Buffer.from(await v.arrayBuffer()).toString() };
      } else if (text) params = JSON.parse(text);
    }
    calls.push({ method, params });
    if (method === 'getUpdates') await new Promise(r => setTimeout(r, 10)); // a real poll waits; an instant one would starve the timers
    const out = answer(method, params);
    return new Response(JSON.stringify(out), { status: out.ok ? 200 : (out.error_code || 400), headers: { 'content-type': 'application/json' } });
  };
  return { calls, fetch };
}
// the wire is form-encoded: scalars arrive as strings, structures as JSON
const val = v => (typeof v === 'string' && /^[[{]/u.test(v) ? JSON.parse(v) : (v && typeof v === 'object' ? v : String(v)));
const norm = p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, val(v)]));

(async () => {
  await test('sendMessage: chat, text and options; reply_markup as an object; disable_web_page_preview becomes link_preview_options', async () => {
    const t = fakeTelegram(() => ({ ok: true, result: { message_id: 7 } }));
    const bot = new TelegramClient('123:abc', { fetch: t.fetch });
    const sent = await bot.sendMessage(42, 'Salom', { parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: 'A', callback_data: 'a' }]] } });
    assert.deepStrictEqual(sent, { message_id: 7 });
    const c = t.calls[0];
    assert.strictEqual(c.method, 'sendMessage');
    assert.deepStrictEqual(norm(c.params), norm({ chat_id: 42, text: 'Salom', parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: [[{ text: 'A', callback_data: 'a' }]] } }));
  });

  await test('the other calls keep 0.x argument order', async () => {
    const t = fakeTelegram((m) => ({ ok: true, result: m === 'getFile' ? { file_path: 'voice/f.ogg' } : true }));
    const bot = new TelegramClient('123:abc', { fetch: t.fetch });
    await bot.answerCallbackQuery('cq1', { text: 'ok', show_alert: true });
    await bot.editMessageText('yangi', { chat_id: 1, message_id: 2 });
    await bot.editMessageReplyMarkup({ inline_keyboard: [] }, { chat_id: 1, message_id: 2 });
    await bot.sendChatAction(1, 'typing');
    await bot.getChatMember('@kanal', 99);
    await bot.getChatMemberCount('@kanal');
    await bot.getChat('@kanal');
    await bot.setMyCommands([{ command: 'start', description: 'Bosh menyu' }]);
    await bot.sendInvoice(1, 'Xizmat', 'Tavsif', 'pl', '', 'XTR', [{ label: 'Xizmat', amount: 50 }]);
    await bot.answerPreCheckoutQuery('pq1', false, { error_message: 'eskirgan' });
    await bot.setWebHook('https://x.example/hook', { secret_token: 's' });
    await bot.deleteWebHook();
    await bot._request('refundStarPayment', { form: { user_id: 5, telegram_payment_charge_id: 'ch' } });
    const link = await bot.getFileLink('F1');
    const got = t.calls.map(c => [c.method, norm(c.params)]);
    assert.deepStrictEqual(got.slice(0, 13), [

      ['answerCallbackQuery', { callback_query_id: 'cq1', text: 'ok', show_alert: true }],
      ['editMessageText', { chat_id: 1, message_id: 2, text: 'yangi' }],
      ['editMessageReplyMarkup', { chat_id: 1, message_id: 2, reply_markup: { inline_keyboard: [] } }],
      ['sendChatAction', { chat_id: 1, action: 'typing' }],
      ['getChatMember', { chat_id: '@kanal', user_id: 99 }],
      ['getChatMemberCount', { chat_id: '@kanal' }],
      ['getChat', { chat_id: '@kanal' }],
      ['setMyCommands', { commands: [{ command: 'start', description: 'Bosh menyu' }] }],
      ['sendInvoice', { chat_id: 1, title: 'Xizmat', description: 'Tavsif', payload: 'pl', provider_token: '', currency: 'XTR', prices: [{ label: 'Xizmat', amount: 50 }] }],
      ['answerPreCheckoutQuery', { pre_checkout_query_id: 'pq1', ok: false, error_message: 'eskirgan' }],
      ['setWebhook', { url: 'https://x.example/hook', secret_token: 's' }],
      ['deleteWebhook', {}],
      ['refundStarPayment', { user_id: 5, telegram_payment_charge_id: 'ch' }],
    ].map(([m, p]) => [m, norm(p)]));
    assert.deepStrictEqual(got[13], ['getFile', { file_id: 'F1' }]);
    assert.strictEqual(link, 'https://api.telegram.org/file/bot123:abc/voice/f.ogg');
  });

  await test('files: a Buffer and a local path are uploaded with their name and type; a file_id string is sent as is', async () => {
    const t = fakeTelegram(() => ({ ok: true, result: { message_id: 1 } }));
    const bot = new TelegramClient('123:abc', { fetch: t.fetch });
    await bot.sendDocument(1, Buffer.from('hujjat'), { caption: 'Loyiha' }, { filename: 'loyiha.docx', contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tgc-'));
    const p = path.join(dir, 'upload-123');
    fs.writeFileSync(p, 'yuklangan');
    await bot.sendDocument(1, p, { caption: 'c' }, { filename: 'ariza.pdf', contentType: 'application/pdf' });
    fs.rmSync(dir, { recursive: true, force: true });
    await bot.sendVoice(1, 'AwACAgIAAxkBAAI', {});
    const [a, b, c] = t.calls;
    assert.strictEqual(a.params.caption, 'Loyiha');
    const docA = Object.values(a.params).find(v => v && typeof v === 'object');
    assert.deepStrictEqual([docA.name, docA.bytes], ['loyiha.docx', 'hujjat']);
    assert.match(docA.type, /wordprocessingml/u);
    const docB = Object.values(b.params).find(v => v && typeof v === 'object');
    assert.deepStrictEqual([docB.name, docB.type, docB.bytes], ['ariza.pdf', 'application/pdf', 'yuklangan']);
    assert.deepStrictEqual(norm(c.params), { chat_id: '1', voice: 'AwACAgIAAxkBAAI' });
  });

  await test("Telegram's refusal keeps 0.x's error shape, so the message checks in bot.js still match", async () => {
    const t = fakeTelegram(() => ({ ok: false, error_code: 400, description: 'Bad Request: PARTICIPANT_ID_INVALID' }));
    const bot = new TelegramClient('123:abc', { fetch: t.fetch });
    const err = await bot.getChatMember('@kanal', 1).then(() => null, e => e);
    assert.ok(err);
    assert.strictEqual(err.code, 'ETELEGRAM');
    assert.strictEqual(err.message, 'ETELEGRAM: 400 Bad Request: PARTICIPANT_ID_INVALID');
    assert.deepStrictEqual(err.response.body, { ok: false, error_code: 400, description: 'Bad Request: PARTICIPANT_ID_INVALID', parameters: undefined });
  });

  await test("processUpdate: 'message', then its type, then every matching onText; other updates under their own name", () => {
    const bot = new TelegramClient('123:abc', { fetch: async () => { throw new Error('no network in this test'); } });
    const seen = [];
    bot.on('message', (m, meta) => seen.push(['message', meta.type]));
    bot.on('text', () => seen.push(['text']));
    bot.on('voice', () => seen.push(['voice']));
    bot.onText(/\/start(.*)/, (m, match) => seen.push(['start', match[1]]));
    bot.onText(/\/st/, () => seen.push(['st']));
    bot.on('callback_query', q => seen.push(['cq', q.data]));
    bot.on('pre_checkout_query', q => seen.push(['pq', q.id]));
    bot.processUpdate({ update_id: 1, message: { message_id: 1, chat: { id: 1 }, text: '/start login_x' } });
    bot.processUpdate({ update_id: 2, message: { message_id: 2, chat: { id: 1 }, voice: { file_id: 'v' } } });
    bot.processUpdate({ update_id: 3, callback_query: { id: 'c', data: 'ok' } });
    bot.processUpdate({ update_id: 4, pre_checkout_query: { id: 'p' } });
    bot.processUpdate(null);
    assert.deepStrictEqual(seen, [['message', 'text'], ['text'], ['start', ' login_x'], ['st'], ['message', 'voice'], ['voice'], ['cq', 'ok'], ['pq', 'p']]);
  });

  await test('polling: updates are handled in order, a failed poll is reported and polling goes on, stopPolling ends it', async () => {
    let n = 0;
    const t = fakeTelegram((m, p) => {
      if (m !== 'getUpdates') return { ok: true, result: true };
      n++;
      if (n === 1) return { ok: true, result: [{ update_id: 10, message: { message_id: 1, chat: { id: 1 }, text: 'a' } }, { update_id: 11, message: { message_id: 2, chat: { id: 1 }, text: 'b' } }] };
      if (n === 2) return { ok: false, error_code: 502, description: 'Bad Gateway' };
      if (n === 3) return { ok: true, result: [{ update_id: 12, message: { message_id: 3, chat: { id: 1 }, text: 'c' } }] };
      return { ok: true, result: [] };
    });
    const bot = new TelegramClient('123:abc', { fetch: t.fetch });
    const texts = [], errors = [];
    bot.on('message', m => texts.push(m.text));
    bot.on('polling_error', e => errors.push(e.code));
    bot.startPolling();
    assert.ok(bot.isPolling());
    const until = Date.now() + 8000;
    while (texts.length < 3 && Date.now() < until) await new Promise(r => setTimeout(r, 20));
    await bot.stopPolling();
    assert.ok(!bot.isPolling());
    assert.deepStrictEqual(texts, ['a', 'b', 'c']);
    const offsets = t.calls.filter(c => c.method === 'getUpdates').map(c => norm(c.params).offset);
    assert.strictEqual(offsets[1], '12', 'the next poll confirms what was handled');
    assert.ok(errors.every(c => c === 'ETELEGRAM' || c === 'EFATAL'));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
