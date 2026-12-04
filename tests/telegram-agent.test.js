'use strict';

/**
 * Tests for the autonomous Telegram agent (src/agents/telegram-agent.js).
 *
 * All dependencies are injected, so the whole decision tree — intent routing,
 * clarification limits, the confidence gate, escalation — is testable without
 * a database, a model, or Telegram. The DB-backed conversation store is
 * stubbed out; what is under test here is the routing logic, which is what
 * decides whether a user gets an answer or sits in a queue.
 *
 *   node tests/telegram-agent.test.js
 */

const assert = require('assert');
const Module = require('module');
const path = require('path');
const fs = require('fs');
const intakeMenus = require('../src/bot/intake-menus');

// ── Load the agent with ../database/db stubbed (no DB in tests) ─────────────
// The conversation store is DB-backed, so the fake pool is how a test controls
// prior state (how many clarifying questions this chat has already had).
const dbState = { clarifyCount: 0, turns: [], mode: 'automatic', state: 'idle', context: {}, aiAnswers: 0, paidCredits: 0, reservations: new Map() };
const fakePool = {
  query: async (sql, params = []) => {
    if (/BEGIN|COMMIT|ROLLBACK|pg_advisory_xact_lock/i.test(sql)) return { rows: [] };
    if (/CREATE TABLE|CREATE UNIQUE INDEX|ALTER TABLE/i.test(sql)) return { rows: [] };
    if (/UPDATE tg_agent_free_usage\s+usage/i.test(sql)) return { rows: [] };
    if (/UPDATE tg_answer_reservations/i.test(sql) && /created_at\s*</i.test(sql)) return { rows: [] };
    if (/SELECT reservation_id FROM tg_answer_reservations/i.test(sql)) {
      const found = Array.from(dbState.reservations.values()).find(r => r.chatId === String(params[0]) && r.status === 'pending');
      return { rows: found ? [{ reservation_id: found.id }] : [] };
    }
    if (/INSERT INTO tg_answer_reservations/i.test(sql)) {
      const reservation = { id: String(params[0]), chatId: String(params[1]), source: /'paid'/i.test(sql) ? 'paid' : /'test'/i.test(sql) ? 'test' : 'free', usageDay: /usage_day/i.test(sql) ? '2026-08-14' : null, status: 'pending' };
      dbState.reservations.set(reservation.id, reservation);
      return { rows: [] };
    }
    if (/UPDATE tg_answer_reservations/i.test(sql) && /status = 'delivered'/i.test(sql)) {
      const reservation = dbState.reservations.get(String(params[0]));
      if (!reservation || reservation.status !== 'pending') return { rows: [] };
      reservation.status = 'delivered';
      return { rows: [{ reservation_id: reservation.id }] };
    }
    if (/UPDATE tg_answer_reservations/i.test(sql) && /RETURNING source/i.test(sql)) {
      const reservation = dbState.reservations.get(String(params[0]));
      if (!reservation || reservation.status !== 'pending') return { rows: [] };
      reservation.status = 'released';
      return { rows: [{ source: reservation.source, usage_day: reservation.usageDay }] };
    }
    if (/SELECT\s+turns/i.test(sql)) {
      return { rows: [{ turns: dbState.turns, clarify_count: dbState.clarifyCount, mode: dbState.mode, state: dbState.state, language: 'uz', context: dbState.context }] };
    }
    if (/INSERT INTO\s+tg_agent_daily_free_usage/i.test(sql) && /VALUES/i.test(sql)) {
      const limit = Number(params[1]) || 0;
      if (dbState.aiAnswers >= limit) return { rows: [] };
      dbState.aiAnswers++;
      return { rows: [{ free_answers: dbState.aiAnswers }] };
    }
    if (/UPDATE\s+tg_agent_daily_free_usage/i.test(sql)) {
      dbState.aiAnswers = Math.max(0, dbState.aiAnswers - 1);
      return { rows: [] };
    }
    if (/AS\s+free_used/i.test(sql) && /AS\s+paid_credits/i.test(sql)) {
      const pending = Array.from(dbState.reservations.values()).some(r => r.chatId === String(params[0]) && r.status === 'pending');
      return { rows: [{ free_used: dbState.aiAnswers, paid_credits: dbState.paidCredits, answer_pending: pending }] };
    }
    if (/SELECT\s+credits\s+FROM\s+tg_answer_wallets/i.test(sql)) {
      return { rows: dbState.paidCredits ? [{ credits: dbState.paidCredits }] : [] };
    }
    if (/UPDATE\s+tg_answer_wallets/i.test(sql)) {
      if (dbState.paidCredits < 1) return { rows: [] };
      dbState.paidCredits--;
      return { rows: [{ credits: dbState.paidCredits }] };
    }
    if (/INSERT INTO\s+tg_conversations/i.test(sql) && /state\s*=\s*'idle'/i.test(sql)) {
      dbState.turns = [];
      dbState.clarifyCount = 0;
      dbState.state = 'idle';
      dbState.context = {};
      return { rows: [] };
    }
    if (/INSERT INTO\s+tg_conversations/i.test(sql) && /CASE WHEN \$4/i.test(sql)) {
      dbState.state = String(params[1] || 'idle');
      if (params[3]) dbState.context = JSON.parse(params[2] || '{}');
      return { rows: [] };
    }
    if (/last_intent, language, state/i.test(sql)) {
      dbState.state = String(params[3] || 'idle');
      return { rows: [] };
    }
    if (/chat_id, turns, clarify_count/i.test(sql) && params.length === 3) {
      dbState.turns = JSON.parse(params[1] || '[]');
      dbState.clarifyCount = Number(params[2]) || 0;
      return { rows: [] };
    }
    // the linked account (src/bot/telegram-roles.js getLinkedAccount)
    if (/FROM admins/i.test(sql) && /telegram_chat_id = \$1/i.test(sql)) return { rows: dbState.linked ? [dbState.linked] : [] };
    return { rows: [] };
  },
};
fakePool.connect = async () => ({
  query: fakePool.query,
  release() {},
});

const agentPath = require.resolve('../src/agents/telegram-agent');
const src = fs.readFileSync(agentPath, 'utf8');
const m = new Module(agentPath);
m.filename = agentPath;
m.paths = Module._nodeModulePaths(path.dirname(agentPath));
const origRequire = Module.prototype.require;
Module.prototype.require = function (id) {
  if (id === '../database/db') return { pool: fakePool };
  return origRequire.apply(this, arguments);
};
m._compile(src, agentPath);
Module.prototype.require = origRequire;
const agent = m.exports;

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.message}`); failed++; }
}

// ── Dependency factory ──────────────────────────────────────────────────────

/**
 * @param {object} o
 *   intent   — what the intent classifier should return
 *   answer   — the generated answer text
 *   chunks   — retrieved corpus chunks (empty => low confidence)
 *   unverified — article numbers the citation check flags
 *   korpus   — a lawyer-verified answer to return from qa-korpus (the
 *              real searchKorpus shape: { match, answer, question })
 *   korpusMatch — 'verbatim' (default) or 'context'
 *   korpusGate  — korpusVerbatimAllowed; default allows, null = not injected
 */
function deps(o = {}) {
  const calls = { answer: 0, intent: 0, korpus: 0, attorneys: 0, attorneyCriteria: null, contacts: 0, events: 0, quota: 0, release: 0, shadow: 0, shadowPayload: null, lexCrossCheck: 0, retrieval: null };
  const dependencies = {
    calls,
    callCheapAI: async () => {
      calls.intent++;
      return { text: JSON.stringify(o.intent || { intent: 'huquqiy_savol', missing: [] }) };
    },
    callAI: async (messages, options = {}) => {
      if (options.endpoint !== '/tg-agent/claim-check') calls.lastSystem = messages[0] && messages[0].text;
      // The claim verifier (legal-claim-guard) is a separate call; o.claimVerdict
      // answers it per claim text, o.claimVerifierError makes it fail.
      if (options.endpoint === '/tg-agent/claim-check') {
        calls.claimCheck = (calls.claimCheck || 0) + 1;
        if (o.claimVerifierError) throw new Error(o.claimVerifierError);
        const payload = JSON.parse(messages[1].text);
        return { text: JSON.stringify({ claims: payload.claims.map(c => ({ id: c.id, verdict: (o.claimVerdict || (() => 'not_found'))(c.text), topic: 'murojaat muddati', reason: 'stub', needs_facts: [] })) }) };
      }
      calls.answer++;
      return { text: o.answer !== undefined ? o.answer : 'Mehnat kodeksining 100-moddasiga ko\'ra ish beruvchi buyruq chiqarishi shart.', provider: 'test-model' };
    },
    retrieveLegalContext: async (query, topic, language, options) => {
      calls.retrieval = { query, topic, language, options };
      return {
        context: o.chunks && o.chunks.length ? 'kontekst' : '',
        chunks: o.chunks !== undefined ? o.chunks : [{ law_name: 'Mehnat kodeksi', article_numbers: ['100'], source_url: 'https://lex.uz/docs/1', chunk_text: '100-modda ...' }],
      };
    },
    verifyCitations: o.verifyCitationsThrows
      ? () => { throw new Error('checker crashed'); }
      : () => ({ total: 1, unverified: o.unverified || [] }),
    buildTopicPrompt: () => 'SYSTEM',
    classifyLegalTopic: async () => o.topic || 'mehnat',
    searchKorpus: o.korpus ? async () => { calls.korpus++; return { match: o.korpusMatch || 'verbatim', similarity: 0.95, answer: o.korpus, question: o.korpusQuestion || 'Mehnat shartnomasi qanday bekor qilinadi?' }; } : null,
    korpusVerbatimAllowed: o.korpusGate === null ? undefined : (o.korpusGate || (() => true)),
    embeddingApiKey: o.korpus ? 'key' : null,
    findAttorneys: async (criteria) => {
      calls.attorneys++;
      calls.attorneyCriteria = criteria;
      return o.attorneys || [];
    },
    getAttorneyContact: async () => {
      calls.contacts++;
      return o.contact || null;
    },
    recordAgentEvent: async () => { calls.events++; },
    claimDailyAnswer: async () => {
      calls.quota++;
      return o.quota || { allowed: true, reservationId: '00000000-0000-4000-8000-000000000001', source: 'tariff', kind: 'trial', plan: 'sinov', used: 1, remaining: 4, limit: 5, paidCredits: 0 };
    },
    // Read-only status before any model call (tariffs v2 ledger, stubbed on
    // the same dbState: dbState.aiAnswers stands for answers used, limit 3).
    answerStatus: async (chatId) => {
      const pending = Array.from(dbState.reservations.values()).some(r => r.chatId === String(chatId) && r.status === 'pending');
      const left = Math.max(0, 3 - dbState.aiAnswers);
      return { allowed: !pending && (left > 0 || dbState.paidCredits > 0), pending, plan: 'sinov', kind: 'trial', limit: 3, tariffRemaining: left, paidCredits: dbState.paidCredits };
    },
    releaseDailyAnswer: async () => { calls.release++; },
  };
  if (o.shadow) {
    dependencies.runShadowEvaluation = async payload => {
      calls.shadow++;
      calls.shadowPayload = payload;
      if (o.shadowError) throw new Error('shadow offline');
      return { status: 'success' };
    };
  }
  if (o.crossCheck) {
    dependencies.crossCheckLegalAnswer = async ({ answer }) => {
      calls.lexCrossCheck++;
      return o.crossCheckResult || { answer, status: 'pass', checked: true };
    };
  }
  return dependencies;
}

/** Set how many clarifying questions this chat has already been asked. */
function stubMemory(clarifyCount = 0) {
  dbState.clarifyCount = clarifyCount;
  dbState.turns = [];
  dbState.mode = 'automatic';
  dbState.state = 'idle';
  dbState.context = {};
  dbState.aiAnswers = 0;
  dbState.reservations = new Map();
}

(async () => {
  console.log('\ntelegram-agent — social routing\n');

  await test('a greeting is answered without touching the model or the queue', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Assalomu alaykum', firstName: 'Aslan' });
    assert.strictEqual(r.action, 'greeting');
    assert.strictEqual(r.escalate, false, 'a greeting must not create a lawyer task');
    assert.ok(/Aslan/.test(r.reply), 'should greet by name');
    assert.strictEqual(d.calls.answer, 0, 'no answer generation for a greeting');
    assert.strictEqual(d.calls.intent, 0, 'greeting matched without an LLM call');
  });

  await test('"rahmat" closes the loop instead of being answered as a question', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Rahmat!' });
    assert.strictEqual(r.action, 'greeting');
    assert.strictEqual(d.calls.answer, 0);
  });

  await test('asking for a human escalates immediately', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Men jonli yurist bilan gaplashmoqchiman' });
    assert.strictEqual(r.action, 'escalate');
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(d.calls.answer, 0, 'do not answer someone who asked for a person');
  });

  await test('Master Admin takeover pauses automatic classification and answering', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    dbState.mode = 'human';
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomam bekor qilindi' });
    assert.strictEqual(r.action, 'human_takeover');
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(r.reply, null);
    assert.strictEqual(d.calls.intent, 0);
    assert.strictEqual(d.calls.answer, 0);
    stubMemory();
  });

  // 2026-10-04 production retest: "hisob" matched "hisoblash" / "hisoblamang"
  // and two wage-compensation questions got the password-reset reply.
  const CALC_QUESTIONS = [
    'Ish haqi kechiktirilgan. Kompensatsiyaning hisoblash prinsipi va davri qanday?',
    'Ish beruvchi ikki oylik ish haqini kechiktirdi. Kompensatsiya talab qilish mumkinmi? Aniq sana va stavka berilmagan, summani hisoblamang.',
  ];

  await test('legal calculation questions go to the legal path, not account help', async () => {
    for (const q of [...CALC_QUESTIONS, 'Penyani qanday hisoblash kerak?', 'Ishga kirishda sinov muddati qancha?', 'Otpusk necha kun beriladi?', 'Как рассчитать компенсацию за задержку зарплаты?', 'Bank hisobimni bloklashdi, nima qilay?']) {
      const det = agent.classifyDeterministicIntent(q);
      assert.ok(!det || det.intent !== 'hisob_yordam', q);
    }
    for (const q of CALC_QUESTIONS) {
      stubMemory();
      const d = deps({ answer: "Ish haqi kechiktirilsa, ish beruvchi kechiktirilgan har bir kun uchun kompensatsiya to'laydi (Mehnat kodeksi, 100-modda). Aniq summa uchun to'lov sanasi va qarz summasi kerak.", claimVerdict: () => 'supported' });
      agent.initTelegramAgent(d);
      const r = await agent.handleUserMessage({ chatId: 1, text: q });
      assert.notStrictEqual(r.action, 'account_help', q);
      assert.ok(!/@juristAI_registration_bot/u.test(r.reply || ''), q);
      assert.strictEqual(d.calls.answer, 1, `${q} - a legal answer is generated`);
    }
  });

  await test('"summani hisoblamang" reaches the answer prompt, and a preliminary answer says why it is preliminary', async () => {
    stubMemory();
    const d = deps({ answer: "Ish haqi kechiktirilsa, kechiktirilgan har bir kun uchun kompensatsiya to'lanadi (Mehnat kodeksi, 100-modda). Hisob uchun to'lov sanasi va qarz summasi kerak.", claimVerdict: () => 'supported', crossCheck: true, crossCheckResult: null });
    d.crossCheckLegalAnswer = async ({ answer }) => ({ answer, status: 'insufficient', checked: false });
    let system = '';
    const answerAI = d.callAI;
    d.callAI = async (messages, options) => { if (options.endpoint === '/tg-agent/answer') system = messages[0].text; return answerAI(messages, options); };
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: CALC_QUESTIONS[1] });
    assert.match(system, /summani hisoblamaslikni so'radi/u);
    assert.match(r.reply, /Bu dastlabki javob: Lex\.uz matni bilan mustaqil tekshiruvga dalil yetarli bo'lmadi/u);
    assert.ok(!/ba'zi normalarni tekshirilgan manbalardan tasdiqlay olmadim/u.test(r.reply), 'not the generic line');
  });

  await test('real login, OTP, password and registration requests still go to account help', async () => {
    for (const q of ['OTP kodim kelmadi, nima qilay?', 'Parolimni unutdim', 'Parolni qanday tiklayman?', 'Saytga kira olmayapman', "Botda ro'yxatdan o'tolmayapman", 'SMS kod kelmayapti', 'Не могу войти в аккаунт', 'Loginim ishlamayapti']) {
      const det = agent.classifyDeterministicIntent(q);
      assert.strictEqual(det && det.intent, 'hisob_yordam', q);
    }
    // a legal question that mentions a password is the model's call, not a shortcut
    assert.strictEqual(agent.classifyDeterministicIntent("Ish beruvchi pochtamning parolini talab qilyapti, qonuniymi?"), null);
  });

  await test('the intent model is told that calculation is not account help', async () => {
    let prompt = '';
    const d = deps();
    d.callCheapAI = async (messages) => { prompt = messages[0].text; return { text: '{"intent":"huquqiy_savol","missing":[]}' }; };
    agent.initTelegramAgent(d);
    await agent.classifyIntent('Kechikkan maosh bo\'yicha nima qilaman?', []);
    assert.match(prompt, /"Hisoblash", "hisob-kitob", "hisoblamang"[^\n]*hisob_yordam EMAS/u);
  });

  await test('the answer prompt is told to cover every part the question asks, with the norms found for it', async () => {
    stubMemory();
    const d = deps({ answer: "Ish haqi kechiktirilsa kompensatsiya to'lanadi (Mehnat kodeksi, 333-modda). Hisoblash uchun to'lov sanasi kerak.", claimVerdict: () => 'supported' });
    let context = '';
    d.buildTopicPrompt = (topic, ctx) => { context = ctx; return `SYSTEM\n${ctx}`; };
    // fixtures shaped like Labour Code articles, not the official text
    const A333 = { id: 'mk-333', law_name: 'Mehnat kodeksi', article_numbers: ['333'], source_type: 'law_text', chunk_text: "333-modda. Ish haqini kechiktirgan har bir kun uchun ish beruvchi kompensatsiya to'laydi." };
    const A25 = { id: 'mk-25', law_name: 'Mehnat kodeksi', article_numbers: ['25'], source_type: 'law_text', chunk_text: "25-modda. Xodim mehnat huquqlarini sudda himoya qilishga haqli." };
    d.retrieveLegalContext = async (query) => {
      if (/to'lash muddatlari buzilganligi/u.test(query)) return { chunks: [A333] };
      return { context: 'kontekst', chunks: [A25] };
    };
    agent.initTelegramAgent(d);
    await agent.handleUserMessage({ chatId: 1, text: CALC_QUESTIONS[0] });
    assert.match(context, /JAVOB QAMROVI/u);
    assert.match(context, /kompensatsiya: kontekstdagi 333-modda normasini javobda bayon qiling/u);
  });

  await test('account actions are done by the bot itself, with no AI call and no quota; a legal question with the same words is not one (2026-10-20)', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    let r = await agent.handleUserMessage({ chatId: 1, text: "Tariflarni ko'rsat" });
    assert.strictEqual(r.action, 'tool_plans');
    assert.ok(/Silver/u.test(r.reply) && /tariff\.html/u.test(r.reply), r.reply);
    r = await agent.handleUserMessage({ chatId: 1, text: 'Nima qila olasan?' });
    assert.strictEqual(r.action, 'tool_commands');
    r = await agent.handleUserMessage({ chatId: 1, text: 'ilovani och' });
    assert.strictEqual(r.action, 'tool_open_app');
    assert.ok(/\/app\//u.test(r.reply));
    assert.deepStrictEqual([d.calls.answer, d.calls.intent, d.calls.quota], [0, 0, 0], 'no answer, no intent model, no quota');
    for (const q of ['Elektr tarifi oshdi, nima qilaman?', 'Bank kredit limitini kamaytirdi, qonuniymi?', 'Parolni unutdim']) {
      const det = agent.classifyDeterministicIntent(q);
      assert.ok(!det || det.intent !== 'hisob_amal', q);
    }
  });

  await test('the intent model may name an account action; an unknown action is answered as a question', async () => {
    let d = deps({ intent: { intent: 'hisob_amal', action: 'open_app', missing: [] } });
    agent.initTelegramAgent(d);
    let r = await agent.handleUserMessage({ chatId: 1, text: 'Menga JuristAI sahifasiga kirish manzilini yuborib yuboring iltimos' });
    assert.strictEqual(r.action, 'tool_open_app');
    assert.strictEqual(d.calls.answer, 0);
    d = deps({ intent: { intent: 'hisob_amal', action: 'grant_plan', missing: [] } });
    agent.initTelegramAgent(d);
    const i = await agent.classifyIntent('Shuni menga tekin qilib bering', []);
    assert.strictEqual(i.intent, 'huquqiy_savol', 'no such tool: never improvised');
    assert.strictEqual(i.action, null);
  });

  await test('account questions are routed to the registration bot', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'OTP kodim kelmadi, nima qilay?' });
    assert.strictEqual(r.action, 'account_help');
    assert.strictEqual(r.escalate, false);
    assert.ok(/@juristAI_registration_bot/.test(r.reply));
    assert.strictEqual(d.calls.answer, 0);
  });

  await test('"are you a lawyer" is product FAQ, not a sourced legal answer', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Siz yuristmasmisiz?' });
    assert.strictEqual(r.action, 'identity');
    assert.strictEqual(r.escalate, false);
    assert.ok(/inson yurist yoki advokat emasman/i.test(r.reply));
    assert.ok(!/📎\s*Manbalar:|lex\.uz/i.test(r.reply), 'identity reply must not contain legal citations');
    assert.strictEqual(d.calls.intent, 0, 'common identity question should not cost a classifier call');
    assert.strictEqual(d.calls.answer, 0, 'identity question must not enter RAG generation');
    assert.strictEqual(d.calls.quota, 0, 'identity question must not consume a legal answer');
  });

  await test('generic help asks only for the legal situation, not the country', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Menga yordam kerak' });
    assert.strictEqual(r.action, 'clarify');
    assert.ok(/Qanday huquqiy muammo/i.test(r.reply));
    assert.ok(!/davlat|hudud/i.test(r.reply), 'JuristAI already knows the governing country');
    assert.strictEqual(d.calls.intent, 0);
    assert.strictEqual(d.calls.quota, 0);
  });

  await test('a free-text document request starts deterministic paid-service intake', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: "Menga da'vo arizasi tayyorlab bering" });
    assert.strictEqual(r.action, 'document_intake_started');
    assert.strictEqual(r.escalate, false);
    assert.strictEqual(r.meta.conversationState, 'document_type');
    assert.ok(/AI loyiha/.test(r.reply) && /to'lov yo'q/.test(r.reply), 'both ways, the lawyer one free until agreed');
    assert.ok(!/\d[\d\s,.]*\s*(so['’]?m|UZS)/i.test(r.reply), 'agent must not invent a price');
    assert.strictEqual(d.calls.intent, 0, 'document keyword routing must not use AI');
  });

  await test('a legal case mentioning documents and a written fine stays in legal Q&A', async () => {
    stubMemory();
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: "GAI meni to'xtatib hujjatlarimni so'radi, men mygov mobil ilovasidan ID-kartamni ko'rsatsam tan olmadi va menga jarima yozib mashinamni stoyanka qildi. Shu to'g'rimi?",
    });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.meta.intent, 'huquqiy_savol');
    assert.strictEqual(d.calls.intent, 1, 'the legal facts must reach intent classification');
    assert.strictEqual(d.calls.answer, 1, 'the legal question must reach RAG answering');
  });

  await test('completed document intake creates a lawyer-approved paid service', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    dbState.state = 'document_details';
    dbState.context = { serviceSlug: 'claim', documentTypeLabel: "Da'vo arizasi", category: 'Odil sudlov', intakeAt: Date.now() };
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: "Qarz oluvchi olti oydan beri 20 million so'm qarzni qaytarmayapti, tilxat bor.",
    });
    assert.strictEqual(r.action, 'paid_service');
    assert.ok(/yuristga yuborildi/.test(r.reply) && /to'lov yo'q/.test(r.reply) && !/ruxsat berganidan keyin/.test(r.reply), 'does not contradict the AI draft offered next');
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(r.meta.serviceSlug, 'claim');
    assert.strictEqual(r.meta.category, 'Odil sudlov');
    assert.strictEqual(r.meta.requiresLawyerApproval, true);
    assert.strictEqual(d.calls.intent, 0, 'button-selected document intake must not use AI classification');
    stubMemory();
  });

  await test('a document order waits 30 minutes: a later message is a new one, not the order details (2026-10-22)', async () => {
    stubMemory();
    const d = deps();
    agent.initTelegramAgent(d);
    dbState.state = 'document_details';
    dbState.context = { serviceSlug: 'claim', documentTypeLabel: "Da'vo arizasi", intakeAt: Date.now() - 31 * 60000 };
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Pudratchi ishni bajarmadi, avansni qaytarmayapti' });
    assert.notStrictEqual(r.action, 'paid_service');
    assert.strictEqual(d.calls.intent, 1, 'classified like any new message');
    assert.ok(agent.docIntakeExpired({}), 'an order without its start time (from before this change) is not waited for');
    assert.ok(!agent.docIntakeExpired({ intakeAt: Date.now() - 29 * 60000 }));
    stubMemory();
  });

  await test('a generic attorney request starts intake instead of guessing matches', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Menga yurist kerak!' });
    assert.strictEqual(r.action, 'attorney_intake_started');
    assert.strictEqual(r.escalate, false);
    assert.strictEqual(r.meta.conversationState, 'attorney_field');
    assert.strictEqual(d.calls.attorneys, 0, 'directory must not be searched without criteria');
    assert.strictEqual(d.calls.intent, 0, 'obvious attorney request must not use AI classification');
    assert.ok(/yo'nalishi va hududni tanlash/i.test(r.reply));
    stubMemory();
  });

  await test('a completed attorney intake uses strict explicit criteria', async () => {
    const d = deps({ attorneys: [{
      id: 7,
      full_name: 'Aziza Karimova',
      license_number: 'LIC-7',
      license_status: 'active',
      region: 'Toshkent',
      practice_areas: [{ name_uz: 'Mehnat huquqi' }],
      match_reasons: ['soha mos keladi'],
      contact_ref: 'eadvokat:7',
      contact_phone: '+998 90 000-00-00',
      source_name: 'e-advokat.adliya.uz',
    }] });
    agent.initTelegramAgent(d);
    dbState.state = 'attorney_problem';
    dbState.context = {
      fieldCode: 'labor',
      fieldLabel: 'Mehnat huquqi',
      legalField: 'Fuqarolik va iqtisodiy sud ishlarini yuritish',
      category: 'Mehnat va aholining bandligi',
      strictField: true,
      region: 'Toshkent shahar',
      regionLabel: 'Toshkent shahri',
      strictRegion: true,
    };
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: 'Ish beruvchi meni noqonuniy bo\'shatdi, buyruq nusxasini bermadi va ishga tiklanmoqchiman.',
    });
    assert.strictEqual(r.action, 'attorney_matches');
    assert.strictEqual(r.escalate, false);
    assert.ok(/Aziza Karimova/.test(r.reply));
    assert.ok(/narxini belgilamaydi/.test(r.reply));
    assert.ok(!/\+998 90 000-00-00/.test(r.reply), 'phone must stay hidden before the user chooses');
    assert.ok(/raqamini yuboring/.test(r.reply), 'the consent step must be explicit');
    assert.deepStrictEqual(r.meta.attorneyIds, [7]);
    assert.deepStrictEqual(r.meta.attorneyRefs, ['eadvokat:7']);
    assert.strictEqual(r.meta.category, 'Mehnat va aholining bandligi');
    assert.strictEqual(d.calls.intent, 0, 'structured attorney intake must not use AI classification');
    assert.deepStrictEqual(d.calls.attorneyCriteria, {
      query: 'Ish beruvchi meni noqonuniy bo\'shatdi, buyruq nusxasini bermadi va ishga tiklanmoqchiman.',
      legalField: 'Fuqarolik va iqtisodiy sud ishlarini yuritish',
      legalSubfield: 'Mehnat huquqi',
      region: 'Toshkent shahar',
      strictField: true,
      strictRegion: true,
      limit: 3,
    });
    stubMemory();
  });

  await test('an incomplete attorney problem never searches the directory', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    dbState.state = 'attorney_problem';
    dbState.context = {
      fieldCode: 'criminal',
      fieldLabel: 'Jinoyat ishlari',
      legalField: "Ma'muriy va jinoiy sud ishlarini yuritish",
      strictField: true,
      region: 'Samarqand viloyati',
      regionLabel: 'Samarqand',
      strictRegion: true,
    };
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Advokat kerak' });
    assert.strictEqual(r.action, 'attorney_problem_required');
    assert.strictEqual(d.calls.attorneys, 0);
    assert.strictEqual(d.calls.intent, 0);
    stubMemory();
  });

  await test('the selected attorney phone is revealed only after an explicit numbered choice', async () => {
    dbState.state = 'awaiting_attorney_choice';
    dbState.context = {
      attorneyOptions: [{ index: 1, ref: 'eadvokat:7', name: 'Aziza Karimova', organization: 'Adolat' }],
    };
    const d = deps({ contact: {
      full_name: 'Aziza Karimova',
      organization_name: 'Adolat',
      contact_phone: '+998 90 000-00-00',
      source_name: 'e-advokat.adliya.uz',
    } });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: '1' });
    assert.strictEqual(r.action, 'attorney_contact_shared');
    assert.strictEqual(r.escalate, false);
    assert.ok(/\+998 90 000-00-00/.test(r.reply));
    assert.ok(/ma'lumotlaringiz.*yuborilmadi/.test(r.reply));
    assert.strictEqual(d.calls.contacts, 1);
    stubMemory();
  });

  await test('the advertised "qaysi biri mos?" phrase compares candidates instead of forcing a number', async () => {
    dbState.state = 'awaiting_attorney_choice';
    dbState.context = {
      criteria: { fieldLabel: 'Mehnat huquqi', regionLabel: 'Toshkent shahri' },
      attorneyOptions: [
        { index: 1, ref: 'eadvokat:7', name: 'Aziza Karimova', region: 'Toshkent shahar', reasons: ['soha mos keladi', 'hudud mos keladi'] },
        { index: 2, ref: 'eadvokat:8', name: 'Jasur Alimov', region: 'Toshkent shahar', reasons: ['soha mos keladi'] },
      ],
    };
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'qaysi biri mos?' });
    assert.strictEqual(r.action, 'attorney_compare');
    assert.ok(/xizmat sifatini kafolatlay olmayman/i.test(r.reply));
    assert.ok(/Aziza Karimova/.test(r.reply));
    assert.strictEqual(d.calls.contacts, 0, 'comparison is not consent to reveal a phone');
    assert.strictEqual(d.calls.intent, 0, 'choice-state messages must not use AI classification');
    stubMemory();
  });

  await test('no verified strict match creates a human follow-up request', async () => {
    const d = deps({ attorneys: [] });
    agent.initTelegramAgent(d);
    dbState.state = 'attorney_problem';
    dbState.context = {
      fieldCode: 'criminal',
      fieldLabel: 'Jinoyat ishlari',
      legalField: "Ma'muriy va jinoiy sud ishlarini yuritish",
      strictField: true,
      region: 'Namangan viloyati',
      regionLabel: 'Namangan',
      strictRegion: true,
    };
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: 'Tergovchi meni gumon qilinuvchi sifatida chaqirdi va himoyachi ishtiroki kerak.',
    });
    assert.strictEqual(r.action, 'attorney_request');
    assert.strictEqual(r.escalate, true);
    assert.ok(/Master Adminga yuborildi/.test(r.reply));
    assert.strictEqual(d.calls.attorneyCriteria.strictField, true);
    assert.strictEqual(d.calls.attorneyCriteria.strictRegion, true);
    stubMemory();
  });

  console.log('\ntelegram-agent — answering\n');

  await test('button-selected legal questions bypass intent classification', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    dbState.state = 'legal_question_intake';
    dbState.context = {};
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: 'Ish beruvchi meni ishdan bo\'shatdi, lekin buyruq nusxasini bermadi. Nima qilaman?',
    });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(d.calls.intent, 0, 'service menu already supplied the intent');
    assert.strictEqual(d.calls.answer, 1);
    stubMemory();
  });

  await test('generic legal-help wording clarifies without AI, sources, or quota use', async () => {
    stubMemory();
    const d = deps({ korpus: 'This verified answer must not be reached.' });
    agent.initTelegramAgent(d);
    dbState.state = 'legal_question_intake';
    dbState.context = {};
    const r = await agent.handleUserMessage({ chatId: 1, text: 'menga huquqiy yordam kerak' });
    assert.strictEqual(r.action, 'clarify');
    assert.ok(/nima sodir bo['’]ldi/i.test(r.reply));
    assert.ok(!/Manbalar|yuridik kuchga ega emas|bepul AI javob/i.test(r.reply));
    assert.strictEqual(d.calls.intent, 0, 'generic help needs no intent-model call');
    assert.strictEqual(d.calls.korpus, 0, 'generic help must not search the answer bank');
    assert.strictEqual(d.calls.answer, 0, 'generic help must not generate an answer');
    assert.strictEqual(d.calls.quota, 0, 'clarification must not consume an answer entitlement');
    stubMemory();
  });

  await test('a Russian question gets its system lines in Russian: disclaimer, preliminary note and Sinov balance (2026-10-13)', async () => {
    stubMemory();
    const d = deps({ answer: 'Согласно Трудовому кодексу, статья 100, работодатель обязан издать приказ.' });
    d.crossCheckLegalAnswer = async ({ answer }) => ({ answer, status: 'insufficient', checked: false });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Работодатель уволил меня без приказа. Что мне делать?' });
    assert.strictEqual(r.meta.lang, 'ru');
    assert.ok(/не имеет юридической силы/u.test(r.reply), r.reply);
    assert.ok(/Это предварительный ответ: для независимой проверки по тексту Lex\.uz не хватило данных/u.test(r.reply), r.reply);
    assert.ok(/Sinov: осталось 4 правовых вопроса/u.test(r.reply), r.reply);
    assert.ok(!/yuridik kuchga ega emas|Bu dastlabki javob|ta huquqiy savol qoldi/u.test(r.reply), 'no Uzbek system line');
    const src = require('fs').readFileSync(require('path').join(__dirname, '../src/bot/bot.js'), 'utf8');
    assert.ok(/Ваше обращение также передано юристу/u.test(src) && /agentResult\.meta\.lang === 'ru'/u.test(src), 'the lawyer-queue line follows the answer language');
    stubMemory();
  });

  await test('a clear legal question is answered with sources and a disclaimer', async () => {
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Ish beruvchi meni ishdan bo\'shatdi, buyruq bermadi. Nima qilishim kerak?' });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.escalate, false, 'a confident answer must not also queue a lawyer');
    assert.ok(/Mehnat kodeksi/.test(r.reply), 'sources missing');
    assert.ok(/lex\.uz/.test(r.reply), 'source link missing');
    assert.ok(/#:~:text=/.test(r.reply), 'source must deep-link to the cited provision');
    assert.ok(/yuridik kuchga ega emas/.test(r.reply), 'disclaimer missing');
    // tariffs v2: the one-time Sinov, no daily reset
    assert.ok(/Sinov: yana 4 ta huquqiy savol qoldi \(bir martalik, yangilanmaydi\)/u.test(r.reply), 'Sinov balance missing');
    assert.ok(!/Bugun|kuniga|00:00/u.test(r.reply), 'no daily allowance is promised');
    assert.strictEqual(r.meta.entitlementSource, 'tariff');
    assert.deepStrictEqual(
      r.meta.nextActions.map(action => action.kind),
      ['document', 'document', 'attorney'],
      'a completed answer must offer deterministic next steps'
    );
    assert.strictEqual(dbState.state, 'awaiting_next_action');
    assert.match(dbState.context.nextActionQuestion, /Ish beruvchi/u);
    assert.match(dbState.context.nextActionAnswer, /Mehnat kodeksi/u);
  });

  await test('a clarification answer retrieves the complete labor case with strict topic scope', async () => {
    stubMemory(1);
    dbState.state = 'clarifying';
    dbState.turns = [
      { role: 'user', text: "Meni ishdan bo'shatishdi va ikki oylik ish haqimni berishmadi. Mehnat shartnomam mavjud." },
      { role: 'ai', text: "Buyruq asosi, sana va to'lanmagan oylarni yozing." },
    ];
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: "Asossiz, 10-avgustda. Iyun va iyul uchun to'lashmadi. Xabarnoma berishmadi.",
    });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(d.calls.retrieval.topic, 'mehnat');
    assert.strictEqual(d.calls.retrieval.options.strictTopic, true);
    assert.match(d.calls.retrieval.query, /ishdan bo['’]shatishdi/i);
    assert.match(d.calls.retrieval.query, /iyun va iyul/i);
    stubMemory();
  });

  await test('a YPX officer question is routed to traffic law, not labor law', async () => {
    const d = deps({
      topic: 'mehnat', // A wrong model guess must not override explicit YPX facts.
      answer: "Yo'l-patrul xizmati xodimi to'xtatish sababini tushuntirishi kerak.",
      chunks: [{
        law_name: "VMQ-975 Yo'l-patrul xizmati nizomi",
        article_numbers: ['18'],
        source_url: 'https://lex.uz/uz/docs/-4089917',
        chunk_text: "18-band. Yo'l harakati qatnashchisi to'xtatish asosini tushuntirishni talab qilishga haqli.",
      }],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({
      chatId: 1,
      text: "Meni YPX xodimi to'xtatdi, sababini tushuntirmay mashinadan tush dedi va planshetdagi hujjatga qo'l qo'ymasam qamash bilan tahdid qildi. Bu to'g'rimi?",
    });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(d.calls.retrieval.topic, 'yol-harakati');
    assert.strictEqual(d.calls.retrieval.options.strictTopic, true);
    assert.notStrictEqual(d.calls.retrieval.topic, 'mehnat');
  });

  await test('Telegram uses inline named citations and no separate Manbalar footer', async () => {
    const d = deps({
      answer: 'Mehnat kodeksining 100-moddasiga ko\'ra ish beruvchi yozma buyruq berishi shart.',
      chunks: [
        { law_name: 'Mehnat kodeksi', article_numbers: ['100'], source_url: 'https://lex.uz/docs/1', chunk_text: '100-modda ...' },
        { law_name: "Ma'muriy sud ishlarini yuritish kodeksi", article_numbers: ['126'], source_url: 'https://lex.uz/docs/2', chunk_text: '126-modda ...' },
        { law_name: 'Fuqarolik kodeksi', article_numbers: ['382'], source_url: 'https://lex.uz/docs/3', chunk_text: '382-modda ...' },
      ],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: "Ish beruvchi meni ishdan bo'shatdi." });
    assert.doesNotMatch(r.reply, /Manbalar/);
    assert.match(r.reply, /\[\*\*Mehnat kodeksi, 100-modda\*\*\]\(https:\/\/lex\.uz/u);
    assert.doesNotMatch(r.reply, /Ma'muriy sud ishlarini yuritish kodeksi/);
    assert.doesNotMatch(r.reply, /Fuqarolik kodeksi/);
  });

  await test('non-labor legal fields use their classified topic and grounded sources', async () => {
    const d = deps({
      topic: 'oila',
      answer: '**Tahlil**\nOila kodeksi 96-moddasiga ko\'ra aliment undiriladi.\n\n**Xulosa**\nSudga murojaat qiling.',
      chunks: [
        { law_name: 'Oila kodeksi', article_numbers: ['96'], source_url: 'https://lex.uz/docs/3', chunk_text: '96-modda ...' },
      ],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Alimentni undirish tartibi qanday?' });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(d.calls.retrieval.topic, 'oila');
    assert.match(r.reply, /Oila kodeksi, 96-modda/);
  });

  await test('Telegram makes every grounded source in the answer clickable', async () => {
    const d = deps({
      topic: 'mamuriy',
      answer: [
        '**Huquqiy asos**',
        "MJTK 128-moddasi va Ma'muriy sud ishlarini yuritish kodeksi 126-moddasi mavjud.",
        '',
        '**Tahlil**',
        "Sizning jarima holatingizga Ma'muriy javobgarlik to'g'risidagi kodeks 128-moddasi qo'llanadi.",
        '',
        '**Xulosa**',
        'Jarima qarorini tekshiring.',
      ].join('\n'),
      chunks: [
        { law_name: "Ma'muriy javobgarlik to'g'risidagi kodeks", article_numbers: ['128'], source_url: 'https://lex.uz/docs/4', chunk_text: '128-modda ...' },
        { law_name: "Ma'muriy sud ishlarini yuritish kodeksi", article_numbers: ['126'], source_url: 'https://lex.uz/docs/5', chunk_text: '126-modda ...' },
      ],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: "Yo'l harakati jarimasiga qanday shikoyat qilaman?" });
    assert.match(r.reply, /\[\*\*Ma'muriy javobgarlik to'g'risidagi kodeks, 128-modda\*\*\]/u);
    assert.match(r.reply, /\[\*\*Ma'muriy sud ishlarini yuritish kodeksi, 126-modda\*\*\]/u);
  });

  await test('Telegram links every distinct article applied in Tahlil', async () => {
    const d = deps({
      topic: 'fuqarolik',
      answer: [
        '**Tahlil**',
        'Fuqarolik kodeksi 382-moddasi shartnomani o\'zgartirishga, Fuqarolik kodeksi 384-moddasi esa uning tartibiga qo\'llanadi.',
        '',
        '**Xulosa**',
        'Shartnomani yozma tartibda o\'zgartiring.',
      ].join('\n'),
      chunks: [
        { law_name: 'Fuqarolik kodeksi', article_numbers: ['382'], source_url: 'https://lex.uz/docs/6', chunk_text: '382-modda ...' },
        { law_name: 'Fuqarolik kodeksi', article_numbers: ['384'], source_url: 'https://lex.uz/docs/6', chunk_text: '384-modda ...' },
        { law_name: 'Iqtisodiy protsessual kodeksi', article_numbers: ['134'], source_url: 'https://lex.uz/docs/7', chunk_text: '134-modda ...' },
      ],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Shartnomani qanday o\'zgartirish mumkin?' });
    assert.match(r.reply, /Fuqarolik kodeksi, 382-modda/u);
    assert.match(r.reply, /Fuqarolik kodeksi, 384-modda/u);
    assert.doesNotMatch(r.reply, /Iqtisodiy protsessual kodeksi/u);
  });

  await test('a generated Telegram legal answer receives the independent Lex check', async () => {
    const d = deps({ crossCheck: true });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: "Ish beruvchi meni asossiz ishdan bo'shatdi." });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(d.calls.lexCrossCheck, 1);
    assert.strictEqual(r.meta.lexCrossCheck.status, 'pass');
    assert.strictEqual(r.meta.lexCrossCheck.checked, true);
  });

  await test('a used-up Sinov is blocked before retrieval or generation, with the way on and no auto-payment', async () => {
    const d = deps({ quota: { allowed: false, kind: 'trial', plan: 'sinov', used: 5, remaining: 0, limit: 5, paidCredits: 0 } });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat ta\'tili necha kun?' });
    assert.strictEqual(r.action, 'quota_exceeded');
    assert.match(r.reply, /Sinov tarifidagi bepul huquqiy savollaringiz tugadi \(Sinov bir martalik, yangilanmaydi\)/u);
    assert.match(r.reply, /tariff\.html/u);
    assert.match(r.reply, /Avtomatik to'lov olinmaydi/u);
    assert.ok(!/00:00|kuniga|Bugungi/u.test(r.reply), 'no daily reset is promised');
    assert.strictEqual(d.calls.answer, 0, 'quota must block answer generation');
    assert.strictEqual(d.calls.korpus, 0, 'quota must block paid/verified answer work');
  });

  // B1 (src/rag/free-daily.js): the free daily question, before the Sinov
  const FREE = (over = {}) => ({ allowed: true, reservationId: '00000000-0000-4000-8000-0000000000f1', source: 'tariff', kind: 'free_daily', dailyFree: true,
    plan: null, used: 1, limit: 1, remaining: 0, paidCredits: 0, oneTime: false, more: { trial: 3, oneTime: 0 }, ...over });

  await test('today\'s free question: the answer says it was the free one and what a second question today draws on', async () => {
    const d = deps({ quota: FREE() });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Ish beruvchi meni ishdan bo\'shatdi, buyruq bermadi. Nima qilishim kerak?' });
    assert.strictEqual(r.action, 'answered');
    assert.match(r.reply, /🎁 Bugungi bepul savolingiz ishlatildi \(kuniga 1 ta\)\. Ertaga yana beriladi\. Bugun yana so'rasangiz, Sinovdagi 3 ta savoldan ishlatiladi\./u);
    assert.ok(!/Sinov: yana|matn ko'rinishida/u.test(r.reply), 'not the Sinov line, and no voice note for a typed question');
    assert.deepStrictEqual([r.meta.dailyFree, r.meta.packOffer, r.meta.trialSpent, r.meta.entitlementSource], [true, false, false, 'tariff']);
    assert.strictEqual(r.meta.reservationId, FREE().reservationId, 'committed by the same job key after delivery');
  });

  await test('today\'s free question with nothing else left: the question pack is offered; a spoken question is told the answer is text', async () => {
    const d = deps({ quota: FREE({ more: { trial: 0, oneTime: 0 } }) });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Ish beruvchi meni ishdan bo\'shatdi, buyruq bermadi. Nima qilishim kerak?', voice: true });
    assert.strictEqual(r.action, 'answered');
    assert.match(r.reply, /Bugun yana kerak bo'lsa: 5 ta savol paketi \(pastdagi tugma\) yoki tarif: \S+tariff\.html Bepul savolga javob matn ko'rinishida keladi\./u);
    assert.deepStrictEqual([r.meta.dailyFree, r.meta.packOffer], [true, true]);
    // bought questions come before the pack offer
    const d2 = deps({ quota: FREE({ more: { trial: 0, oneTime: 4 } }) });
    agent.initTelegramAgent(d2);
    const r2 = await agent.handleUserMessage({ chatId: 1, text: 'Ish beruvchi meni ishdan bo\'shatdi, buyruq bermadi. Nima qilishim kerak?' });
    assert.match(r2.reply, /sotib olingan paketdan \(4 ta\) ishlatiladi/u);
    assert.strictEqual(r2.meta.packOffer, false);
  });

  await test('nothing left today: the refusal opens with why there is no free question (used today, not a channel member, a monthly cap)', async () => {
    const ask = async (freeDaily) => {
      const d = deps({ quota: { allowed: false, kind: 'trial', plan: 'sinov', used: 5, remaining: 0, limit: 5, paidCredits: 0, freeDaily } });
      agent.initTelegramAgent(d);
      const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat ta\'tili necha kun?' });
      assert.strictEqual(r.action, 'quota_exceeded');
      assert.strictEqual(d.calls.answer, 0);
      return r;
    };
    const used = await ask({ reason: 'used_today', channel: '@kanal' });
    assert.match(used.reply, /^🎁 Bugungi bepul savolingiz ishlatilgan; ertaga yana 1 ta beriladi\.\n\nSinov tarifidagi bepul huquqiy savollaringiz tugadi/u);
    assert.deepStrictEqual(used.meta.freeDaily, { reason: 'used_today' });
    const out = await ask({ reason: 'not_member', channel: '@kanal' });
    assert.match(out.reply, /^🎁 Har kuni 1 ta bepul savol olish uchun kanalimizga obuna bo'ling: @kanal\./u);
    assert.deepStrictEqual(out.meta.freeDaily, { reason: 'not_member' });
    const cap = await ask({ reason: 'user_cap', channel: '@kanal', resetAt: '2026-12-31T19:00:00.000Z' });
    assert.match(cap.reply, /^🎁 Bu oygi bepul savollar chegarasiga yetdingiz; 01\.01\.2027 dan yana beriladi\./u);
    // switched off, or a reason that is not the person's concern: the message is the old one
    const off = await ask({ reason: 'off' });
    assert.match(off.reply, /^Sinov tarifidagi bepul huquqiy savollaringiz tugadi/u);
    const plain = await ask(undefined);
    assert.match(plain.reply, /^Sinov tarifidagi bepul huquqiy savollaringiz tugadi/u);
    assert.strictEqual(plain.meta.freeDaily, null);
  });

  await test('a paid plan that is used up says when the period ends; it does not renew by itself', async () => {
    const d = deps({ quota: { allowed: false, kind: 'paid', plan: 'silver', used: 150, remaining: 0, limit: 150, endsAt: '2026-11-03T05:00:00Z', paidCredits: 0 } });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat ta\'tili necha kun?' });
    assert.strictEqual(r.action, 'quota_exceeded');
    assert.match(r.reply, /huquqiy chat limiti tugadi \(150\/150\)/u);
    assert.match(r.reply, /03\.11\.2026 da tugaydi; yangi davr to'lov bilan boshlanadi — avtomatik to'lov olinmaydi/u);
  });

  await test('an in-flight answer never shows the used-free-answer payment prompt', async () => {
    const d = deps({ quota: { allowed: false, pending: true, used: 1, remaining: 2, limit: 3, paidCredits: 0 } });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat ta\'tili necha kun?' });
    assert.strictEqual(r.action, 'answer_pending');
    assert.match(r.reply, /javob hali tayyorlanmoqda/i);
    assert.doesNotMatch(r.reply, /bepul AI huquqiy javobingizdan foydalandingiz/i);
    assert.strictEqual(d.calls.answer, 0, 'a duplicate in-flight request must not start another answer');
  });

  await test('an exhausted user is blocked before model-based intent classification', async () => {
    stubMemory();
    dbState.aiAnswers = 3;
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Ishdagi murakkab vaziyat bo\'yicha nima qilaman?' });
    assert.strictEqual(r.action, 'quota_exceeded');
    assert.strictEqual(d.calls.intent, 0, 'no token may be spent before payment');
    assert.strictEqual(d.calls.answer, 0);
    stubMemory();
  });

  await test('an exhausted user can still greet without any model or credit', async () => {
    stubMemory();
    dbState.aiAnswers = 3;
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Assalomu alaykum', firstName: 'Malika' });
    assert.strictEqual(r.action, 'greeting');
    assert.strictEqual(d.calls.intent, 0);
    assert.strictEqual(d.calls.answer, 0);
    assert.strictEqual(dbState.aiAnswers, 3);
    stubMemory();
  });

  await test('Hermes shadow never spends tokens on deterministic greetings', async () => {
    stubMemory();
    const d = deps({ shadow: true });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Assalomu alaykum', firstName: 'Malika' });
    assert.strictEqual(r.action, 'greeting');
    await new Promise(resolve => setImmediate(resolve));
    assert.strictEqual(d.calls.shadow, 0);
  });

  await test('Stars credits bought earlier stay usable: one at a time, released on failure', async () => {
    // tariffs v2 retired the daily free answers; the Stars wallet is a
    // separate balance used when the tariff allowance is spent
    const economy = require('../src/services/telegram-economy');
    stubMemory();
    dbState.paidCredits = 2;
    const first = await economy.claimAnswerEntitlement(77, 0);
    const second = await economy.claimAnswerEntitlement(77, 0);
    assert.strictEqual(first.allowed, true);
    assert.strictEqual(first.source, 'paid');
    assert.strictEqual(second.allowed, false);
    // the refund itself is covered by tests/telegram-economy.test.js
    await economy.releaseAnswerEntitlement(77, first);
    const retry = await economy.claimAnswerEntitlement(77, 0);
    assert.strictEqual(retry.allowed, true, 'a failed answer reservation must be reusable');
    dbState.paidCredits = 0;
    stubMemory();
  });

  await test('a lawyer-verified corpus answer is preferred over generation', async () => {
    const d = deps({
      korpus: "Mehnat kodeksi, 100-moddasiga ko'ra yurist tomonidan tasdiqlangan javob berildi.",
      chunks: [{
        law_name: 'Mehnat kodeksi',
        document_number: "O'RQ-798",
        article_numbers: ['100'],
        source_url: 'https://lex.uz/docs/-6257288',
        chunk_text: '100-modda. Tasdiqlangan norma.',
      }],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomasi qanday bekor qilinadi?' });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.meta.path, 'qa-korpus');
    assert.ok(r.meta.reservationId, 'delivery must receive the reservation ID to finalize later');
    assert.strictEqual(d.calls.answer, 0, 'must not pay for generation when a verified answer exists');
  });

  await test('qa-korpus: a context match (or a verbatim hit the gates refuse, or no gate) is grounding only, named as a similar question\'s answer - never sent as is', async () => {
    const verified = "Mehnat kodeksi, 100-moddasiga ko'ra yurist tomonidan tasdiqlangan javob berildi.";
    const chunks = [{ law_name: 'Mehnat kodeksi', document_number: "O'RQ-798", article_numbers: ['100'], source_url: 'https://lex.uz/docs/-6257288', chunk_text: '100-modda. Tasdiqlangan norma.' }];
    for (const [why, extra] of [
      ['context match', { korpusMatch: 'context' }],
      ['the gates refuse it', { korpusGate: () => false }],
      ['no gate injected', { korpusGate: null }],
    ]) {
      const d = deps({ korpus: verified, chunks, korpusQuestion: 'Mehnat shartnomasi ish beruvchi tashabbusi bilan bekor qilinadimi?', ...extra });
      agent.initTelegramAgent(d);
      const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomasi qanday bekor qilinadi?' });
      assert.notStrictEqual(r.meta && r.meta.path, 'qa-korpus', why);
      assert.strictEqual(d.calls.answer >= 1, true, `${why}: generated`);
      assert.ok(/O'XSHASH SAVOL VA JAVOB DATA/u.test(d.calls.lastSystem) && d.calls.lastSystem.includes(verified) && d.calls.lastSystem.includes('ish beruvchi tashabbusi'), `${why}: grounding with the similar question`);
      stubMemory();
    }
  });

  await test('qa-korpus: the gate gets the asker\'s question and the stored question and answer', async () => {
    const seen = [];
    const d = deps({ korpus: "Mehnat kodeksi, 100-moddasiga ko'ra yurist tomonidan tasdiqlangan javob berildi.", korpusGate: (q, hit) => { seen.push([q, hit.question, hit.answer.slice(0, 13)]); return true; },
      chunks: [{ law_name: 'Mehnat kodeksi', document_number: "O'RQ-798", article_numbers: ['100'], source_url: 'https://lex.uz/docs/-6257288', chunk_text: '100-modda.' }] });
    agent.initTelegramAgent(d);
    await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomasi qanday bekor qilinadi?' });
    assert.deepStrictEqual(seen, [['Mehnat shartnomasi qanday bekor qilinadi?', 'Mehnat shartnomasi qanday bekor qilinadi?', 'Mehnat kodeks']]);
    stubMemory();
  });

  await test('a legacy lawyer answer without canonical Lex citations is regenerated under the current contract', async () => {
    const d = deps({
      korpus: "Noma'lum qaror (PQ-999999) asosida eski tasdiqlangan javob.",
      answer: [
        '**Huquqiy asos**',
        "Mehnat kodeksi 100-moddasiga ko'ra mehnat shartnomasi qonuniy tartibda bekor qilinadi.",
        '**Tahlil**',
        "Mehnat kodeksi 100-moddasi foydalanuvchi holatiga tatbiq etiladi.",
        '**Xulosa**',
        "Buyruq nusxasini oling.",
      ].join('\n\n'),
      chunks: [{
        law_name: 'Mehnat kodeksi',
        document_number: "O'RQ-798",
        article_numbers: ['100'],
        source_url: 'https://lex.uz/docs/-6257288',
        chunk_text: '100-modda. Tasdiqlangan norma.',
      }],
    });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomasi qanday bekor qilinadi?' });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.meta.path, 'rag');
    assert.strictEqual(d.calls.answer, 1, 'legacy content must be grounding, not a verbatim bypass');
    // A code is cited without the adopting law's number (owner, 2026-10-01).
    assert.match(r.reply, /\[\*\*Mehnat kodeksi, 100-modda/u);
    assert.match(r.reply, /https:\/\/lex\.uz\/docs\/-6257288/u);
  });

  console.log('\ntelegram-agent — the confidence gate\n');

  await test('nothing retrieved, an article not in context => that basis is withheld, the husk is not sent', async () => {
    // 2026-10-04: an article is only applied when its text is in the context
    const d = deps({ chunks: [] });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Bu holatda qanday javobgarlik bor?' });
    assert.strictEqual(r.action, 'escalate');
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(r.meta.creditReleased, true);
    assert.ok(!/100-modda/u.test(r.reply), r.reply);
  });

  await test('nothing retrieved => answer is sent but flagged and escalated', async () => {
    const d = deps({ chunks: [], answer: "Bu holatda javobgarlik turi vaziyat tafsilotlariga bog'liq. Aniq baho uchun shartnoma va yozishmalarni yuristga ko'rsating." });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Bu holatda qanday javobgarlik bor?' });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.escalate, true, 'ungrounded answer must reach a human');
    assert.ok(/dastlabki javob/.test(r.reply), 'user must be told the answer is preliminary');
  });

  await test('an unverifiable citation downgrades confidence', async () => {
    const d = deps({ unverified: ['512'] });
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Shartnoma buzilsa nima bo\'ladi?' });
    assert.strictEqual(r.meta.confidence, 'low');
    assert.strictEqual(r.escalate, true);
  });

  // 2026-10-03: a wrong deadline was sent with only a banner on it.
  const WAGE_Q = "MChJ xodimiman, ish beruvchi ikki oylik ish haqimni to'lamadi. Undirish uchun nima qilay, muddat qanday?";
  // fixtures shaped like the Labour Code articles, not the official text
  const MK560 = { law_name: 'Mehnat kodeksi', article_numbers: ['560'], source_type: 'law_text', source_url: 'https://lex.uz/docs/-6257288', chunk_text: "560-modda. Boshqa mehnat nizolari bo'yicha xodim olti oy ichida murojaat qiladi. Xodim ish beruvchiga yetkazgan moddiy zarar bo'yicha ish beruvchi bir yil ichida murojaat qiladi." };
  const MK25 = { law_name: 'Mehnat kodeksi', article_numbers: ['25'], source_type: 'law_text', source_url: 'https://lex.uz/docs/-6257288', chunk_text: "25-modda. Xodim mehnat huquqlarini sudda himoya qilishga haqli. Ish beruvchiga yozma talab yuborish, mehnat inspeksiyasiga va sudga murojaat qilish mumkin." };

  await test('a citation checker that throws is not "verified": the answer is low confidence and escalated', async () => {
    const d = deps({ verifyCitationsThrows: true });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Shartnoma buzilsa nima bo\'ladi?' });
    assert.strictEqual(r.meta.confidence, 'low');
    assert.strictEqual(r.meta.citationCheck, 'error');
    assert.strictEqual(r.escalate, true);
  });

  await test('an unsupported deadline is not sent; the supported part is, and the gap is named', async () => {
    const answer = "Avval ish beruvchiga yozma talab yuboring va mehnat inspeksiyasiga murojaat qiling (Mehnat kodeksi, 25-modda). Sudga murojaat qilish muddati odatda bir yil. Ish haqi qarzini undirish uchun tuman sudiga da'vo arizasi beriladi, unga mehnat shartnomasi va ish haqi hisob-kitobi ilova qilinadi.";
    const d = deps({ answer, chunks: [MK25], claimVerdict: () => 'supported' });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: WAGE_Q });
    assert.strictEqual(r.action, 'answered');
    assert.ok(!/bir yil/u.test(r.reply), r.reply);
    assert.match(r.reply, /Manbada tasdiqlanmadi: murojaat muddati/u);
    assert.match(r.reply, /yozma talab/u, 'the supported advice is still given');
    assert.strictEqual(r.meta.claimGuard.status, 'partial');
    assert.strictEqual(r.meta.confidence, 'low');
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(d.calls.release, 0, 'a real (partial) answer uses the credit');
  });

  await test('the wage deadline backed by article 560 is sent as is', async () => {
    const answer = "Ish haqi bo'yicha nizo uchun sudga olti oy ichida murojaat qilasiz (Mehnat kodeksi, 560-modda). Da'vo arizasiga mehnat shartnomasi va ish haqi hisob-kitobini ilova qiling.";
    const d = deps({ answer, chunks: [MK560], claimVerdict: (t) => (/olti oy/u.test(t) ? 'supported' : 'not_found') });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: WAGE_Q });
    assert.strictEqual(r.meta.claimGuard.status, 'verified');
    assert.match(r.reply, /olti oy/u);
  });

  await test('when the claim verifier fails and nothing verified is left: no answer, credit returned, a lawyer takes it', async () => {
    const answer = "Muddat bir yil (560-modda).";
    const d = deps({ answer, chunks: [MK560], claimVerifierError: 'timeout' });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: WAGE_Q });
    assert.strictEqual(r.action, 'escalate');
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(d.calls.release, 1, 'the answer credit is released');
    assert.ok(!/bir yil/u.test(r.reply), r.reply);
    assert.match(r.reply, /kreditingiz hisobdan yechilmadi/u);
    assert.strictEqual(r.meta.claimGuard.status, 'unverified');
  });

  // 2026-10-04 retest: 560 and 333 never reached the context; 511 was cited
  // for an LLC employee and passed with citationCheck=ok; "Xulosa" was empty.
  const MK333 = { id: 'mk-333', law_name: 'Mehnat kodeksi', article_numbers: ['333'], source_type: 'law_text', source_url: 'https://lex.uz/docs/-6257288', chunk_text: "333-modda. Ish haqini kechiktirgan har bir kun uchun ish beruvchi Markaziy bankning asosiy stavkasidan kelib chiqib kompensatsiya to'laydi." };
  const MK511 = { id: 'mk-511', law_name: 'Mehnat kodeksi', article_numbers: ['511'], source_type: 'law_text', source_url: 'https://lex.uz/docs/-6257288', chunk_text: "511-modda. Yakka tartibdagi tadbirkor bo'lgan ish beruvchi bilan tuzilgan mehnat shartnomasini bekor qilish." };

  await test('each part of the question is retrieved on its own, and its norms reach the answer prompt', async () => {
    const d = deps({ answer: "Ish beruvchiga yozma talab yuboring va mehnat inspeksiyasiga murojaat qiling (25-modda).", claimVerdict: () => 'supported' });
    const queries = [];
    d.retrieveLegalContext = async (query, topic, language, options = {}) => {
      queries.push({ query, options });
      if (/murojaat qilish muddatlari/u.test(query)) return { chunks: [{ ...MK560, id: 'mk-560' }] };
      if (/to'lash muddatlari buzilganligi/u.test(query)) return { chunks: [MK333] };
      return { context: 'kontekst', chunks: [{ ...MK25, id: 'mk-25' }] };
    };
    let prompt = '';
    d.buildTopicPrompt = (topic, context) => { prompt = context; return `SYSTEM\n${context}`; };
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: WAGE_Q });
    assert.ok(queries.length >= 3, `${queries.length} searches`);
    assert.ok(queries.slice(1).every(q => q.options.noWebFallback && q.options.queryRewrite === false), 'aspect searches are light');
    assert.match(prompt, /560-modda/u);
    assert.match(prompt, /333-modda/u);
    assert.ok(r.meta.aspects.deadline.includes('560'));
  });

  await test('an article about a different employer is withheld; citationCheck is not the semantic check', async () => {
    const answer = "Ish haqi to'lanmasa shartnomani bekor qilishingiz mumkin (Mehnat kodeksi, 511-modda). Avval ish beruvchiga yozma talab yuboring va mehnat inspeksiyasiga murojaat qiling (Mehnat kodeksi, 25-modda). Talabda qarz summasi va to'lanmagan oylarni ko'rsating, nusxasini o'zingizda saqlang.";
    const d = deps({ answer, chunks: [MK25, MK511], claimVerdict: (t) => (/511/u.test(t) ? 'contradicted' : 'supported') });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: WAGE_Q });
    assert.ok(!/511/u.test(r.reply), r.reply);
    assert.match(r.reply, /yozma talab/u);
    assert.strictEqual(r.meta.citationCheck, 'ok', 'the format check passes');
    assert.strictEqual(r.meta.semanticCheck, 'partial', 'the content check does not');
    assert.strictEqual(r.meta.confidence, 'low');
  });

  await test('a cut-off answer with an empty "Xulosa" is repaired and marked low confidence', async () => {
    const answer = "Huquqiy asos: ish beruvchiga yozma talab yuboring (Mehnat kodeksi, 25-modda).\n\nXulosa:";
    const d = deps({ answer, chunks: [MK25], claimVerdict: () => 'supported' });
    const answerAI = d.callAI;
    d.callAI = async (messages, options) => { const out = await answerAI(messages, options); return options.endpoint === '/tg-agent/answer' ? { ...out, truncated: true } : out; };
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: WAGE_Q });
    assert.ok(!/Xulosa:/u.test(r.reply), r.reply);
    assert.match(r.reply, /Javob uzilib qoldi/u);
    assert.strictEqual(r.meta.claimGuard.truncated, true);
    assert.strictEqual(r.meta.confidence, 'low');
  });

  // Telegram test account (src/bot/test-account.js): no daily limit or
  // credit for it alone; checks, one-answer-at-a-time and its budget stay.
  const TEST_ACCOUNT = (over = {}) => ({ userId: '7001', adminId: 42, since: '2026-10-04T00:00:00Z', until: '2026-10-06T00:00:00Z', budgetUsd: 5, unknownCallUsd: 0.05, spend: { knownUsd: 0.1, unknownCalls: 0, assumedUnknownUsd: 0, committedUsd: 0.1, exhausted: false, strict: true }, exhausted: false, ...over });

  await test('test account: answered past the daily limit, no free answer or credit taken, checks still run', async () => {
    stubMemory();
    dbState.aiAnswers = 3; // the daily free answers are used up
    dbState.paidCredits = 0;
    const d = deps({ answer: "Ish beruvchiga yozma talab yuboring va mehnat inspeksiyasiga murojaat qiling (Mehnat kodeksi, 100-modda). Talabda qarz summasi va to'lanmagan oylarni ko'rsating.", claimVerdict: () => 'supported' });
    delete d.claimDailyAnswer;
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 7001, text: 'Ishdagi murakkab vaziyat bo\'yicha nima qilaman?', testAccount: TEST_ACCOUNT() });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.meta.entitlementSource, 'test');
    assert.strictEqual(d.calls.quota, 0, 'the free/paid entitlement is not touched');
    assert.strictEqual(dbState.aiAnswers, 3);
    assert.match(r.reply, /🧪 Test rejimi/u);
    assert.ok(d.calls.claimCheck >= 1, 'the legal claim check still runs');
    assert.ok(r.meta.semanticCheck, 'the semantic verdict is still recorded');
    dbState.paidCredits = 0;
  });

  await test('test account: still one answer at a time', async () => {
    stubMemory();
    dbState.reservations.set('busy', { id: 'busy', chatId: '7001', source: 'test', status: 'pending' });
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 7001, text: 'Ishdagi murakkab vaziyat bo\'yicha nima qilaman?', testAccount: TEST_ACCOUNT() });
    assert.strictEqual(r.action, 'answer_pending');
    assert.strictEqual(d.calls.answer, 0);
    assert.strictEqual(d.calls.intent, 0, 'no intent call while an answer is in flight');
  });

  await test('test account: a spent budget stops every new AI call', async () => {
    stubMemory();
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 7001, text: 'Ishdagi murakkab vaziyat bo\'yicha nima qilaman?', testAccount: TEST_ACCOUNT({ exhausted: true }) });
    assert.strictEqual(r.action, 'test_budget_exhausted');
    assert.strictEqual(d.calls.intent + d.calls.answer, 0);
    assert.match(r.reply, /budjeti \(\$5\) tugadi/u);
  });

  await test('everyone else keeps the daily limit', async () => {
    stubMemory();
    dbState.aiAnswers = 3;
    const d = deps();
    agent.initTelegramAgent(d);
    const r = await agent.handleUserMessage({ chatId: 7002, text: 'Ishdagi murakkab vaziyat bo\'yicha nima qilaman?' });
    assert.strictEqual(r.action, 'quota_exceeded');
    assert.strictEqual(d.calls.answer, 0);
  });

  console.log('\ntelegram-agent — clarification\n');

  await test('a vague question gets ONE targeted follow-up, not an answer', async () => {
    const d = deps({ intent: { intent: 'noaniq', missing: ['Shartnoma turi qanday?', 'Qachon imzolangan?'] } });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Bu masala bo\'yicha aniq yo\'l ko\'rsating' });
    assert.strictEqual(r.action, 'clarify');
    assert.strictEqual(r.escalate, false);
    assert.ok(/Shartnoma turi/.test(r.reply));
    assert.strictEqual(d.calls.answer, 0);
  });

  await test('clarification never loops forever — it answers after the cap', async () => {
    // The failure mode this prevents: a user who cannot phrase the missing
    // fact gets asked the same thing until they leave.
    const d = deps({ intent: { intent: 'noaniq', missing: ['Qaysi hujjat?'] } });
    agent.initTelegramAgent(d);
    stubMemory(2); // already at MAX_CLARIFY
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Bilmayman' });
    assert.strictEqual(r.action, 'answered', 'must answer with best effort after the cap');
    assert.strictEqual(d.calls.answer, 1);
  });

  console.log('\ntelegram-agent — failure handling\n');

  await test('an uninitialized agent hands the request to the human queue', async () => {
    agent.initTelegramAgent(null);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Savolim bor' });
    assert.strictEqual(r.handled, false);
    assert.strictEqual(r.escalate, true, 'unhandled must never mean the user is ignored');
  });

  await test('a model failure during generation falls back to the human queue', async () => {
    const d = deps();
    d.callAI = async () => { throw new Error('upstream 500'); };
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Ishdan bo\'shatish tartibi qanday?' });
    assert.strictEqual(r.handled, false);
    assert.strictEqual(r.escalate, true);
    assert.strictEqual(d.calls.release, 1, 'failed generation must refund the answer entitlement');
  });

  await test('an intent-classifier failure still answers rather than stalling', async () => {
    const d = deps();
    d.callCheapAI = async () => { throw new Error('classifier down'); };
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomasi haqida savol' });
    assert.strictEqual(r.action, 'answered');
  });

  await test('a failing Hermes shadow cannot change or delay a production legal answer', async () => {
    const d = deps({ shadow: true, shadowError: true });
    agent.initTelegramAgent(d);
    stubMemory(0);
    const r = await agent.handleUserMessage({ chatId: 1, text: 'Mehnat shartnomasini bekor qilish tartibi qanday?' });
    assert.strictEqual(r.action, 'answered');
    assert.strictEqual(r.handled, true);
    await new Promise(resolve => setImmediate(resolve));
    assert.strictEqual(d.calls.shadow, 1);
    assert.strictEqual(d.calls.shadowPayload.productionResult.action, 'answered');
  });

  console.log('\ntelegram-agent — Telegram limits\n');

  await test('a long answer is split on paragraph breaks, not mid-word', async () => {
    const para = 'Bu juda uzun huquqiy javob matni. '.repeat(200);
    const parts = agent.splitForTelegram(para + '\n\n' + para, 3900);
    assert.ok(parts.length > 1, 'should split');
    for (const p of parts) assert.ok(p.length <= 3900, `part too long: ${p.length}`);
    assert.ok(!/\S$/.test(parts[0]) || !parts[0].endsWith('matn'), 'should not cut mid-word');
  });

  await test('a short answer is not split', async () => {
    assert.deepStrictEqual(agent.splitForTelegram('qisqa javob'), ['qisqa javob']);
  });

  await test('service menu exposes the three supported request types', async () => {
    const callbacks = intakeMenus.serviceKeyboard().inline_keyboard.flat().map(button => button.callback_data);
    assert.deepStrictEqual(callbacks, ['svc_legal', 'svc_attorney', 'svc_document']);
  });

  await test('attorney menu callbacks preserve the case while users choose field and any region', async () => {
    const field = intakeMenus.resolveIntakeCallback('atf_labor', { caseSummary: 'Oldingi huquqiy savol' });
    assert.strictEqual(field.state, 'attorney_region');
    assert.strictEqual(field.context.fieldLabel, 'Mehnat huquqi');
    assert.strictEqual(field.context.category, 'Mehnat va aholining bandligi');
    assert.strictEqual(field.context.strictField, true);
    assert.strictEqual(field.context.caseSummary, 'Oldingi huquqiy savol');

    const region = intakeMenus.resolveIntakeCallback('atr_tashkent_city', field.context);
    assert.strictEqual(region.state, 'attorney_problem');
    assert.strictEqual(region.context.region, 'Toshkent shahar');
    assert.strictEqual(region.context.strictRegion, true);
    assert.ok(/oldingi savolingizdan olindi/i.test(region.message));

    const nationwide = intakeMenus.resolveIntakeCallback('atr_any', field.context);
    assert.strictEqual(nationwide.context.region, '');
    assert.strictEqual(nationwide.context.strictRegion, false);
    assert.strictEqual(nationwide.context.regionLabel, 'Barcha hududlar');
  });

  await test('document menu records the selected paid service without AI', async () => {
    const action = intakeMenus.resolveIntakeCallback('doc_claim', {});
    assert.strictEqual(action.state, 'document_details');
    assert.strictEqual(action.context.serviceSlug, 'claim');
    assert.strictEqual(action.context.category, 'Odil sudlov');
    assert.ok(/AI loyiha/i.test(action.message) && /to'lov yo'q/i.test(action.message));
    assert.deepStrictEqual(action.replyMarkup.inline_keyboard[0][0], { text: '❌ Bekor qilish', callback_data: 'docin_cancel' }, 'a way out to ask a question instead');
  });

  await test('/start reset clears a stale attorney-choice state', async () => {
    dbState.state = 'awaiting_attorney_choice';
    dbState.context = { attorneyOptions: [{ attorney_ref: 'eadvokat:1' }] };
    dbState.turns = [{ role: 'user', text: 'Menga advokat kerak' }];
    dbState.clarifyCount = 2;

    await agent.resetConversation(1);

    assert.strictEqual(dbState.state, 'idle');
    assert.deepStrictEqual(dbState.context, {});
    assert.deepStrictEqual(dbState.turns, []);
    assert.strictEqual(dbState.clarifyCount, 0);
  });

  await test('/start explains AI identity, the free answer and unlimited non-token conversation', async () => {
    const botSource = fs.readFileSync(path.join(__dirname, '../src/bot/bot.js'), 'utf8');
    assert.ok(/Men inson yurist emasman/.test(botSource));
    // tariffs v2: the onboarding text comes from the plan catalogue
    assert.ok(/tariffTexts\.START_LIMIT_TEXT\(\)/.test(botSource));
    assert.ok(!/Har kuni \$\{|AGENT_FREE_AI_LIMIT/.test(botSource), 'no daily free allowance is promised');
    const texts = require('../src/bot/tariff-texts');
    assert.match(texts.START_LIMIT_TEXT(), /Sinov tarifida 5 ta huquqiy savol, 1 ta hujjat tahlili va 1 ta yuridik xulosa bepul — bir marta beriladi va yangilanmaydi/u);
    assert.match(texts.START_LIMIT_TEXT(), /avtomatik to'lov olinmaydi/u);
    assert.ok(/callback_data: 'bot_stats'/.test(botSource), 'public anonymous user statistics must be available');
    assert.ok(/bot\.on\('pre_checkout_query'/.test(botSource), 'Telegram Stars checkout must be verified');
    assert.ok(/telegram_payment_charge_id/.test(botSource), 'successful payments must store Telegram receipt IDs');
    assert.ok(/setMyCommands\(\[/.test(botSource), 'payment support, terms and statistics must be discoverable');
    assert.ok(/if \(agentReplyDelivered\)[\s\S]*finalizeDailyAiAnswer[\s\S]*else[\s\S]*releaseDailyAiAnswer/.test(botSource), 'answers must finalize after delivery and refund when delivery fails');
    assert.ok(/reservationId: agentResult\.meta && agentResult\.meta\.reservationId/.test(botSource), 'delivery accounting must use the exact reservation ID');
    assert.ok(/const PAID_ANSWER_STARS[^\n]*\|\| '1'/.test(botSource), 'the cheapest invoice must be one Telegram Star');
    assert.ok(/const PAID_ANSWER_CREDITS[^\n]*\|\| '4'/.test(botSource), 'one Star must grant four cost-recovery answer credits');
    assert.ok(/await telegramAgent\.resetConversation\(chatId\)/.test(botSource), 'bare /start must clear stale agent state');
    assert.ok(/reply_markup: startKeyboard\(false\)/.test(botSource), 'bare /start must show the deterministic service menu');
    assert.ok(/categoryFromAgentMeta\(agentMeta\)/.test(botSource), 'guided intake category must reach the Master Admin queue without another classifier');
    assert.ok(/'identity', 'answer_pending', 'quota_exceeded', 'quota_unavailable'/.test(botSource), 'non-legal guardrail replies must not create queue rows');
  });

  // ── Agent tasks in the bot (2026-10-28, PR-F, src/bot/agent-runs.js) ──
  {
    const plannerRoutes = require('../src/agents/planner-routes');
    const original = plannerRoutes.plannerService;
    const calls = [];
    plannerRoutes.plannerService = () => ({
      plan: async (o) => { calls.push(['plan', o]); return { runId: 'run-1', plan: { goal: 'g', nodes: [{ label: 'Qonunchilikni qidirish (lex.uz)', args: { query: 'avans' } }] }, price: { chat: 1 }, matterTitle: null }; },
      answer: async (runId, adminId, text) => { calls.push(['answer', runId, adminId, text]); return { status: 'queued' }; },
      cancel: async (runId, adminId) => { calls.push(['cancel', runId, adminId]); return { status: 'cancelled' }; },
    });
    try {
      await test('"agent: …" with no linked account: told how to link, nothing planned', async () => {
        stubMemory(); dbState.linked = null; calls.length = 0;
        const d = deps(); agent.initTelegramAgent(d);
        const r = await agent.handleUserMessage({ chatId: 77, text: 'agent: Pudratchi avansni qaytarmayapti, nima qilay?', identity: { telegramUserId: 77, adminId: null } });
        assert.strictEqual(r.action, 'agent_unavailable');
        assert.match(r.reply, /akkauntini ulang/u);
        assert.strictEqual(calls.length, 0);
        assert.deepStrictEqual([d.calls.intent, d.calls.answer], [0, 0], 'no AI call');
      });
      await test('"agent: …" from a linked account: a plan for that account in this chat, with the buttons, no AI call in the bot', async () => {
        stubMemory(); dbState.linked = { id: 5, role: 'user' }; calls.length = 0;
        const d = deps(); agent.initTelegramAgent(d);
        const r = await agent.handleUserMessage({ chatId: 77, text: 'agent: Pudratchi avansni qaytarmayapti, nima qilay?', identity: { telegramUserId: 77, adminId: 5 } });
        assert.deepStrictEqual([r.action, r.meta.runId], ['tool_agent_plan', 'run-1']);
        assert.match(r.reply, /🤖 Agent rejasi:[\s\S]*Narx: limitdan 1 ta savol/u);
        assert.deepStrictEqual(calls[0], ['plan', { adminId: 5, task: 'Pudratchi avansni qaytarmayapti, nima qilay?', matterId: null, channel: 'telegram', telegram: { chatId: 77 } }]);
        assert.deepStrictEqual([d.calls.intent, d.calls.answer], [0, 0]);
      });
      await test('the run asked a question: the next message is the answer (state cleared); "bekor" stops it', async () => {
        stubMemory(); dbState.linked = { id: 5, role: 'user' }; calls.length = 0;
        dbState.state = 'agent_answer'; dbState.context = { runId: 'run-1' };
        const d = deps(); agent.initTelegramAgent(d);
        const r = await agent.handleUserMessage({ chatId: 77, text: "2026-yil mart, 12 mln so'm", identity: { telegramUserId: 77, adminId: 5 } });
        assert.strictEqual(r.action, 'agent_answered');
        assert.deepStrictEqual(calls[0], ['answer', 'run-1', 5, "2026-yil mart, 12 mln so'm"]);
        assert.strictEqual(dbState.state, 'idle');
        assert.deepStrictEqual([d.calls.intent, d.calls.answer], [0, 0], 'the answer is not taken for a legal question');
        dbState.state = 'agent_answer'; dbState.context = { runId: 'run-1' }; calls.length = 0;
        const no = await agent.handleUserMessage({ chatId: 77, text: "Yo'q", identity: { telegramUserId: 77, adminId: 5 } });
        assert.deepStrictEqual([no.action, calls[0]], ['agent_answered', ['answer', 'run-1', 5, "Yo'q"]], '"yo\'q" is an answer to the agent, not a cancel');
        dbState.state = 'agent_answer'; dbState.context = { runId: 'run-1' }; calls.length = 0;
        const c = await agent.handleUserMessage({ chatId: 77, text: 'bekor', identity: { telegramUserId: 77, adminId: 5 } });
        assert.deepStrictEqual([c.action, calls[0]], ['agent_cancelled', ['cancel', 'run-1', 5]]);
      });
    } finally {
      plannerRoutes.plannerService = original;
      dbState.linked = null;
    }
  }

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
