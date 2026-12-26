'use strict';

/**
 * Voice commands level 2 - V1 (docs/design/ovozli-buyruqlar-2.md): one
 * catalogue with no AI. Pages open (both Latin alphabets and Russian); the
 * matter commands pass through unchanged; payments, deletion and sending are
 * blocked to "open the page"; in the chat only a spoken text is a command;
 * no string in the tests (questions, answers, documents) and no question of
 * the evaluation sets is taken for a command; a command runs only by its
 * token - once, for that account, within 10 minutes.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vc = require('../src/voice/commands');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const V = { place: 'chat', voice: true };

(async () => {
  console.log('voice commands (V1)');

  await test('pages open from uz (old and 2026 alphabet) and ru phrases', () => {
    const cases = [
      ['Hujjatlarim', 'documents', '/hujjatlarim'], ["Hujjatlarimni och.", 'documents'], ['Hujjatlarimni oç', 'documents'], ['мои документы', 'documents'],
      ['ishlarim', 'matters', '/ishlar'], ['Мои дела', 'matters'],
      ['Hujjat tahlili', 'analysis', '/tahlil'], ['hujjatni tahlil qil', 'analysis'],
      ["Da'vo arizasi tayyorla", 'draft_claim', '/tayyorlash?type=claim'], ['shartnoma tayyorla', 'draft', '/tayyorlash'], ['составь договор', 'draft'],
      ['jadvalli tahlil', 'tabular', '/jadval'], ['playbook', 'playbook', '/playbook'],
      ['Yangi suhbat', 'new_chat', '/'], ['yangi suhbat boşla', 'new_chat'], ['новый чат', 'new_chat'],
      ['oxirgi suhbatni och', 'last_chat', null], ['suhbatlarim', 'chats', '/suhbatlar'],
      ['yozuvlarim', 'recordings', '/yozuvlar'], ['yangi yozuv boshla', 'new_recording', '/yozuvlar/yangi'],
      ['jamoa', 'team', '/jamoa'], ['advokatlar ro\'yxati', 'attorneys', '/advokatlar'],
      ['limitim qancha', 'limit', '/hisob'], ['tariflar', 'plans'], ['Moslaşiş', 'adaptive', '/moslashish'], ['настройки', 'adaptive'],
    ];
    for (const [text, action, route] of cases) {
      const c = vc.parse(text, V);
      assert.ok(c && c.kind === 'open' && c.action === action, `${text} -> ${JSON.stringify(c)}`);
      if (route !== undefined) assert.strictEqual(c.route, route, text);
    }
    assert.strictEqual(vc.parse('tariflar', V).href, '/tariflar.html');
    assert.match(vc.parse('мои документы', V).label, /^Открыть/u);
  });

  await test('the matter commands pass through unchanged, with a label', () => {
    const c = vc.parse('yangi ish och: Pudratchi bilan nizo', V);
    assert.deepStrictEqual([c.kind, c.action, c.args.title], ['matter', 'create', 'Pudratchi bilan nizo']);
    assert.match(c.label, /Yangi ish: «Pudratchi bilan nizo»/u);
    assert.strictEqual(vc.parse('ijara ishini yop', V).action, 'close');
  });

  await test('payments, deletion and sending are blocked: only the page is offered', () => {
    for (const [text, action] of [["akkauntimni o'chir", 'delete_account'], ["hujjatlarimni o'chir", 'delete_documents'], ["suhbatlarni o'chir", 'delete_chats'],
      ['tarifni sotib ol', 'pay'], ['gold ula', 'pay'], ['купить тариф', 'pay'], ['telegramga yubor', 'send'], ['удалить аккаунт', 'delete_account']]) {
      const c = vc.parse(text, V);
      assert.ok(c && c.kind === 'blocked' && c.action === action, `${text} -> ${JSON.stringify(c)}`);
      assert.match(c.label, /bajarilmaydi|не выполняется/u);
    }
  });

  await test('in the chat a typed text is a question; in the command bar it is a command', () => {
    assert.strictEqual(vc.parse('hujjatlarim', { place: 'chat', voice: false }), null);
    assert.strictEqual(vc.parse('hujjatlarim', { place: 'matters' }).action, 'documents');
  });

  await test('legal questions are not commands: no string of the tests and no evaluation question is taken for one', () => {
    const own = new Set([path.basename(__filename), 'search.db.test.js', 'agenda.test.js', 'agenda.db.test.js', 'voice-button.test.js', 'voice-live.test.js', 'voice-limit.test.js', 'matter-commands.test.js', 'matters.db.test.js', 'voice-glossary.db.test.js', 'uz-alphabet.test.js']);
    const seen = new Set();
    for (const f of fs.readdirSync(__dirname)) {
      if (!f.endsWith('.js') || own.has(f)) continue;
      for (const m of fs.readFileSync(path.join(__dirname, f), 'utf8').matchAll(/["'`]([^"'`\n]{6,300})["'`]/gu)) if (/\s/u.test(m[1])) seen.add(m[1]);
    }
    const sets = [['docs/quality/redaction-eval/cases.json', d => d.cases.map(c => c.question)], ['docs/quality/agent-eval/cases.json', d => d.cases.map(c => c.task)], ['docs/quality/answer-eval/cases.json', d => d.cases.map(c => c.question)]];
    for (const [f, pick] of sets) for (const q of pick(JSON.parse(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')))) seen.add(q);
    for (const q of ["Hujjatlarimni qanday tasdiqlatsam bo'ladi?", 'Ijara shartnomasini bekor qilish tartibi', "Yangi suhbat boshlash uchun pul to'lash kerakmi?", 'Advokatlar palatasiga qanday shikoyat qilaman?',
      "Akkauntimni o'chirsam ma'lumotlarim qoladimi?", 'Tariflar qachon oshadi', 'Мой лимит закончился, что делать?']) seen.add(q);
    // strings that ARE commands on purpose elsewhere: the bot's account action "limitim qancha?" (account-tools
    // tests), and page names used as labels - saying a page's name opens it, which is the point
    const meant = new Set(['Limitim qancha?', 'qidiruv ', 'limit ', 'Hujjat tahlili', 'Jadvalli tahlil', 'Tayyor buyruqlar',
      // for the button only: a page's bare name, "open ..." and "... hujjati" (2026-12-26)
      'Tahlil. ', 'Tayyor buyruq', 'ilovani och', 'Boshqa ish hujjati']);
    const hits = [...seen].filter(q => !meant.has(q) && (vc.parse(q, { place: 'matters' }) || vc.parse(q, { place: 'telegram' }) || vc.parse(q, { place: 'chat', voice: true }) || vc.parse(q, { place: 'button', voice: true })));
    assert.ok(seen.size > 1000, `strings scanned: ${seen.size}`);
    assert.deepStrictEqual(hits, []);
  });

  await test('V4: actions on the open chat - in the chat only, spoken only', () => {
    const cases = [['javobni nusxala', 'copy_answer'], ['Javobni Word’ga yukla', 'word_answer'], ['javobni yuklab ol', 'word_answer'], ['скопируй ответ', 'copy_answer'],
      ['shu suhbatni Ijara nizosi ishiga biriktir', 'attach_matter'], ["suhbatni ishga qo'sh", 'attach_matter'], ['прикрепи чат к делу аренда', 'attach_matter'],
      ['shu hujjatni tahlil qil', 'analyze_doc'], ['проанализируй этот документ', 'analyze_doc']];
    for (const [text, action] of cases) {
      const c = vc.parse(text, V);
      assert.ok(c && c.kind === 'context' && c.action === action, `${text} -> ${JSON.stringify(c)}`);
    }
    assert.strictEqual(vc.parse('shu suhbatni Ijara nizosi ishiga biriktir', V).matter, 'ijara nizosi');
    assert.strictEqual(vc.parse('hujjatni tahlil qil', V).kind, 'open', 'without "shu" it is the page');
    assert.strictEqual(vc.parse('javobni nusxala', { place: 'matters' }), null, 'not in the command bar');
    assert.strictEqual(vc.parse('javobni nusxala', { place: 'chat', voice: false }), null, 'not typed');
  });

  await test('V4: attaching the chat writes only to the named open matter; otherwise the page picks', async () => {
    const added = [];
    const store = { list: async () => [{ id: 'a', title: 'Ijara nizosi', status: 'open', access: 'write' }, { id: 'b', title: 'Pudrat avansi', status: 'open', access: 'write' }, { id: 'c', title: 'Pudrat nizosi', status: 'open', access: 'write' }],
      addItem: async (id, admin, item) => { added.push([id, admin, item]); return { id: 'i1' }; } };
    let out = await vc.run(vc.issue(vc.parse('shu suhbatni Ijara nizosi ishiga biriktir', V), 7), { adminId: 7, store, context: { chatId: 42, title: 'Ijara savoli' } });
    assert.deepStrictEqual([out.matterId, added[0]], ['a', ['a', 7, { kind: 'chat', ref: 42, title: 'Ijara savoli' }]]);
    out = await vc.run(vc.issue(vc.parse('shu suhbatni pudrat ishiga biriktir', V), 7), { adminId: 7, store, context: { chatId: 42 } });
    assert.ok(out.needsPick && out.many.length === 2, 'two matches: the page asks');
    out = await vc.run(vc.issue(vc.parse("suhbatni ishga qo'sh", V), 7), { adminId: 7, store, context: { chatId: 42 } });
    assert.ok(out.needsPick, 'no name: the page asks');
    out = await vc.run(vc.issue(vc.parse('shu suhbatni Ijara nizosi ishiga biriktir', V), 7), { adminId: 7, store, context: {} });
    assert.ok(out.needsPick, 'no saved chat yet: the page saves and asks');
    assert.strictEqual(added.length, 1);
    assert.deepStrictEqual(await vc.run(vc.issue(vc.parse('javobni nusxala', V), 7), { adminId: 7 }), { ok: true, kind: 'context', action: 'copy_answer' });
  });

  await test('a command runs only by its token: once, for that account, within 10 minutes', async () => {
    const c = vc.parse('hujjatlarim', V);
    const t = vc.issue(c, 7, 1000);
    assert.strictEqual((await vc.run(t, { adminId: 8, now: 2000 })).error, 'gone', 'another account');
    const t2 = vc.issue(c, 7, 1000);
    assert.deepStrictEqual(await vc.run(t2, { adminId: 7, now: 2000 }), { ok: true, kind: 'open', action: 'documents', route: '/hujjatlarim', href: null });
    assert.strictEqual((await vc.run(t2, { adminId: 7, now: 2000 })).error, 'gone', 'once');
    const t3 = vc.issue(c, 7, 0);
    assert.strictEqual((await vc.run(t3, { adminId: 7, now: vc.TOKEN_TTL_MS + 1 })).error, 'gone', 'expired');
  });

  await test('"the last chat" opens the account\'s newest chat, or the list when there is none', async () => {
    const db = rows => ({ query: async (sql, args) => { assert.match(sql, /admin_id = \$1/u); assert.deepStrictEqual(args, [7]); return { rows }; } });
    const c = vc.parse('oxirgi suhbat', V);
    assert.strictEqual((await vc.run(vc.issue(c, 7), { adminId: 7, db: db([{ id: 42 }]) })).route, '/c/42');
    assert.strictEqual((await vc.run(vc.issue(c, 7), { adminId: 7, db: db([]) })).route, '/suhbatlar');
  });

  await test('a spoken matter command runs as spoken: a write waits for its own confirmation', async () => {
    let created = false;
    const store = { list: async () => [], create: async () => { created = true; return { id: 'x', title: 't' }; } };
    const c = vc.parse('yangi ish och: Ijara nizosi', V);
    const out = await vc.run(vc.issue(c, 7), { adminId: 7, store });
    assert.ok(out.ok && out.kind === 'matter');
    assert.strictEqual(created, false, 'not written by speaking');
    assert.ok(out.confirm || out.token || /confirm|heard/u.test(JSON.stringify(out)), JSON.stringify(out).slice(0, 200));
  });

  const ev = require('../src/voice/command-events');
  const fakeDb = () => { const rows = []; return { rows, query: async (sql, args) => { assert.match(sql, /voice_command_events/u); rows.push(args); return { rows: [] }; } }; };

  await test('V5 events: codes only - a bad code, an unknown place or VOICE_COMMAND_EVENTS=off writes nothing', async () => {
    const db = fakeDb();
    assert.strictEqual(await ev.record(db, { place: 'chat', kind: 'open', action: 'documents', outcome: 'shown', via: 'voice', lang: 'uz' }, {}), true);
    assert.deepStrictEqual(db.rows[0], ['chat', 'open', 'documents', 'shown', 'voice', 'uz']);
    for (const bad of [{ place: 'web', kind: 'open', action: 'x', outcome: 'run' }, { place: 'chat', kind: 'open', action: 'Hujjatlarim och', outcome: 'run' },
      { place: 'chat', kind: 'open', action: 'documents', outcome: 'clicked' }, null]) assert.strictEqual(await ev.record(db, bad, {}), false);
    assert.strictEqual(await ev.record(db, { place: 'chat', kind: 'open', action: 'documents', outcome: 'run' }, { VOICE_COMMAND_EVENTS: 'off' }), false);
    assert.strictEqual(db.rows.length, 1);
    // a failing table never stops a command
    assert.strictEqual(await ev.record({ query: async () => { throw new Error('relation "voice_command_events" does not exist'); } }, { place: 'chat', kind: 'open', action: 'documents', outcome: 'run' }, {}), false);
    const src = fs.readFileSync(path.join(__dirname, '../migrations/20261030_035_voice_command_events.sql'), 'utf8');
    assert.ok(!/admin_id|text\s+TEXT|user_id|chat_id/iu.test(src.replace(/--.*$/gmu, '')), 'no account and no text in the table');
  });

  await test('V5 summary: per place and action, spoken / typed, and how often a card was a question', async () => {
    const rows = [
      { place: 'chat', kind: 'open', action: 'documents', via: 'voice', outcome: 'shown', n: 8 }, { place: 'chat', kind: 'open', action: 'documents', via: 'voice', outcome: 'run', n: 5 },
      { place: 'chat', kind: 'open', action: 'documents', via: 'voice', outcome: 'as_question', n: 2 }, { place: 'chat', kind: 'open', action: 'documents', via: 'voice', outcome: 'cancel', n: 1 },
      { place: 'telegram', kind: 'open', action: 'documents', via: 'text', outcome: 'shown', n: 3 },
    ];
    const out = await ev.summary({ query: async (sql, args) => { assert.deepStrictEqual(args, [30]); return { rows }; } }, { days: 30 });
    const chat = out.items.find(x => x.place === 'chat');
    assert.deepStrictEqual([chat.shown, chat.voice, chat.run, chat.as_question, chat.cancel, chat.questionShare], [8, 8, 5, 2, 1, 0.25]);
    assert.deepStrictEqual([out.items.find(x => x.place === 'telegram').text, out.total.shown, out.days], [3, 11, 30]);
    assert.strictEqual((await ev.summary({ query: async (s, a) => { assert.deepStrictEqual(a, [90]); return { rows: [] }; } }, { days: 999 })).days, 90);
  });

  await test('V5 tokens: peek tells the event without using the token; drop removes it for that account only', async () => {
    const c = vc.parse('hujjatlarim', V);
    const t = vc.issue(c, 7, Date.now(), { place: 'chat', via: 'voice' });
    assert.deepStrictEqual(vc.peek(t, 7), { kind: 'open', action: 'documents', lang: 'uz', place: 'chat', via: 'voice' });
    assert.strictEqual(vc.peek(t, 8), null);
    vc.drop(t, 8);
    assert.ok(vc.peek(t, 7), 'another account cannot drop it');
    vc.drop(t, 7);
    assert.strictEqual(vc.peek(t, 7), null);
    const src = fs.readFileSync(path.join(__dirname, '../src/voice/command-routes.js'), 'utf8');
    assert.match(src, /outcome: 'shown'/u); assert.match(src, /'ask' : 'run'/u); assert.match(src, /\/api\/voice\/command\/event/u); assert.match(src, /requireMasterAdmin/u);
    const page = fs.readFileSync(path.join(__dirname, '../public/app/chat.js'), 'utf8');
    assert.match(page, /told\('cancel'\)/u); assert.match(page, /told\('as_question'\)/u);
  });

  await test('V5 Telegram: an app page, typed or spoken, is answered with its link; questions, matters and account actions keep their way', () => {
    const agent = require('../src/agents/telegram-agent');
    const it = agent.classifyDeterministicIntent('Hujjatlarimni och');
    assert.deepStrictEqual([it.intent, it.page.action, vc.appPath(it.page)], ['ilova_sahifa', 'documents', '/app/#/hujjatlarim']);
    assert.strictEqual(vc.appPath(agent.classifyDeterministicIntent('jadvalli tahlil').page), '/app/#/jadval');
    assert.strictEqual(vc.appPath(agent.classifyDeterministicIntent('мои документы').page), '/app/#/hujjatlarim');
    assert.strictEqual(vc.appPath(vc.parse('oxirgi suhbat', { place: 'telegram' })), '/app/#/suhbatlar');
    assert.strictEqual(vc.appPath(vc.parse('tariflar', { place: 'telegram' })), '/tariflar.html');
    const blocked = agent.classifyDeterministicIntent("hujjatlarimni o'chir");
    assert.deepStrictEqual([blocked.intent, blocked.page.kind], ['ilova_sahifa', 'blocked']);
    assert.strictEqual(agent.classifyDeterministicIntent('Ishlarim').intent, 'ish_amal', 'matters keep their own path');
    assert.strictEqual(agent.classifyDeterministicIntent('limitim qancha?').intent, 'hisob_amal', 'account actions keep theirs');
    assert.strictEqual(agent.classifyDeterministicIntent("Hujjatlarimni qanday tasdiqlatsam bo'ladi?"), null, 'a question is a question');
    assert.strictEqual(vc.parse('javobni nusxala', { place: 'telegram' }), null, 'chat actions are not in the bot');
    process.env.VOICE_COMMANDS = 'off';
    try { assert.strictEqual(agent.classifyDeterministicIntent('Hujjatlarimni och'), null); } finally { delete process.env.VOICE_COMMANDS; }
    const bot = fs.readFileSync(path.join(__dirname, '../src/bot/bot.js'), 'utf8');
    assert.match(bot, /action === 'tool_open_page'[\s\S]{0,200}url: agentResult\.meta\.url/u, 'one link button');
    const src = fs.readFileSync(path.join(__dirname, '../src/agents/telegram-agent.js'), 'utf8');
    assert.match(src, /place: 'telegram', kind: page\.kind, action: page\.action, outcome: 'shown'/u);
    assert.match(src, /place: 'telegram', kind: 'matter'/u);
  });

  const actions = require('../src/voice/actions');
  await test('voice agent PR 1: every command has a rule; only reversible ones start at once, deletion, sending and payments never', () => {
    for (const p of vc.PAGES) assert.ok(actions.ruleOf({ kind: 'open', action: p.action }).starts, p.action);
    for (const f of vc.FINDS) assert.strictEqual(actions.ruleOf({ kind: 'open', action: f.action }).level, 1);
    for (const c of [...vc.CONTEXT, ...vc.UI]) assert.ok(actions.RULES[`context:${c.action}`], c.action);
    for (const a of ['list', 'show', 'create', 'note', 'close', 'reopen']) assert.ok(actions.RULES[`matter:${a}`], a);
    for (const b of vc.BLOCKED) assert.deepStrictEqual(actions.ruleOf({ kind: 'blocked', action: b.action }), { level: 4, starts: false, undo: null });
    assert.strictEqual(actions.ruleOf({ kind: 'context', action: 'attach_matter' }).starts, false, 'it writes with no confirmation of its own');
    assert.strictEqual(actions.ruleOf({ kind: 'matter', action: 'something_new' }).starts, false, 'not in the register: never by itself');
    assert.strictEqual(actions.ruleOf(null).starts, false);
  });

  await test('voice agent PR 1: at once for the master by default; VOICE_INSTANT=all / off; a failed check means the button', async () => {
    const pool = role => ({ query: async () => { if (!role) throw new Error('down'); return { rows: [{ role }] }; } });
    const was = process.env.VOICE_INSTANT;
    try {
      delete process.env.VOICE_INSTANT;
      assert.strictEqual(await actions.createInstantGate({ pool: pool('master') })(7), true);
      assert.strictEqual(await actions.createInstantGate({ pool: pool('user') })(7), false);
      assert.strictEqual(await actions.createInstantGate({ pool: pool(null) })(7), false);
      process.env.VOICE_INSTANT = 'all';
      assert.strictEqual(await actions.createInstantGate({ pool: pool('user') })(7), true);
      process.env.VOICE_INSTANT = 'off';
      assert.strictEqual(await actions.createInstantGate({ pool: pool('master') })(7), false);
    } finally { if (was === undefined) delete process.env.VOICE_INSTANT; else process.env.VOICE_INSTANT = was; }
  });

  await test('voice agent PR 1: the pages that had no phrase, how the app looks, and finding by name - in the app only', () => {
    const cases = [['tahrirdagi hujjatlarni och', 'editor_docs'], ['natijalarni och', 'results'], ['firma bazasini och', 'firm_kb'], ["da'vo arizasi agentini och", 'claim_agent'],
      ["shartnomani to'liq tekshirishni och", 'contract_review'], ['tayyor buyruqlarni och', 'skills'], ['asboblarni och', 'tools'], ['yuristdagi ishlarimni och', 'portal'], ['bosh sahifani och', 'home'],
      ['мои дела у юриста', 'portal'], ['tungi rejimni yoq', 'theme_dark'], ["tungi rejimni o'chir", 'theme_light'], ['тёмная тема', 'theme_dark']];
    for (const [text, action] of cases) {
      const c = vc.parse(text, V);
      assert.ok(c && c.action === action, `${text} -> ${JSON.stringify(c)}`);
      assert.strictEqual(vc.parse(text, { place: 'telegram' }), null, `${text} in the bot`);
    }
    const finds = [['ijara haqidagi suhbatni och', 'find_chat', 'ijara'], ['ijara shartnomasini muharrirda och', 'find_editor', 'ijara shartnoma'], ['Alfa nomli hujjatni och', 'find_doc', 'alfa'],
      ['Karimov deb qidir', 'find', 'karimov'], ['открой чат про аренду', 'find_chat', 'аренду']];
    for (const [text, action, q] of finds) { const c = vc.parse(text, V); assert.deepStrictEqual([c && c.kind, c && c.action, c && c.q], ['open', action, q], text); }
    for (const text of ['shu hujjatni muharrirda och', 'natijani muharrirda och', "Karimov deb yozilgan bo'lsa nima qilaman?"]) assert.strictEqual(vc.parse(text, V), null, text);
    const show = vc.parse('Pudratchi ishini och', V);
    assert.deepStrictEqual([show.kind, show.action, show.args.matter], ['matter', 'show', 'pudratchi']);
    assert.strictEqual(vc.parse('Pudratchi ishini qayta och', V).action, 'reopen');
    assert.strictEqual(vc.parse('yangi ish och: Pudratchi', V).action, 'create');
  });

  await test('voice agent PR 1: one thing under the name opens; several or none go to the search window; a said ending is forgiven', async () => {
    const all = [{ kind: 'chat', id: '1', title: 'Ijara jarimasi' }, { kind: 'editor', id: '2', title: 'Ijara shartnomasi' }, { kind: 'chat', id: '3', title: 'Pudratchi avansi' }];
    const search = async (me, q) => { assert.strictEqual(me, 7); return { items: all.filter(x => q.split(' ').every(w => x.title.toLowerCase().includes(w))) }; };
    const run = text => vc.run(vc.issue(vc.parse(text, V), 7), { adminId: 7, search });
    assert.strictEqual((await run('ijara haqidagi suhbatni och')).item.id, '1', 'only chats are looked at');
    assert.strictEqual((await run('ijara shartnomasini muharrirda och')).item.id, '2');
    assert.strictEqual((await run('pudratchining suhbatini och')).item.id, '3');
    assert.deepStrictEqual([(await run('ijara deb qidir')).find, (await run('ijara deb qidir')).many], ['ijara', 2]);
    assert.deepStrictEqual([(await run('karimov deb qidir')).find, (await run('karimov deb qidir')).many], ['karimov', 0]);
    process.env.SEARCH = 'off';
    try { assert.strictEqual((await run('ijara haqidagi suhbatni och')).route, '/suhbatlar'); } finally { delete process.env.SEARCH; }
  });

  await test('voice agent PR 1: a command taken back, or a question after all, is counted once - for that account', async () => {
    const t = vc.issue(vc.parse('hujjatlarim', V), 7, 1000);
    await vc.run(t, { adminId: 7, now: 2000 });
    assert.strictEqual(vc.takeDone(t, 8, 3000), null);
    assert.deepStrictEqual(vc.takeDone(t, 7, 3000), { kind: 'open', action: 'documents', lang: 'uz', place: 'chat', via: 'voice' });
    assert.strictEqual(vc.takeDone(t, 7, 3000), null);
    const routes = fs.readFileSync(path.join(__dirname, '../src/voice/command-routes.js'), 'utf8');
    assert.match(routes, /rule\.starts && await startsAtOnce/u);
    const page = fs.readFileSync(path.join(__dirname, '../public/app/chat.js'), 'utf8');
    assert.match(page, /if \(instant\) \{ card\.hidden = true; runIt\(null\); \}/u);
    assert.match(page, /function loses\(\) \{ return !!\(st\.files\.length \|\| st\.busy/u);
    assert.match(page, /if \(loses\(\)[^\n]*c\.instant = false/u, 'leaving the page must lose nothing');
  });

  await test('a page asked for in other words opens; a bare name only for the button; the staff pages are marked (2026-12-26)', () => {
    const B = { place: 'button', voice: true };
    const pages = [["navbatlar ro'yxatini och", 'queue'], ["Navbatlar roʻyxatini oching.", 'queue'], ['murojaatlarni och', 'queue'], ['Навбатлар рўйхатини оч', 'queue'], ['открой список очереди', 'queue'],
      ['hujjatlarni och', 'documents'], ["menga hujjatlar ro'yxatini ko'rsat", 'documents'], ["ishlar ro'yxatini och", 'matters'], ['suhbatlarni och', 'chats'], ['hisobni och', 'limit'],
      ['bosh sahifaga qayt', 'home'], ['boshqaruvni och', 'admin'], ['открой документы', 'documents'], ["advokatlarni ko'rsat", 'attorneys']];
    for (const [text, action] of pages) { const c = vc.parse(text, B); assert.deepStrictEqual([c && c.kind, c && c.action, c && !!c.route, c && !!c.bare], ['open', action, true, false], text); }
    assert.strictEqual(vc.parse("navbatni och", B).staff, true);
    assert.strictEqual(vc.parse('hujjatlarni och', V).action, 'documents', 'with "och" in the chat too');
    // the bare name waits for the end of the speech: "hujjatlar ..." may go on
    assert.strictEqual(vc.parse('hujjatlar', B).bare, true);
    const { plain } = require('../src/voice/command-speech');
    assert.deepStrictEqual([plain(vc.parse('hujjatlar', B)), plain(vc.parse('hujjatlarni och', B))], [false, true]);
    for (const text of ['hujjatlar', 'navbat', 'laylo hujjati', 'laylo kelishuvini och', "ijara qonunini ko'rsat"]) assert.strictEqual(vc.parse(text, V), null, 'chat: ' + text);
    assert.strictEqual(vc.parse('navbatni och', { place: 'telegram' }), null);
    // what was a command stays that command
    assert.strictEqual(vc.parse("hujjatlarni o'chir", B).kind, 'blocked');
    assert.strictEqual(vc.parse('pudratchi ishini och', B).action, 'show');
    assert.strictEqual(vc.parse('yangi ish och', B).action, 'create');
    assert.strictEqual(vc.parse('orqaga qayt', B).action, 'back');
  });

  await test('the button finds a thing by its name however it is asked; a question is still not a command (2026-12-26)', async () => {
    const B = { place: 'button', voice: true };
    for (const [text, q] of [['Laylo hujjati', 'laylo'], ['kelishuv laylo hujjati', 'kelishuv laylo'], ['laylo kelishuvini och', 'laylo kelishuv'], ['laylo shartnomasini top', 'laylo shartnoma'], ['найди Каримов', 'каримов']]) {
      const c = vc.parse(text, B); assert.deepStrictEqual([c && c.kind, c && c.q], ['open', q], text);
    }
    for (const text of ['yangi papka och', 'shu hujjatni och', 'ijara haqida', 'Ijara haqi kechiksa penya qancha', 'och', 'открой']) assert.strictEqual(vc.parse(text, B), null, text);
    const F = require('../public/js/find-words');
    const names = ['Kelishuv - Laylo (musiqa).docx', 'Oldi-sotdi shartnomasi.pdf'];
    for (const q of ['laylo hujjati', 'kelishuv laylo hujjati', 'laylo kelishuvini och', 'Laylo', 'musiqa laylo']) assert.deepStrictEqual(F.pick(q, names, x => x), [names[0]], q);
    assert.deepStrictEqual(F.pick('hujjat', names, x => x), [], 'only a filling word: nothing is guessed');
    assert.deepStrictEqual(F.pick('', names, x => x), names);
  });

  await test('the staff pages are no command for anyone else', async () => {
    const routes = require('../src/voice/command-routes'), app = { get() {}, post() {} };
    const as = role => routes.mountVoiceCommandRoutes(app, { requireAuth() {}, requireSameOrigin() {}, pool: { query: async sql => (/SELECT role/u.test(sql) ? { rows: [{ role }] } : { rows: [] }) } }).describe('navbatni och', 7, { place: 'button', voice: true });
    assert.strictEqual(await as('user'), null);
    const c = await as('master');
    assert.deepStrictEqual([c.action, c.route, c.direct], ['queue', '/navbat', true]);
  });

  await test('the documents\' names: a tidier name is only proposed, one document is renamed by its name (2026-12-26)', async () => {
    const B = { place: 'button', voice: true }, N = require('../public/js/tidy-name');
    for (const text of ['hujjatlar nomini tartibga keltir', 'Hujjatlarimni nomlarini tartibla.', 'fayllar nomini tozala', 'приведи в порядок названия документов']) {
      const c = vc.parse(text, B); assert.deepStrictEqual([c && c.kind, c && c.action], ['context', 'names_tidy'], text);
    }
    for (const [text, q, to] of [['Laylo hujjatini Kelishuv Laylo 2026 deb nomla', 'laylo', 'Kelishuv Laylo 2026'], ["laylo hujjatining nomini Musiqa kelishuvi deb o'zgartir", 'laylo', 'Musiqa kelishuvi'], ['Переименуй документ Лайло в Договор с Лайло', 'лайло', 'Договор с Лайло']]) {
      const c = vc.parse(text, B); assert.deepStrictEqual([c && c.action, c && c.q, c && c.to], ['rename_doc', q, to], text);
    }
    for (const text of ['shu hujjatni Alfa deb nomla', "hujjat nomini qanday o'zgartiraman"]) assert.strictEqual(vc.parse(text, B), null, text);
    const r = await vc.run(vc.issue(vc.parse('Laylo hujjatini Alfa deb nomla', B), 7), { adminId: 7, search: async () => ({ items: [{ kind: 'chat', id: 'c', title: 'Laylo' }, { kind: 'doc', id: 'd', title: 'laylo.docx' }] }) });
    assert.deepStrictEqual([r.rename, r.item.id], ['Alfa', 'd'], 'found and handed to the page; nothing is written here');
    for (const [was, name] of [['HDCE_CEAgreement - signed (2).pdf', 'HDCE CE Agreement - signed.pdf'], ['ijara.shartnomasi.docx', 'Ijara shartnomasi.docx'], ['shartnoma.docx.pdf', 'Shartnoma.pdf'], ['договор_аренды - копия (3).docx', 'Договор аренды.docx'],
      ['Shartnoma 26.12.2026.pdf', 'Shartnoma 26.12.2026.pdf'], ['Alfa MChJ nizomi.docx', 'Alfa MChJ nizomi.docx'], ['OʻRQ-1184 sharhi.docx', 'OʻRQ-1184 sharhi.docx'], ['Kelishuv - Laylo (musiqa).docx', 'Kelishuv - Laylo (musiqa).docx'], ['(2).pdf', '(2).pdf']]) assert.strictEqual(N.tidy(was), name, was);
    const names = N.plan([{ id: 1, name: 'a_b.pdf' }, { id: 2, name: 'A b.pdf' }, { id: 3, name: 'a_b (2).pdf' }]).map(x => x.name);
    assert.strictEqual(new Set([...names, 'A b.pdf']).size, 3, 'no two documents with one name');
    assert.deepStrictEqual([N.named('alfa  shartnoma', 'x.docx'), N.named('Alfa.docx', 'x.docx'), N.named('Alfa', 'Alfa eski')], ['Alfa shartnoma.docx', 'Alfa.docx', 'Alfa']);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
