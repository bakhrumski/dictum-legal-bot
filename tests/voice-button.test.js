'use strict';

/**
 * Voice agent PR 2 (2026-12-25): the "Buyruq" button of every page
 * (public/app/command.js) - the end of speech, a pick from the list by its
 * number or words, who sees the button, the place "button" in the counts, and
 * the same command run again for the matter that was picked.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const vc = require('../src/voice/commands');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

const J = { lang: 'uz', on() {} };
const win = { JAI: J, localStorage: { getItem: () => null } };
vm.runInNewContext(read('public', 'app', 'command.js'), { window: win, localStorage: win.localStorage, Date, String });
const matters = [
  { id: 'a1', title: 'Karimov mehnat nizosi', status: 'open', access: 'write' },
  { id: 'a2', title: 'Karimov ijara qarzi', status: 'open', access: 'write' },
  { id: 'a3', title: 'Birovning ishi', status: 'open', access: 'read' },
];
const store = { list: async () => matters.map(m => ({ ...m, items: 0 })), get: async id => ({ ...matters.find(m => m.id === id), items: [] }) };
const B = { place: 'button', voice: true };

(async () => {
  console.log('voice agent PR 2 (the Buyruq button)');

  await test('it stops by itself after the words, not in a pause; silence and a dead level are told apart', () => {
    const play = (levels) => { const f = J.speechEnd(); let now = 1000; for (const [v, ms] of levels) for (let i = 0; i < ms / 100; i++) { now += 100; const r = f(v, now); if (r) return [r, now - 1000]; } return null; };
    assert.deepStrictEqual(play([[0.02, 1000], [0.5, 1500], [0.02, 5000]])[0], 'stop');
    assert.strictEqual(play([[0.02, 500], [0.5, 800], [0.02, 1000], [0.5, 800]]), null, 'a pause of 1 s is not the end');
    assert.strictEqual(play([[0.02, 12000]])[0], 'quiet');
    assert.strictEqual(play([[0, 20000]]), null, 'no level at all (no audio context): the person presses Tayyor');
    assert.strictEqual(play([[0.08, 1000], [0.6, 1500], [0.08, 4000]])[0], 'stop', 'a noisy room still ends');
  });

  await test('a pick: by number in uz and ru, by words that fit one title, else nothing', () => {
    const t = ['Karimov mehnat nizosi', 'Karimov ijara qarzi', 'Karimova meros ishi'];
    for (const [said, n] of [['ikkinchisi', 1], ['2', 1], ['2-chisi.', 1], ['Ikkinchisini och', 1], ['birinchi', 0], ['uchinchisi', 2], ['oxirgisi', 2], ['второй', 1], ['третье', 2], ['mehnat nizosi', 0], ['ijara', 1]]) assert.strictEqual(J.pickSpoken(said, t), n, said);
    for (const said of ['Karimov', 'beshinchi', 'hujjatlarimni och', '', 'ha']) assert.strictEqual(J.pickSpoken(said, t), -1, said);
  });

  await test('the button: spoken or typed text is a command there, with the actions of the open chat', () => {
    assert.strictEqual(vc.parse('hujjatlarim', { place: 'button' }).action, 'documents');
    assert.strictEqual(vc.parse('javobni nusxala', B).kind, 'context');
    assert.strictEqual(vc.parse('javobni nusxala', { place: 'matters', voice: true }), null);
    assert.strictEqual(vc.parse('ijara haqi kechiksa penya qancha', B), null);
    assert.strictEqual(vc.parse("hujjatlarimni o'chir", B).kind, 'blocked');
  });

  await test('a note is said with no colon: "yozuv qo\'sh ..."; a question about notes is not one', () => {
    const args = t => (vc.parse(t, B) || {}).args;
    assert.deepStrictEqual(args("shu ishga yozuv qo'sh Avans keldi"), { action: 'note', matter: null, text: 'Avans keldi' });
    assert.deepStrictEqual(args("Karimov ishiga yozuv qo'sh Avans keldi"), { action: 'note', matter: 'karimov', text: 'Avans keldi' });
    assert.deepStrictEqual(args('добавь заметку аванс пришёл'), { action: 'note', matter: null, text: 'аванс пришёл' });
    for (const t of ["shu ishga yozuv qo'shish mumkinmi", "yozuv qo'shish mumkinmi", 'добавь заметку в дело Каримов аванс', 'shu ishga yozuv kerakmi']) assert.strictEqual(args(t), undefined, t);
  });

  await test('several matters under one name: the picked one gets the same command; another account\'s or a read-only one does not', async () => {
    const run = (token, o) => vc.run(token, { adminId: 7, store, ...o });
    const first = await run(vc.issue(vc.parse('Karimov ishini yop', B), 7, Date.now(), { place: 'button', via: 'voice' }));
    assert.deepStrictEqual([first.action, first.matters.map(m => m.id), typeof first.again], ['matter_ambiguous', ['a1', 'a2'], 'string']);
    assert.strictEqual((await vc.run(first.again, { adminId: 8, store, matterId: 'a2' })).ok, false, 'the token is of one account');
    const next = await run(first.again, { matterId: 'a2' });
    assert.deepStrictEqual([next.action, next.confirm.action, next.confirm.title], ['matter_confirm', 'close', 'Karimov ijara qarzi'], 'closing still waits for its button');
    const again = await run(vc.issue(vc.parse('Karimov ishini och', B), 7));
    assert.strictEqual((await run(again.again, { matterId: 'a3' })).action, 'matter_not_found');
  });

  await test('several documents or chats: up to five come with their names', async () => {
    const all = [1, 2, 3, 4, 5, 6].map(i => ({ kind: 'chat', id: String(i), title: `Ijara ${i}`, at: 'x' }));
    const out = await vc.run(vc.issue(vc.parse('ijara haqidagi suhbatni och', B), 7), { adminId: 7, search: async () => ({ items: all }) });
    assert.deepStrictEqual([out.many, out.items.length, out.items[0]], [6, 5, { kind: 'chat', id: '1', title: 'Ijara 1', meta: null }]);
  });

  await test('who sees it: the master by default, VOICE_BUTTON=all / off, and not without dictation', async () => {
    const { mountVoiceCommandRoutes } = require('../src/voice/command-routes');
    const ask = async (role, dictation) => {
      const r = {}; const app = { get: (p, ...h) => { r[p] = h[h.length - 1]; }, post() {} };
      mountVoiceCommandRoutes(app, { requireAuth() {}, requireSameOrigin() {}, pool: { query: async () => ({ rows: [{ role }] }) }, dictationOn: () => dictation });
      let out; await r['/api/voice/command/button']({ session: { adminId: 7 } }, { json: (x) => { out = x; }, set() {}, status() { return this; } }); return out && out.button;
    };
    const was = process.env.VOICE_BUTTON;
    try {
      delete process.env.VOICE_BUTTON;
      assert.deepStrictEqual([await ask('master', true), await ask('user', true), await ask('master', false)], [true, false, false]);
      process.env.VOICE_BUTTON = 'all'; assert.strictEqual(await ask('user', true), true);
      process.env.VOICE_BUTTON = 'off'; assert.strictEqual(await ask('master', true), false);
    } finally { if (was === undefined) delete process.env.VOICE_BUTTON; else process.env.VOICE_BUTTON = was; }
  });

  await test('the counts know the place "button": the code and the database agree', () => {
    const list = "'chat', 'matters', 'telegram', 'button'";
    assert.ok(read('src', 'voice', 'command-events.js').includes(`const PLACES = [${list}];`));
    assert.ok(read('migrations', '20261225_057_voice_command_button.sql').includes(`CHECK (place IN (${list}))`));
    assert.match(read('migrations', 'down', '20261225_057_voice_command_button.down.sql'), /DELETE FROM public\.voice_command_events WHERE place = 'button'/u);
  });

  await test('moving about by voice (2026-12-25, "Orqaga qayt" was not known): back, language, refresh, scroll, search - uz, ru and Uzbek in Cyrillic', () => {
    const { ruleOf } = require('../src/voice/actions');
    for (const [text, action] of [['Orqaga qayt.', 'back'], ['орқага қайт', 'back'], ['назад', 'back'], ['oldingi sahifaga qayt', 'back'], ["rus tiliga o't", 'lang_ru'], ["o'zbekchaga o't", 'lang_uz'], ["tilni inglizchaga o'zgartir", 'lang_en'],
      ['переключи язык на узбекский', 'lang_uz'], ['sahifani yangila', 'refresh'], ['pastga tush', 'scroll_down'], ['вверх', 'scroll_up'], ['qidiruvni och', 'search']]) {
      const c = vc.parse(text, B);
      assert.deepStrictEqual([c && c.kind, c && c.action, ruleOf(c).starts], ['context', action, true], text);
      assert.ok(read('public', 'app', 'chat.js').includes(`    ${action}: function () {`) || read('public', 'app', 'chat.js').includes(` ${action}: function () {`), `the page does ${action}`);
    }
    assert.strictEqual(vc.parse('Orqaga qayt', { place: 'telegram' }), null);
    assert.strictEqual(vc.parse('ҳужжатларимни оч', B).action, 'documents');
    assert.strictEqual(vc.parse('янги иш оч Ижара қарзи', B).args.title, 'Ijara qarzi');
    for (const t of ['orqaga qaytarilgan tovar uchun pul qaytadimi', 'rus tilidagi shartnoma haqiqiymi', 'договор на узбекском языке обязателен?']) assert.strictEqual(vc.parse(t, B), null, t);
  });

  await test('the recording is read as Uzbek and Russian at once: the reading that is a command wins, a plain one without waiting', async () => {
    const { hearCommand } = require('../src/voice/command-speech');
    const heard = (o) => {
      const asked = [];
      const stt = { chain: () => o.chain || ['gemini'], transcribeDetailed: async (buf, { language, contentType }) => {
        asked.push([language, contentType]); const [ms, v] = o[language]; await new Promise(r => setTimeout(r, ms)); if (v instanceof Error) throw v; return { text: v, provider: 'gemini' }; } };
      return hearCommand(Buffer.from('x'), { contentType: 'audio/mp4;codecs=mp4a', durationSec: 2, stt, decode: async () => ({ data: Buffer.from('w'), mime: 'audio/wav' }) }).then(r => ({ ...r, asked }));
    };
    const t0 = Date.now();
    const quick = await heard({ uz: [5, 'Hujjatlarimni och.'], ru: [400, 'Худжатларымны ач'] });
    assert.ok(Date.now() - t0 < 300, 'a plain command does not wait for the other reading');
    assert.deepStrictEqual([quick.text, quick.asked], ['Hujjatlarimni och.', [['uz', 'audio/wav'], ['ru', 'audio/wav']]]);
    assert.strictEqual((await heard({ uz: [5, 'Atkroy moi dokumenti'], ru: [10, 'Открой мои документы'] })).lang, 'ru');
    assert.strictEqual((await heard({ uz: [30, 'Yangi ish och Karimov ijarasi'], ru: [5, 'Янги иш оч Каримов ижараси'] })).text, 'Yangi ish och Karimov ijarasi', 'a said name: the Uzbek reading');
    assert.strictEqual((await heard({ uz: [5, 'penya qancha'], ru: [5, 'пеня канча'] })).text, 'penya qancha');
    assert.strictEqual((await heard({ uz: [5, 'какая пеня за просрочку'], ru: [5, 'Какая пеня за просрочку?'] })).text, 'Какая пеня за просрочку?');
    assert.strictEqual((await heard({ uz: [5, new Error('503')], ru: [5, 'назад'] })).text, 'назад', 'one reading is enough');
    await assert.rejects(heard({ uz: [5, new Error('503')], ru: [5, new Error('503')] }), /503/u);
    assert.strictEqual((await heard({ uz: [5, ''], ru: [5, ''] })).text, '');
    assert.strictEqual((await heard({ chain: ['voicelab'], uz: [5, 'orqaga'], ru: [5, 'назад'] })).asked.length, 1, 'VoiceLab hears one way only');
  });

  await test('the answer to the recording holds the command; on a phone the language and the account menu can be reached', () => {
    const server = read('src', 'api', 'server.js');
    assert.match(server, /req\.body\.place === 'button' && voiceCommands/u);
    assert.ok(server.includes("voiceCommands = require('../voice/command-routes').mountVoiceCommandRoutes("));
    const css = read('public', 'app', 'app.css');
    assert.ok(Number(/#mePop\{z-index:(\d+)\}/u.exec(css)[1]) > Number(/\.side\{position:fixed;[^}]*z-index:(\d+)/u.exec(css)[1]), 'the menu opens over the side panel');
    assert.ok(read('public', 'app', 'index.html').includes('id="sideLang"') && read('public', 'app', 'app.js').includes("$('#sideLang').innerHTML = langButtons();"));
  });

  await test('the page: loaded, in the header and in the middle of the bottom row; a draft or a file waits for the button', () => {
    const page = read('public', 'app', 'command.js');
    assert.match(read('public', 'app', 'index.html'), /\/app\/command\.js\?v=\d+/u);
    assert.ok(read('public', 'app', 'tools.js').includes("bar.insertBefore(J.commandButton('bn-mic'), bar.children[2])"));
    assert.match(page, /box\.loses\(\) \|\| box\.draft\(\)[^\n]*c\.instant = false/u);
    for (const lang of ['uz', 'ru', 'en']) assert.match(page, new RegExp(`\\n    ${lang}: \\{ btn:`, 'u'));
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
