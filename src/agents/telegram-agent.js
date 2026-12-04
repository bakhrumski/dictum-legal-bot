'use strict';

/**
 * Autonomous Telegram legal agent.
 *
 * Runs a full conversation with a Telegram user WITHOUT a human in the loop:
 * understands what they sent, asks for the missing facts when the question is
 * unanswerable as written, answers from the platform's own verified pipeline
 * (qa-korpus → RAG over the legal corpus → citation check), and escalates to a
 * human lawyer only when it cannot stand behind an answer.
 *
 * Why this exists: bot.js previously auto-answered through `askJustify`, an
 * external service that defaults to http://localhost:8000. In production that
 * host does not exist, so `_justifyOk` is false and EVERY request — including
 * simple ones the platform can answer in seconds — sat in the human queue.
 * This agent uses the same retrieval + verification stack as the dashboard
 * chat, so a Telegram user gets the same grounded, cited answer.
 *
 * Design commitments:
 *  - Never invent law. Citations are checked against the retrieved context;
 *    an answer that cites articles we cannot verify is downgraded, not sent
 *    as authority.
 *  - Never silently stall. Every path ends in a message to the user — an
 *    answer, a question, or an honest "a lawyer will take this".
 *  - Dependency-injected (initTelegramAgent) so this module has no static
 *    dependency on server.js and cannot create a require cycle with bot.js.
 */

const { pool } = require('../database/db');
// the matter store for matter commands (one per process) and the matter each chat last worked in
let matterStoreInstance = null;
function matterStore() {
  if (!matterStoreInstance) matterStoreInstance = require('../matters/store').createMatterStore({ db: pool, resolveEntitlement: require('../rag/tariff-ledger').resolveEntitlement });
  return matterStoreInstance;
}
const lastMatterByChat = new Map();
const pendingMatterTitle = new Map(); // chatId -> when "yangi ish och" came with no name
// chatId -> { token, at }: a spoken "yangi ish" / "yozuv" waiting for its confirmation; the next typed
// message (a short one, not a question or a command) is taken as the corrected name or note
const pendingVoiceWrite = new Map();
let userGlossaryInstance = null;
function userGlossary() {
  if (!userGlossaryInstance) userGlossaryInstance = require('../voice/user-glossary').createUserGlossary({ db: pool });
  return userGlossaryInstance;
}
const {
  extractAnalysisSection,
  selectRelevantSourceRefs,
  getChunkArticleRefs,
  normalizeLegalAnswerCitations,
  citationLanguageForText,
  hasCanonicalOfficialCitations,
} = require('../rag/citation-utils');
const { deterministicLegalTopic } = require('../services/legal-topic-routing');
const { appendRepealedNotice } = require('../rag/superseded-acts');
const { guardLegalAnswer, NO_CALC } = require('../rag/legal-claim-guard');
const { retrieveAspects } = require('../rag/question-aspects');
const telegramEconomy = require('../services/telegram-economy');
const usageLedger = require('../ai/usage-ledger');
const { testModeNote } = require('../bot/test-account');
const { buildLegalNextActions } = require('../services/legal-next-actions');

// ─────────────────────────────────────────────────────────────────────────────
// Wiring
// ─────────────────────────────────────────────────────────────────────────────

let D = null;

/**
 * @param {object} deps
 *   callAI, callCheapAI            — model routers from server.js
 *   retrieveLegalContext           — corpus retrieval
 *   verifyCitations                — article-number check against context
 *   buildTopicPrompt               — the same prompt the dashboard chat uses
 *   classifyLegalTopic             — legal field classifier
 *   searchKorpus, embeddingApiKey  — lawyer-verified answer bank (optional)
 *   findAttorneys                  — verified, explainable attorney matching
 *   recordAgentEvent               — operational telemetry (optional)
 *   runShadowEvaluation            — private Hermes comparison (optional)
 *   crossCheckLegalAnswer          — independent Lex.uz answer verifier
 *   hydrateMentionedOfficialActChunks — resolve grounded O'RQ/PQ/PF/VMQ links
 */
function initTelegramAgent(deps) {
  D = deps || null;
  console.log('[TG-AGENT] initialized' + (deps && deps.searchKorpus ? ' (with qa-korpus)' : ''));
}

function isReady() { return !!(D && D.callAI && D.retrieveLegalContext); }

// ─────────────────────────────────────────────────────────────────────────────
// Tunables
// ─────────────────────────────────────────────────────────────────────────────

const AUTO_ANSWER      = process.env.AGENT_AUTO_ANSWER !== 'false';   // master switch
const ESCALATE_WEAK    = process.env.AGENT_ESCALATE_WEAK !== 'false'; // hand low-confidence to humans
const MAX_CLARIFY      = parseInt(process.env.AGENT_MAX_CLARIFY, 10) || 2;
// Retired with tariffs v2 (2026-10-04): there is no daily free allowance any
// more (the one-time Sinov and paid periods, src/rag/tariff-ledger.js). Kept
// as 0 for callers of the old export names.
const FREE_AI_LIMIT    = 0;
const DAILY_AI_LIMIT   = FREE_AI_LIMIT;
const HISTORY_TURNS    = 8;
const HISTORY_TTL_H    = 48;
const TG_LIMIT         = 3900;  // Telegram hard limit is 4096; leave headroom

/** The Telegram answer cap (DeepSeek gets it x2, src/ai/deepseek.js). */
function telegramAnswerMaxTokens(env = process.env) {
  const n = Number.parseInt(env.TG_ANSWER_MAX_TOKENS || '', 10);
  // X5 (Q10): 1 400 cut long answers on the fallback route (the web chat has 8 192); long answers are split into messages
  return Number.isFinite(n) && n >= 300 && n <= 4000 ? n : 2500;
}

const DISCLAIMER = "\n\n_Javob SI tomonidan tayyorlandi va yuridik kuchga ega emas. Muhim masalalarda yurist bilan maslahatlashing._";
// a Russian question gets the system lines in Russian too (2026-10-13: a
// Russian answer ended with Uzbek notes, quota and lawyer lines)
// The model's own disclaimer line ("Ogohlantirish: javob AI tahlili asosida
// ... yuristga murojaat qiling", asked for by the web prompt) is dropped:
// the bot adds its own, and the answer showed both (2026-10-13).
const MODEL_DISCLAIMER = /^[ \t>*_]*(?:⚠️?\s*)?(?:\*{0,2}(?:Ogohlantirish|Eslatma|Diqqat|Предупреждение|Примечание)\*{0,2}\s*:?\s*)?(?:bu\s+)?(?:javob|ответ)(?!\p{L})[^\n]{0,40}(?<!\p{L})(?:AI|SI|ИИ|sun['ʼʻ’]?iy\s+intellekt|искусственн\p{L}*\s+интеллект\p{L}*)(?!\p{L})[^\n]*(?:yurist|юрист)[^\n]*$/gimu;
// the same said as the last sentence of a paragraph (2026-10-13: "...
// murojaat qiling. Javob AI tahliliga asoslanadi; muhim qaror uchun
// litsenziyalangan yuristga murojaat qiling." closed the Xulosa)
const MODEL_DISCLAIMER_SENTENCE = /(^|[.!?…»)]\s+)(?:bu\s+)?(?:javob|ответ)(?!\p{L})[^.\n]{0,40}(?<!\p{L})(?:AI|SI|ИИ)(?!\p{L})[^.\n]{0,160}(?:yurist|юрист)\p{L}*[^.\n]*\.?[ \t]*(?=\n|$)/gimu;
function stripModelDisclaimer(text = '') {
  return String(text || '').replace(MODEL_DISCLAIMER, '').replace(MODEL_DISCLAIMER_SENTENCE, '$1').replace(/[ \t]+\n/gu, '\n').replace(/\n{3,}/gu, '\n\n').trim();
}
const DISCLAIMER_RU = "\n\n_Ответ подготовлен ИИ и не имеет юридической силы. По важным вопросам проконсультируйтесь с юристом._";

// ─────────────────────────────────────────────────────────────────────────────
// Conversation memory
// ─────────────────────────────────────────────────────────────────────────────
// Persisted rather than in-memory: Render restarts containers frequently, and
// a user mid-clarification would otherwise be asked the same question twice.

let _tableReady = false;
async function ensureTable() {
  if (_tableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tg_conversations (
      chat_id       BIGINT PRIMARY KEY,
      turns         JSONB   NOT NULL DEFAULT '[]'::jsonb,
      clarify_count INTEGER NOT NULL DEFAULT 0,
      mode          VARCHAR(20) NOT NULL DEFAULT 'automatic',
      state         VARCHAR(40) NOT NULL DEFAULT 'idle',
      language      VARCHAR(10) NOT NULL DEFAULT 'uz',
      last_intent   VARCHAR(60),
      context       JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`ALTER TABLE tg_conversations ADD COLUMN IF NOT EXISTS mode VARCHAR(20) NOT NULL DEFAULT 'automatic'`);
  await pool.query(`ALTER TABLE tg_conversations ADD COLUMN IF NOT EXISTS state VARCHAR(40) NOT NULL DEFAULT 'idle'`);
  await pool.query(`ALTER TABLE tg_conversations ADD COLUMN IF NOT EXISTS language VARCHAR(10) NOT NULL DEFAULT 'uz'`);
  await pool.query(`ALTER TABLE tg_conversations ADD COLUMN IF NOT EXISTS last_intent VARCHAR(60)`);
  await pool.query(`ALTER TABLE tg_conversations ADD COLUMN IF NOT EXISTS context JSONB NOT NULL DEFAULT '{}'::jsonb`);
  _tableReady = true;
}

/** Atomically reserve one of today's free answers or a purchased answer credit. */
/**
 * Reserve one answer from the person's tariff allowance (tariffs v2: the
 * linked account's plan or the one-time Sinov), else a Stars credit.
 */
async function claimDailyAiAnswer(chatId, identity = {}) {
  try {
    return await telegramEconomy.claimTelegramAnswer(chatId, identity);
  } catch (error) {
    console.error('[TG-AGENT] answer entitlement check failed:', error.message);
    return { allowed: false, unavailable: true, used: 0, remaining: 0, limit: 0, paidCredits: 0 };
  }
}

const TARIFF_URL = `${String(process.env.APP_URL || 'https://juristai.uz').replace(/\/+$/u, '')}/tariff.html`;

function tashkentDay(d) {
  if (!d) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric' })
    .formatToParts(new Date(d)).map(x => [x.type, x.value]));
  return `${p.day}.${p.month}.${p.year}`;
}

/** This request's own AI spend so far (known cost, unknown-cost calls), from the usage ledger. */
function currentRequestSpend() {
  const store = usageLedger.current();
  return store ? { knownUsd: store.shared.knownCostUsd, unknownCalls: store.shared.unknownCostCalls } : {};
}

/** The test account's reservation: one answer at a time, no limit or credit taken. */
async function claimTestAiAnswer(chatId) {
  try {
    return D && D.claimTestAnswer ? await D.claimTestAnswer(chatId) : await telegramEconomy.claimTestAnswer(chatId);
  } catch (error) {
    console.error('[TG-AGENT] test reservation failed:', error.message);
    return { allowed: false, unavailable: true, used: 0, remaining: 0, limit: 0, paidCredits: 0 };
  }
}

/** Release a reservation when generation fails before an answer is delivered. */
async function releaseDailyAiAnswer(chatId, reservation = {}) {
  try {
    await telegramEconomy.releaseAnswerEntitlement(chatId, reservation);
  } catch (error) {
    console.warn('[TG-AGENT] answer entitlement release failed:', error.message);
  }
}

/** Mark the entitlement used only after Telegram confirms delivery. */
async function finalizeDailyAiAnswer(chatId, reservation = {}) {
  try {
    return await telegramEconomy.finalizeAnswerEntitlement(chatId, reservation);
  } catch (error) {
    console.warn('[TG-AGENT] answer entitlement finalize failed:', error.message);
    return false;
  }
}

// sealed at rest (data protection E2b): the bot's recent turns and the
// conversation's context are the person's own words; bound to the chat
const privacy = require('../privacy/crypto');
const turnsAad = chatId => `tg_conversations.turns:${chatId}`;
const contextAad = chatId => `tg_conversations.context:${chatId}`;

async function loadConversation(chatId) {
  try {
    await ensureTable();
    const r = await pool.query(
      `SELECT turns, clarify_count, mode, state, language, context FROM tg_conversations
        WHERE chat_id = $1 AND updated_at > NOW() - INTERVAL '${HISTORY_TTL_H} hours'`,
      [chatId]
    );
    if (!r.rows.length) return { turns: [], clarifyCount: 0, mode: 'automatic', state: 'idle', language: 'uz', context: {} };
    const turns = privacy.openJson(r.rows[0].turns, turnsAad(chatId));
    const context = privacy.openJson(r.rows[0].context, contextAad(chatId));
    return {
      turns: Array.isArray(turns) ? turns : [],
      clarifyCount: r.rows[0].clarify_count || 0,
      mode: r.rows[0].mode || 'automatic',
      state: r.rows[0].state || 'idle',
      language: r.rows[0].language || 'uz',
      context: context && typeof context === 'object' ? context : {},
    };
  } catch (e) {
    console.warn('[TG-AGENT] loadConversation failed:', e.message);
    return { turns: [], clarifyCount: 0, mode: 'automatic', state: 'idle', language: 'uz', context: {} };
  }
}

async function saveConversation(chatId, turns, clarifyCount) {
  try {
    await ensureTable();
    const trimmed = turns.slice(-HISTORY_TURNS);
    await pool.query(
      `INSERT INTO tg_conversations (chat_id, turns, clarify_count, updated_at)
       VALUES ($1, $2::jsonb, $3, NOW())
       ON CONFLICT (chat_id) DO UPDATE
         SET turns = $2::jsonb, clarify_count = $3, updated_at = NOW()`,
      [chatId, JSON.stringify(privacy.sealJson(trimmed, turnsAad(chatId))), clarifyCount]
    );
  } catch (e) {
    console.warn('[TG-AGENT] saveConversation failed:', e.message);
  }
}

/** Start a new user-led session without overriding an active human takeover. */
async function resetConversation(chatId) {
  try {
    await ensureTable();
    await pool.query(`
      INSERT INTO tg_conversations
        (chat_id, turns, clarify_count, state, last_intent, context, updated_at)
      VALUES
        ($1, '[]'::jsonb, 0, 'idle', NULL, '{}'::jsonb, NOW())
      ON CONFLICT (chat_id) DO UPDATE SET
        turns = '[]'::jsonb,
        clarify_count = 0,
        state = 'idle',
        last_intent = NULL,
        context = '{}'::jsonb,
        updated_at = NOW()
    `, [chatId]);
  } catch (e) {
    console.warn('[TG-AGENT] resetConversation failed:', e.message);
  }
}

/** Called when a topic closes, so the next question starts clean. */
async function resetClarify(chatId) {
  try {
    await ensureTable();
    await pool.query('UPDATE tg_conversations SET clarify_count = 0 WHERE chat_id = $1', [chatId]);
  } catch (_) { /* non-fatal */ }
}

function historyToText(turns) {
  if (!turns.length) return '';
  return turns.map(t => `${t.role === 'user' ? 'Foydalanuvchi' : 'AI'}: ${String(t.text).slice(0, 400)}`).join('\n');
}

// ─────────────────────────────────────────────────────────────────────────────
// Intent
// ─────────────────────────────────────────────────────────────────────────────

// Obvious social messages are matched without an LLM call — they are a large
// share of bot traffic and should cost nothing.
// "Assalomu alaykum" is TWO words — an `assalom\w*` pattern matches the first
// and then fails on the second, sending the commonest greeting in the country
// down the paid answer path.
const GREETING_RE = /^\s*(assalomu?\s+alayku?m|assalom\w*|salom\w*|salam|(?:x|h)ayrli\s+(kun|tong|kech)|hello|hi|привет|здравствуйте)[\s!.,]*$/iu;
const THANKS_RE   = /^\s*(rahmat|raxmat|tashakkur|katta\s+rahmat|thanks|thank\s*you|спасибо)[\s!.,)]*$/iu;
const HELP_RE     = /^\s*(menga\s+)?(?:(?:huquqiy|yuridik)\s+)?(?:yordam|maslahat)\s+(kerak|bering|qiling)(\s+iltimos)?[\s!?.]*$/iu;
const IDENTITY_RE = /(siz\s+)?(yurist|advokat)\s*(?:e?mas)?misiz|(?:siz\s+)?(yurist|advokat)\s*mi|kimsiz|kim\s+siz|o['’]?zingiz\s+kim|robotmisiz|ai\s*misiz|sun['’]?iy\s+intellektmisiz|вы\s+(юрист|адвокат)|кто\s+вы/iu;
const ATTORNEY_RE = /(advokat\s+(kerak|top|izla)|yurist\s+(kerak|top|izla)|адвокат\s+(нужен|найти)|найти\s+(адвоката|юриста))/iu;
const HUMAN_RE    = /(inson\s+bilan|jonli\s+odam|operator|real\s+yurist|yurist\s+bilan\s+gaplash|человек|оператор|юрист(ом)?\s+связ)/iu;
// Only shortcut clear drafting orders. A legal case can legitimately mention
// both a document and something being "written" (for example, police wrote a
// fine after checking an ID). Those facts must still reach legal Q&A.
const DOCUMENT_RE = /(?:hujjat|ariza|da['’]?vo|shikoyat|shartnoma|iltimosnoma|e['’]?tiroz|претензи|иск|жалоб|договор|заявлен)(?:\s+\S+){0,3}\s+(?:(?:tayyorlab|yozib|tuzib)\s+ber(?:ing|asizmi|a\s+olasizmi)?|(?:tayyorlash|yozish|tuzish)(?:ni|im)?\s+(?:kerak|xohlayman|istayman)|(?:tayyorlamoqchi|yozmoqchi|tuzmoqchi)(?:man|miz)?|(?:состав|подготов|напис)(?:ить|ьте))/iu;
// Account help (login, OTP, password, registration) is answered without AI.
// 2026-10-04: "hisob" matched "hisoblash" / "hisoblamang", so two wage-delay
// questions about how compensation is calculated got the password-reset
// reply; "kirish" and "otp" matched "ishga kirish" and "otpusk" the same way.
// Now: unambiguous account words; a registration or sign-in phrase only
// together with the platform; and never when the message is about law -
// such a message goes to the intent model, whose prompt tells the two apart.
const ACCOUNT_STRONG_RE = /(?:^|[^\p{L}])(?:parol\p{L}*|парол\p{L}*|otp|login\p{L}*|логин\p{L}*|akkaunt\p{L}*|аккаунт\p{L}*)(?![\p{L}])|(?:sms|tasdiqlash|tasdiq)\s*[-‐]?\s*kod|kod(?:im|i)?\s+kel(?:ma|m)|код\s+не\s+(?:приш|приход)|не\s+(?:могу|получается)\s+войти|войти\s+в\s+(?:аккаунт|систем|личный|кабинет)/iu;
const ACCOUNT_WEAK_RE = /ro['’ʻ`]?yxatdan\s+o['’ʻ`]?t\p{L}*|registrat\p{L}*|регистрац\p{L}*|hisob(?:im|ingiz)?(?:ga|ni|dan)?\s+(?:kir|och|yarat|tikla)\p{L}*|kir(?:a\s+olma|olma)\p{L}*/iu;
const PLATFORM_RE = /juristai|sayt|botga|botda|botdan|\bbot\b|ilova|platforma|tizimga|tizimda|kabinet|сайт|бот|приложени|кабинет/iu;
const LEGAL_MARKER_RE = /qonun|modda|kodeks|ish\s+haq|ish\s+beruvchi|kompensatsiya|\bsud|da['’ʻ`]?vo|jarima|shartnoma|undir|mehnat|закон|стать|кодекс|\bсуд|работодател|зарплат|компенсац|штраф|договор|взыск/iu;

/** True for a request about the user's JuristAI account, not about law. */
function isAccountRequest(text = '') {
  const t = String(text || '');
  if (LEGAL_MARKER_RE.test(t)) return false;
  return ACCOUNT_STRONG_RE.test(t) || (ACCOUNT_WEAK_RE.test(t) && PLATFORM_RE.test(t));
}
const CANCEL_RE   = /^(yo['’]?q|kerak\s+emas|bekor|rad\s+etaman|hech\s+qaysi(?:sini)?(?:\s+(?:tanlamayman|xohlamayman))?|нет|отмена)[.!\s]*$/iu;
const ATTORNEY_COMPARE_RE = /(qaysi(?:si|\s+biri)?.*(?:maslahat|tavsiya|mos)|solishtir|farqi|tanimayman|eng\s+mosi)/iu;
const ATTORNEY_RESTART_RE = /(boshqa(\s+advokat)?|yana\s+(advokat|nomzod)|mezon(ni)?\s+o['’]?zgartir|hudud(ni)?\s+o['’]?zgartir|orqaga)/iu;

const INTENT_PROMPT = `Siz Telegram yuridik botining niyat aniqlovchi modulisiz. Foydalanuvchi xabarini tasniflang.

FAQAT JSON qaytaring:
{"intent":"...","action":"...","reason":"...","missing":["..."]}

intent qiymatlari:
- "huquqiy_savol"  — javob berish uchun yetarli ma'lumot bor huquqiy savol
- "noaniq"         — huquqiy mavzu, lekin javob berish uchun muhim faktlar yetishmaydi
- "davomi"         — oldingi savolning davomi yoki so'ralgan aniqlikni bergan javob
- "salomlashuv"    — salom, rahmat, xayrlashuv kabi ijtimoiy xabar
- "bot_haqida"     — foydalanuvchi bot kimligi, AI yoki yurist ekanini so'ramoqda
- "advokat_kerak"  — mos advokat yoki yurist topishni so'ramoqda
- "hujjat_tayyorlash" — ariza, da'vo, shikoyat, shartnoma yoki boshqa hujjat tayyorlashni so'ramoqda
- "hisob_amal"     — foydalanuvchi JuristAI akkaunti bo'yicha amal so'ramoqda; "action" maydonini ham qaytaring: "balance" (limit/qoldiq), "plans" (tariflar, narx, to'lov), "recent" (oxirgi savollari), "link_account" (sayt/ilova akkauntini Telegram bilan ulash), "open_app" (ilova yoki sayt havolasi), "commands" (bot nima qila oladi). Huquqiy masala bo'lsa — bu EMAS.
- "hisob_yordam"   — JuristAI'da ro'yxatdan o'tish, login, OTP yoki parol masalasi. "Hisoblash", "hisob-kitob", "hisoblamang" (kompensatsiya, summa, muddat, penya hisobi) — bu hisob_yordam EMAS, huquqiy savol.
- "yurist_kerak"   — operator yoki jonli inson bilan gaplashishni so'ramoqda
- "mavzudan_tashqari" — huquqqa aloqasi yo'q

"missing": agar intent "noaniq" bo'lsa, javob uchun zarur bo'lgan 1-3 ta faktni yozing (o'zbekcha, qisqa). Aks holda [].
Imkon bo'lsa legal_field, legal_subfield, region va language (uz/ru) maydonlarini ham qaytaring.

Muhim: bot faqat O'zbekiston qonunchiligiga javob beradi, shuning uchun foydalanuvchidan davlatni so'ramang. Agar savol umumiy bo'lsa-yu, umumiy huquqiy javob berish mumkin bo'lsa — bu "huquqiy_savol". "noaniq" ni faqat javob berish HAQIQATAN mumkin bo'lmaganda tanlang.
Hujjat, ariza, bayonnoma yoki jarima vaziyatning fakti sifatida tilga olinsa, buni "hujjat_tayyorlash" deb belgilamang. Bu intent faqat foydalanuvchi hujjatni tayyorlab, yozib yoki tuzib berishni aniq so'raganda qo'llanadi.`;

async function classifyIntent(text, turns) {
  const t = String(text || '').trim();
  const deterministic = classifyDeterministicIntent(t);
  if (deterministic) return deterministic;

  const ask = D.callCheapAI || D.callAI;
  try {
    const hist = historyToText(turns);
    const res = await ask([
      { role: 'system', text: INTENT_PROMPT },
      { role: 'user', text: (hist ? `Suhbat tarixi:\n${hist}\n\n` : '') + `Yangi xabar:\n${t.slice(0, 1500)}` },
    ], { maxTokens: 300, endpoint: '/tg-agent/intent' });

    const raw = String(res.text || '').replace(/```(?:json)?/gi, '').trim();
    const m = raw.match(/\{[\s\S]*\}/);
    const parsed = m ? JSON.parse(m[0]) : {};
    const valid = ['huquqiy_savol', 'noaniq', 'davomi', 'salomlashuv', 'bot_haqida', 'advokat_kerak', 'hujjat_tayyorlash', 'hisob_yordam', 'hisob_amal', 'yurist_kerak', 'mavzudan_tashqari'];
    // an account action only with a known tool; anything else is answered as a question
    const action = require('./account-tools').toolFromIntent(parsed);
    const intentName = parsed.intent === 'hisob_amal' && !action ? 'huquqiy_savol' : parsed.intent;
    return {
      intent: valid.includes(intentName) ? intentName : 'huquqiy_savol',
      action,
      missing: Array.isArray(parsed.missing) ? parsed.missing.slice(0, 3).map(String) : [],
      legalField: String(parsed.legal_field || '').slice(0, 120),
      legalSubfield: String(parsed.legal_subfield || '').slice(0, 120),
      region: String(parsed.region || '').slice(0, 120),
      language: parsed.language === 'ru' ? 'ru' : 'uz',
    };
  } catch (e) {
    console.warn('[TG-AGENT] intent classification failed, treating as legal question:', e.message);
    // Failing toward "answer it" is the right default: a missed clarification
    // costs one imperfect answer, a missed ANSWER costs the whole interaction.
    return { intent: 'huquqiy_savol', missing: [] };
  }
}

function classifyDeterministicIntent(text) {
  const t = String(text || '').trim();
  if (GREETING_RE.test(t)) return { intent: 'salomlashuv', kind: 'greeting', missing: [] };
  if (THANKS_RE.test(t))   return { intent: 'salomlashuv', kind: 'thanks',   missing: [] };
  if (IDENTITY_RE.test(t)) return { intent: 'bot_haqida', missing: [] };
  if (HELP_RE.test(t))     return { intent: 'noaniq', missing: ['Qanday huquqiy muammo yoki vaziyat bo\'yicha yordam kerak?'] };
  if (DOCUMENT_RE.test(t)) return { intent: 'hujjat_tayyorlash', missing: [] };
  if (ATTORNEY_RE.test(t)) return { intent: 'advokat_kerak', missing: [] };
  // an agent task, typed or spoken: "agent: <topshiriq>" (src/bot/agent-runs.js, PR-F)
  if (String(process.env.AGENT_PLANNER || 'master').toLowerCase() !== 'off') {
    const task = require('../bot/agent-runs').parseAgentTask(t);
    if (task) return { intent: 'agent_task', task, missing: [] };
  }
  // a matter command, typed or spoken (src/matters/commands.js): anchored phrases, no AI
  if (String(process.env.MATTERS || '').toLowerCase() !== 'off') {
    const command = require('../matters/commands').parseCommand(t);
    if (command) return { intent: 'ish_amal', command, missing: [] };
  }
  // an account action the bot does itself (src/agents/account-tools.js)
  const tool = require('./account-tools').detectAccountAction(t);
  if (tool) return { intent: 'hisob_amal', action: tool, missing: [] };
  // a page of the app, typed or spoken (voice commands level 2, V5): the bot
  // answers with its link - nothing is done in the bot (src/voice/commands.js)
  if (String(process.env.VOICE_COMMANDS || '').toLowerCase() !== 'off') {
    const page = require('../voice/commands').parse(t, { place: 'telegram' });
    const mattersOff = page && page.action === 'matters' && String(process.env.MATTERS || '').toLowerCase() === 'off';
    if (page && !mattersOff && (page.kind === 'open' || page.kind === 'blocked')) return { intent: 'ilova_sahifa', page, missing: [] };
  }
  if (isAccountRequest(t)) return { intent: 'hisob_yordam', missing: [] };
  if (HUMAN_RE.test(t))    return { intent: 'yurist_kerak', missing: [] };
  return null;
}

// A document order waits for its details only so long (2026-10-22: the
// owner chose "Da'vo arizasi", wrote nothing, and a legal question asked
// 2.5 hours later was taken as the order's details). DOC_INTAKE_TTL_MIN.
const DOC_INTAKE_TTL_MS = () => Math.max(1, Number(process.env.DOC_INTAKE_TTL_MIN) || 30) * 60000;

function docIntakeExpired(context = {}, now = Date.now()) {
  const at = Number(context && context.intakeAt);
  return !Number.isFinite(at) || at <= 0 || now - at > DOC_INTAKE_TTL_MS();
}

async function setConversationState(chatId, state, context) {
  if (state === 'document_details' && context && !context.intakeAt) context = { ...context, intakeAt: Date.now() };
  try {
    await ensureTable();
    const hasContext = context !== undefined;
    await pool.query(`
      INSERT INTO tg_conversations (chat_id, state, context, updated_at)
      VALUES ($1, $2, $3::jsonb, NOW())
      ON CONFLICT (chat_id) DO UPDATE SET
        state = EXCLUDED.state,
        context = CASE WHEN $4 THEN EXCLUDED.context ELSE tg_conversations.context END,
        updated_at = NOW()
    `, [chatId, state, JSON.stringify(privacy.sealJson(hasContext ? context : {}, contextAad(chatId))), hasContext]);
  } catch (_) { /* non-fatal */ }
}

function formatAttorneyRecommendations(attorneys) {
  if (!Array.isArray(attorneys) || !attorneys.length) return '';
  const rows = attorneys.slice(0, 3).map((attorney, index) => {
    const reasons = Array.isArray(attorney.match_reasons) ? attorney.match_reasons.join(', ') : 'soha mos keladi';
    const practice = Array.isArray(attorney.practice_areas)
      ? attorney.practice_areas.slice(0, 3).map(area => area.name_uz).filter(Boolean).join(', ')
      : '';
    return [
      `${index + 1}. *${attorney.full_name}*`,
      attorney.region ? `Hudud: ${attorney.region}` : '',
      practice ? `Yo'nalish: ${practice}` : '',
      attorney.license_number ? `Litsenziya: ${attorney.license_number} (faol)` : 'Litsenziya: faol',
      `Moslik sababi: ${reasons}`,
      attorney.source_name ? `Manba: ${attorney.source_name}` : '',
    ].filter(Boolean).join('\n');
  });
  return rows.join('\n\n');
}

function parseAttorneyChoice(text, options) {
  const value = String(text || '').trim();
  if (CANCEL_RE.test(value)) return { cancelled: true };
  const number = value.match(/(?:^|\s)([1-9])(?:\s|$|[-.)])/);
  if (!number) return null;
  const index = Number(number[1]) - 1;
  return options[index] ? { option: options[index], index } : null;
}

function isUsefulCaseDescription(text) {
  const value = String(text || '').trim();
  const words = value.split(/\s+/).filter(Boolean);
  if (value.length < 18 || words.length < 3) return false;
  if (HELP_RE.test(value) || ATTORNEY_RE.test(value) || CANCEL_RE.test(value)) return false;
  return true;
}

function formatAttorneyComparison(options, criteria = {}) {
  const rows = options.slice(0, 3).map(option => {
    const reasons = Array.isArray(option.reasons) && option.reasons.length
      ? option.reasons.join(', ')
      : 'litsenziyasi faol';
    return `${option.index}. *${option.name}* — ${[option.region, reasons].filter(Boolean).join('; ')}`;
  });
  const selected = [criteria.fieldLabel, criteria.regionLabel].filter(Boolean).join(', ');
  return [
    "Men advokatning xizmat sifatini kafolatlay olmayman va shaxsiy tavsiya bermayman.",
    selected ? `Tanlangan mezonlar: *${selected}*.` : '',
    "Ro'yxat faqat rasmiy litsenziya, yo'nalish va hudud mosligiga ko'ra tartiblangan:",
    '',
    ...rows,
    '',
    "Aloqa raqamini ochish uchun raqamni yuboring. Yangi qidiruv uchun “mezonni o'zgartirish”, bekor qilish uchun “yo'q” deb yozing.",
  ].filter(line => line !== '').join('\n');
}

function buildClarifiedQuestion(question, turns = []) {
  const priorUserMessages = (Array.isArray(turns) ? turns : [])
    .filter(turn => turn && turn.role === 'user' && String(turn.text || '').trim())
    .slice(-3)
    .map(turn => String(turn.text).trim());
  if (!priorUserMessages.length) return question;
  return `${priorUserMessages.join('\n\n')}\n\nQo'shimcha ma'lumot:\n${String(question || '').trim()}`;
}

function detectServiceSlug(text) {
  const value = String(text || '').toLocaleLowerCase('uz');
  if (/da['’]?vo|иск/iu.test(value)) return 'claim';
  if (/shikoyat|жалоб|претензи/iu.test(value)) return 'complaint';
  if (/shartnoma|договор/iu.test(value)) return 'contract';
  if (/xulosa|заключен/iu.test(value)) return 'legal-opinion';
  if (/ariza|заявлен/iu.test(value)) return 'application';
  return 'legal-document';
}

// ─────────────────────────────────────────────────────────────────────────────
// Answer generation
// ─────────────────────────────────────────────────────────────────────────────

function formatSources() {
  // Backwards-compatible public helper. Citations now appear inline beside
  // the claim they support; a duplicate footer is never generated.
  return '';
}

/**
 * Produce an answer for a legal question.
 * @returns {{text, confidence:'high'|'low', sources:string, meta:object}}
 */
async function generateAnswer(question, turns) {
  // ── 1. Lawyer-verified answer bank first ────────────────────────────────
  // A human-approved answer beats anything generated, but legacy rows still
  // pass through current Lex.uz citation enrichment before being sent.
  // searchKorpus (src/rag/qa-korpus.js) returns the text as `answer` with a
  // match kind; until 2026-10-13 this read `corrected_answer`, a field it
  // never returns, so the bot never used the bank. As on the web chat:
  //   - verbatim (>= 0.92) is sent as is only when it passes the same gates
  //     (no failure phrase, no key-term difference between the questions,
  //     the answer on the asker's subject) - korpusVerbatimAllowed, injected
  //     from server.js; without it nothing is sent as is;
  //   - context (>= 0.78), or a verbatim hit that fails a gate, is grounding
  //     for the generated answer only, named as a similar question's answer.
  let korpusAnswer = '';
  let korpusGround = null;
  if (D.searchKorpus && D.embeddingApiKey) {
    try {
      const hit = await D.searchKorpus(question, { apiKey: D.embeddingApiKey });
      const text = hit ? String(hit.answer || hit.corrected_answer || '').trim() : '';
      if (text.length > 40) {
        const allowed = hit.match === 'verbatim' && typeof D.korpusVerbatimAllowed === 'function'
          && D.korpusVerbatimAllowed(question, { ...hit, answer: text }) === true;
        if (allowed) korpusAnswer = text;
        else korpusGround = { question: String(hit.question || '').trim(), answer: text };
      }
    } catch (e) {
      console.warn('[TG-AGENT] qa-korpus lookup failed:', e.message);
    }
  }

  // ── 2. Retrieval over the legal corpus ──────────────────────────────────
  const deterministicTopic = deterministicLegalTopic(question);
  let topic = deterministicTopic;
  try {
    if (!topic && D.classifyLegalTopic) topic = await D.classifyLegalTopic(question, { forcePick: true });
  } catch (_) { /* topic is an optimization, not a requirement */ }

  let ragContext = '', chunks = [], lexLive = null;
  try {
    const r = await D.retrieveLegalContext(question, topic, null, {
      contextText: historyToText(turns),
      // Deterministic topics can be safely isolated. Model-classified topics
      // retain cross-field retrieval because some cases legitimately rely on
      // more than one legal field; the citation footer still remains strictly
      // limited to the law/article pairs applied in Tahlil.
      strictTopic: Boolean(deterministicTopic),
    });
    ragContext = typeof r === 'string' ? r : (r.context || '');
    chunks = (r && r.chunks) || [];
    lexLive = (r && r.meta && r.meta.lexLive) || null;
  } catch (e) {
    console.warn('[TG-AGENT] retrieval failed:', e.message);
  }

  // Each part of the question (deadline, compensation, evidence, remedy) gets
  // its own light corpus search, so the norms of the quieter parts reach the
  // context too (src/rag/question-aspects.js).
  const lang = citationLanguageForText(question);
  let aspects = { found: {} };
  try {
    aspects = await retrieveAspects({
      question, topic, existing: chunks, lang,
      retrieve: (query, t, opts) => D.retrieveLegalContext(query, t, null, { ...opts, strictTopic: Boolean(deterministicTopic) }),
    });
    if (aspects.chunks.length || aspects.context) {
      chunks = chunks.concat(aspects.chunks);
      ragContext += aspects.context;
    }
  } catch (e) {
    console.warn('[TG-AGENT] aspect retrieval failed:', e.message);
  }

  if (korpusAnswer) {
    let korpusRepealed = [];
    if (D.hydrateMentionedOfficialActChunks) {
      const hydrated = await D.hydrateMentionedOfficialActChunks(korpusAnswer, chunks, { topic });
      chunks = hydrated.chunks;
      if (hydrated.removed && hydrated.removed.length) korpusAnswer = hydrated.answer;
      korpusRepealed = hydrated.repealed || [];
    }
    if (D.hydrateLexAnchors) await D.hydrateLexAnchors(chunks, korpusAnswer);
    const normalizedKorpusAnswer = appendRepealedNotice(
      normalizeLegalAnswerCitations(korpusAnswer, chunks, lang), { repealed: korpusRepealed }, lang);
    if (hasCanonicalOfficialCitations(normalizedKorpusAnswer)) {
      return {
        text: normalizedKorpusAnswer,
        confidence: 'high',
        sources: '',
        meta: { path: 'qa-korpus', verified: true, chunks: chunks.length },
      };
    }
    console.warn('[TG-AGENT] qa-korpus citation contract incomplete — using it as grounding for regeneration');
  }

  // ── 3. Generate, using the SAME prompt as the dashboard chat ────────────
  const systemPrompt = (D.buildTopicPrompt
    ? D.buildTopicPrompt(topic, ragContext, question)
    : `Siz O'zbekiston qonunchiligi bo'yicha yuridik maslahatchisiz. Faqat quyidagi KONTEKSTga tayaning va modda raqamlarini o'ylab topmang.\n\nKONTEKST:\n${ragContext}`)
    + (korpusAnswer ? `\n\nYURIST TASDIQLAGAN JAVOB DATA (mazmunini saqlang, lekin joriy iqtibos formatida yozing):\n${korpusAnswer}` : '')
    + (!korpusAnswer && korpusGround ? `\n\nYURIST TASDIQLAGAN O'XSHASH SAVOL VA JAVOB DATA (boshqa, o'xshash savolga berilgan; faqat shu savolga mos kelgan qismini ishlating, farq qiladigan shart yoki maqom bo'lsa ochiq ayting):\nSavol: ${korpusGround.question}\nJavob: ${korpusGround.answer}` : '');

  const hist = historyToText(turns);
  const messages = [
    { role: 'system', text: systemPrompt + `

TELEGRAM FORMATI (majburiy):
- Javob 200 so'zdan oshmasin. Telegram — qisqa javob joyi.
- Sarlavha, markdown jadval, "###" kabi belgilar ishlatmang.
- Oddiy, tushunarli til. Har bir da'vo uchun modda raqamini ko'rsating.
- Savolga bir nechta hujjat tegishli bo'lsa, kontekstdagi har birining normasini ko'rsating: yuridik kuchi yuqorisidan boshlab (Konstitutsiya, qonun/kodeks, Prezident hujjati, Vazirlar Mahkamasi qarori, vazirlik/idora hujjati, hokim qarori). Normalar farq qilsa, qaysi biri ustun ekanini aytib o'ting: yuridik kuchi yuqori hujjat ustun; bir xil kuchdagi hujjatlar (masalan, Prezident farmoni va qarori) zid bo'lsa, eng keyingi sanada qabul qilingani ustun.
- Har bir qo'llanayotgan normani shu gapning o'zida (**Hujjatning to'liq nomi (O'RQ/PQ/PF/VMQ-raqami), N-modda yoki N-band, M-qism**) shaklida yozing (rus tilidagi javobda esa: **Полное название на русском (ЗРУ/ПП/УП/ПКМ-номер), статья N, часть первая/вторая…**). Qism raqami kontekstda bo'lmasa, qismni yozmang - faqat N-modda yoki N-band ("tegishli qism" demang). Hujjat raqamini faqat Lex.uz konteksti tasdiqlasa yozing. "lex.uz:", "Manba:" yoki xom URL yozmang. Alohida "Manbalar" bo'limi yaratmang; interfeys har bir tasdiqlangan hujjat eslatmasini Lex.uz havolasiga aylantiradi.
- Agar KONTEKSTda javob yo'q bo'lsa — buni ochiq ayting, taxmin qilmang. "Qonunda yo'q" yoki "nazarda tutilmagan" demang: "berilgan manbalarda topilmadi" deb yozing — norma kontekstda bo'lmasligi qonunda yo'qligini anglatmaydi.
- Savolning har bir qismiga (choralar, dalillar, muddat, kompensatsiya) alohida javob bering; kontekstda o'sha qism uchun norma bo'lsa, shu normani keltiring.
- Moddani faqat uning matni savoldagi vaziyat va taraflarga tegishli bo'lsa keltiring (masalan, ish beruvchi yuridik shaxs bo'lsa, yakka tartibdagi tadbirkor ish beruvchi haqidagi moddani keltirmang).
- Tarafning harakat muddatini (masalan, buyruq chiqarish, to'lash muddati) sudga murojaat muddati deb yozmang.
- Javobni to'liq gap bilan tugating; bo'sh sarlavha qoldirmang.` + (NO_CALC.test(question)
      ? `\n- Foydalanuvchi summani hisoblamaslikni so'radi: summa yoki raqamli natija chiqarmang; normani, hisoblash tartibini (asos, davr, stavka turi) va qanday faktlar kerakligini tushuntiring.`
      : '') },
  ];
  if (hist) messages.push({ role: 'user', text: `Suhbat tarixi (kontekst uchun):\n${hist}` });
  messages.push({ role: 'user', text: question });

  // Same model as web chat (D.chatModel) — Telegram answers are the same
  // workload, capped even shorter, and are the platform's highest-volume
  // path, so they should not run on a more expensive tier than the dashboard.
  const res = await D.callAI(messages, {
    model: D.chatModel || undefined,
    // 900 left no room for the law's quote and the next questions (#456;
    // 2026-10-13, owner: raise it). TG_ANSWER_MAX_TOKENS (env) sets it.
    useSearch: false, maxTokens: telegramAnswerMaxTokens(), endpoint: '/tg-agent/answer',
  });
  // the suggested next questions leave the answer (answer-structure.js)
  const followUp = require('../rag/answer-structure').extractFollowUpQuestions(String(res.text || '').trim());
  let text = followUp.text;
  let repealedActs = [];
  if (D.hydrateMentionedOfficialActChunks) {
    const hydrated = await D.hydrateMentionedOfficialActChunks(text, chunks, { topic });
    chunks = hydrated.chunks;
    if (hydrated.removed && hydrated.removed.length) text = hydrated.answer; // a number that belongs to another act
    repealedActs = hydrated.repealed || [];
  }
  let lexCrossCheck = { status: 'skipped', checked: false };
  if (D.crossCheckLegalAnswer) {
    lexCrossCheck = await D.crossCheckLegalAnswer({
      question,
      answer: text,
      chunks,
      callAI: D.callAI,
      model: D.chatModel || undefined,
      endpoint: '/tg-agent/lex-cross-check',
    });
    if (lexCrossCheck && lexCrossCheck.answer) text = String(lexCrossCheck.answer).trim();
  }

  // Terms, amounts, percentages and rates must be backed by the source text
  // for this situation and these parties; anything that is not is withheld
  // and named as unverified (src/rag/legal-claim-guard.js). One bounded
  // corpus re-retrieval looks for a missing norm. Since 2026-10-04 the
  // articles an answer applies are checked too (an article about a different
  // employer was cited and passed), and an empty heading or a cut-off answer
  // is repaired before sending.
  const claimGuard = await guardLegalAnswer({
    question,
    answer: text,
    chunks,
    callAI: D.callAI,
    model: D.chatModel || undefined,
    lang,
    endpoint: '/tg-agent/claim-check',
    truncated: res.truncated === true,
    retrieveMore: (query, { articles = [] } = {}) => D.retrieveLegalContext(
      [query, ...articles.map(a => `${a}-modda`)].join(' '), topic, null,
      { noWebFallback: true, queryRewrite: false, correctiveMode: 'off', rerank: false, strictTopic: Boolean(deterministicTopic) }),
  });
  text = claimGuard.text;
  chunks = claimGuard.chunks || chunks;

  // Never let a sourced legal answer cite a legal act that was outside the
  // retrieved topic-scoped context. In that failure mode the old behavior sent
  // a polished but ungrounded answer and then appended unrelated retrievals.
  const relevantSourceRefs = selectRelevantSourceRefs(chunks, extractAnalysisSection(text));
  const hasLawChunks = chunks.some(chunk => getChunkArticleRefs(chunk).length > 0);
  const groundedToNamedSource = !hasLawChunks || relevantSourceRefs.length > 0;

  // ── 4. Confidence gate ──────────────────────────────────────────────────
  // Two independent failure signals: nothing retrieved, or the answer cites
  // articles that are not in what we retrieved. Either one means we cannot
  // stand behind the citation, which is the whole product promise.
  // A checker that fails has not checked anything: its failure counts as
  // unverified, never as passed (2026-10-03).
  let unverified = [];
  let citationCheck = 'ok';
  if (!D.verifyCitations) {
    citationCheck = 'missing';
  } else {
    try {
      const result = D.verifyCitations(text, chunks);
      if (!result || !Array.isArray(result.unverified)) citationCheck = 'invalid_result';
      else unverified = result.unverified;
    } catch (error) {
      citationCheck = 'error';
      console.warn('[TG-AGENT] citation check failed — answer marked unverified:', error.message);
    }
  }

  const lexCheckWeak = ['error', 'insufficient'].includes(String(lexCrossCheck.status || ''));
  const claimsWeak = ['partial', 'unverified'].includes(claimGuard.status) || claimGuard.truncated === true;
  const confidence = (chunks.length === 0 || unverified.length > 0 || citationCheck !== 'ok'
    || !groundedToNamedSource || lexCheckWeak || claimsWeak) ? 'low' : 'high';
  // Why the answer is preliminary, said precisely (2026-10-04: a generic
  // "some norms could not be confirmed" under an answer that applied article
  // 333 read as if the article itself was missing).
  // each reason in Uzbek (meta.lowReasons, as before) and Russian
  const lowReasons = [];
  const lowReasonsRu = [];
  const why = (uz, ru) => { lowReasons.push(uz); lowReasonsRu.push(ru); };
  if (chunks.length === 0) why("qidirilgan manbalarda tegishli norma topilmadi", 'в просмотренных источниках норма не найдена');
  if (unverified.length) why(`${unverified.map(a => `${a}-modda`).join(', ')} iqtibosi qidirilgan manbalarda tasdiqlanmadi`, `ссылка на ${unverified.map(a => `ст. ${a}`).join(', ')} в просмотренных источниках не подтверждена`);
  if (citationCheck !== 'ok') why("iqtiboslarni tekshirish bajarilmadi", 'проверка ссылок не выполнена');
  if (!groundedToNamedSource && chunks.length) why("javob kontekstdagi hujjatlarga to'liq bog'lanmadi", 'ответ не полностью опирается на найденные документы');
  if (lexCheckWeak) {
    if (lexCrossCheck.status === 'insufficient') why("Lex.uz matni bilan mustaqil tekshiruvga dalil yetarli bo'lmadi", 'для независимой проверки по тексту Lex.uz не хватило данных');
    else why("Lex.uz matni bilan mustaqil tekshiruv bajarilmadi", 'независимая проверка по тексту Lex.uz не выполнена');
  }
  if (claimGuard.status === 'unverified') why("aniq qiymatlarni tekshiruvchi model ishlamadi", 'модель проверки точных значений не сработала');
  else if (claimGuard.status === 'partial') why("ba'zi aniq qiymatlar manba matnida tasdiqlanmadi (yuqoridagi izohga qarang)", 'некоторые точные значения не подтверждены текстом источника (см. примечание выше)');
  if (claimGuard.truncated === true) why('javob uzilib qoldi', 'ответ был прерван');
  // Q5: more exact values than one check takes - the rest were not checked (said only when the answer is preliminary anyway)
  if (Number(claimGuard.uncheckedClaims) > 0) why(`javobdagi ${claimGuard.uncheckedClaims} ta aniq da'vo tekshiruvdan o'tmadi (juda ko'p)`, `${claimGuard.uncheckedClaims} точных утверждений ответа не проверены (их слишком много)`);
  if (confidence === 'low') {
    console.log(`[TG-AGENT] low confidence — chunks=${chunks.length} unverified=[${unverified.join(', ')}] reasons=${lowReasons.length}`);
  }

  if (D.hydrateLexAnchors) await D.hydrateLexAnchors(chunks, text);

  let finalText = appendRepealedNotice(
    normalizeLegalAnswerCitations(text, chunks, lang),
    { repealed: repealedActs }, lang);
  // S3: an act not in force, a copy older than a change, a recent change of a cited article
  if (D.citatorNote) {
    try {
      const note = await D.citatorNote(finalText, chunks, lang);
      if (note) finalText = `${finalText}\n\n${note}`;
    } catch (e) { console.warn('[TG-AGENT] citator:', e.message); }
  }
  // Q8: lex.uz did not answer - the answer rests on our stored copy, and the person is told
  finalText = require('../rag/lex-live-status').appendNotice(finalText, lexLive, lang);

  return {
    text: finalText,
    confidence,
    sources: '',
    // false when withholding the unverified claims left no legal content
    substantive: claimGuard.substantive !== false,
    meta: {
      path: 'rag',
      topic,
      followUpQuestions: followUp.questions,
      chunks: chunks.length,
      unverified,
      // citationCheck is the format check only (are the cited articles in the
      // context); whether they say what the answer claims is semanticCheck
      citationCheck,
      semanticCheck: claimGuard.status,
      lexLive: lexLive ? lexLive.status : null,
      lowReasons,
      lowReasonsRu,
      // the answer's language: the system lines around it follow it
      lang,
      aspects: aspects.found || {},
      claimGuard: {
        status: claimGuard.status,
        withheld: claimGuard.withheld,
        uncheckedClaims: claimGuard.uncheckedClaims || 0,
        unconfirmed: claimGuard.unconfirmed || [],
        retrievals: claimGuard.retrievals,
        reason: claimGuard.reason || null,
        truncated: claimGuard.truncated === true,
        removedHeadings: claimGuard.removedHeadings || [],
      },
      provider: res.provider,
      lexCrossCheck: {
        status: lexCrossCheck.status || 'skipped',
        checked: lexCrossCheck.checked === true,
        reason: lexCrossCheck.reason || null,
      },
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main entry point
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Handle one inbound Telegram message.
 *
 * Always resolves — never throws into the bot's message handler.
 *
 * @param {{chatId:number|string, text:string, firstName?:string}} input
 * @returns {Promise<{
 *   handled: boolean,          // false => bot should fall back to the human queue
 *   reply: string|null,        // message to send (Markdown)
 *   action: 'answered'|'clarify'|'greeting'|'escalate'|'offtopic'|'skip',
 *   escalate: boolean,         // create/keep a request for human review
 *   meta: object
 * }>}
 */
async function handleUserMessage({ chatId, text, firstName = '', testAccount = null, identity = null, voice = false }) {
  const skip = (reason) => ({ handled: false, reply: null, action: 'skip', escalate: true, meta: { reason } });

  if (!AUTO_ANSWER) return skip('auto-answer disabled');
  if (!isReady())   return skip('agent not initialized');
  // a question in the 2026 alphabet (ö ğ ş ç) is read in the old one: lex.uz and the checks are written in it
  const question = require('../../public/js/uz-alphabet').toOld(String(text || '').trim());
  if (!question)    return skip('empty message');

  const started = Date.now();
  const conversation = await loadConversation(chatId);
  const { turns, clarifyCount, mode } = conversation;
  let { state, context } = conversation;

  // Who pays: the Telegram sender, or the ordinary account linked to them
  // (one allowance for linked Telegram and web accounts).
  const who = identity || { telegramUserId: Number(chatId) > 0 ? chatId : null, adminId: null };

  const paymentRequired = (status = {}) => {
    if (status.pending) {
      return {
        handled: true,
        reply: `Oldingi huquqiy savolingiz uchun javob hali tayyorlanmoqda. Javob yuborilguncha savolni qayta jo'natmang.

Agar texnik uzilish yuz bersa, limitingiz avtomatik tiklanadi.`,
        action: 'answer_pending',
        escalate: false,
        meta: { intent: 'huquqiy_savol', reservationPending: true },
      };
    }
    // tariffs v2: the one-time Sinov or the paid period is used up; nothing
    // renews by itself and nothing is charged automatically
    const trial = status.kind === 'trial' || status.plan === 'sinov' || status.kind === 'none';
    // one-time services (src/rag/one-time-products.js): a question pack now,
    // the plan for regular use; the buttons are added by the bot
    const otp = require('../rag/one-time-products');
    const silver = require('../rag/tariff-ledger').PLAN_CATALOG.silver;
    const pack = `💬 ${otp.PRODUCTS.chat5.title} — ${otp.formatUzs(otp.PRODUCTS.chat5.priceUzs)} (hozircha Telegram Stars orqali: ${otp.starsFor('chat5')} ⭐), bir martalik, muddati tugamaydi.`;
    const plan = `⭐ Silver — ${otp.formatUzs(silver.priceUzs)} / 30 kun: ${silver.quotas.chat} savol, ${silver.quotas.analysis} tahlil, ${silver.quotas.opinion} xulosa, ${silver.quotas.draft} hujjat. Tariflar: ${TARIFF_URL}`;
    // the free daily question (B1): why there is none now - used today, not a channel member yet, a monthly cap
    const fd = status.freeDaily ? { on: status.freeDaily.reason !== 'off', ...status.freeDaily, available: false } : null;
    const freeLine = require('../bot/tariff-texts').freeDailyLine(fd);
    const reply = trial
      ? `${freeLine ? `${freeLine}\n\n` : ''}Sinov tarifidagi bepul huquqiy savollaringiz tugadi (Sinov bir martalik, yangilanmaydi).\n\nDavom etish uchun:\n${pack}\n${plan}\n\nOxirgi savolingiz bo'yicha hujjat kerak bo'lsa — pastdagi tugma. Avtomatik to'lov olinmaydi; to'lovni Telegram oynasida o'zingiz tasdiqlaysiz. Salomlashuv, menyu, /balance va yordam buyruqlari limit sarflamaydi.`
      : `Tarifingizdagi huquqiy chat limiti tugadi${status.limit ? ` (${status.used || status.limit}/${status.limit})` : ''}.\n\n${status.endsAt ? `Joriy davr ${tashkentDay(status.endsAt)} da tugaydi; yangi davr to'lov bilan boshlanadi — avtomatik to'lov olinmaydi. ` : ''}Davr tugaguncha: ${pack}\nYuqori tarifga o'tish: ${TARIFF_URL}`;
    return {
      handled: true,
      reply,
      action: 'quota_exceeded',
      escalate: false,
      meta: { intent: 'huquqiy_savol', plan: status.plan || null, limit: status.limit || 0, paidCredits: status.paidCredits || 0,
        freeDaily: fd ? { reason: fd.reason || null } : null },
    };
  };

  // The Telegram test account (src/bot/test-account.js): no daily limit or
  // credit, but its own total budget. Once that is spent no new AI call is
  // made for it - not even intent classification.
  const testBudgetSpent = () => ({
    handled: true,
    reply: `🧪 Test rejimi budjeti ($${testAccount.budgetUsd}) tugadi, shuning uchun yangi AI chaqiruvlari to'xtatildi. Rejimni davom ettirish yoki budjetni o'zgartirish administrator qarori bilan bo'ladi.`,
    action: 'test_budget_exhausted',
    escalate: false,
    meta: { intent: 'huquqiy_savol', testMode: { budgetUsd: testAccount.budgetUsd, spend: testAccount.spend } },
  });

  // Master Admin can pause automation for an individual conversation. The
  // bot still records the message in the normal request queue, but it does not
  // classify or answer on the user's behalf until automatic mode is restored.
  if (mode === 'human') {
    return {
      handled: true,
      reply: null,
      action: 'human_takeover',
      escalate: true,
      meta: { reason: 'conversation is in human takeover mode' },
    };
  }

  // Button-selected states already tell us the user's intent. Do not spend an
  // LLM call reclassifying a number, a document intake, or an advocate case.
  let intent;
  if (state === 'document_details' && docIntakeExpired(context)) {
    console.log('[TG-AGENT] document order intake expired; the message is handled as a new one');
    await setConversationState(chatId, 'idle', {});
    state = 'idle';
    context = {};
  }
  if (state === 'agent_answer' && context && context.runId) {
    // the agent asked a question (ask_user): this message is the answer
    intent = { intent: 'agent_answer', runId: String(context.runId), missing: [] };
  } else if (state === 'awaiting_attorney_choice' || state === 'attorney_problem') {
    intent = {
      intent: 'advokat_kerak',
      missing: [],
      legalField: String(context.legalField || ''),
      legalSubfield: String(context.fieldLabel || ''),
      region: String(context.region || ''),
    };
  } else if (state === 'document_details') {
    intent = { intent: 'hujjat_tayyorlash', missing: [] };
  } else if (state === 'legal_question_intake' && isUsefulCaseDescription(question)) {
    intent = { intent: 'huquqiy_savol', missing: [] };
  } else if (['attorney_intake', 'attorney_field', 'attorney_region', 'document_type', 'legal_question_intake'].includes(state)) {
    intent = { intent: 'noaniq', missing: [] };
  } else {
    // the matter's name, asked for after "yangi ish och" with no name (5 minutes; not a command itself)
    // a typed correction of a spoken name or note (2026-10-28, owner: "Pudratchi" heard as "Qudratxo'ja")
    const voiceFix = pendingVoiceWrite.get(String(chatId));
    pendingVoiceWrite.delete(String(chatId));
    const q = String(question).trim();
    const correction = voiceFix && !voice && Date.now() - voiceFix.at < 10 * 60 * 1000
      && !require('../matters/commands').parseCommand(q) && !/\?/u.test(q) && q.length >= 2 && q.length <= 300 && q.split(/\s+/u).length <= 40
      ? { intent: 'ish_amal', command: { action: 'correct', token: voiceFix.token }, missing: [] } : null;
    const waitingTitle = pendingMatterTitle.get(String(chatId));
    pendingMatterTitle.delete(String(chatId));
    const titleReply = waitingTitle && Date.now() - waitingTitle < 5 * 60 * 1000
      && !require('../matters/commands').parseCommand(question) && String(question).trim().length >= 2 && String(question).trim().length <= 160
      ? { intent: 'ish_amal', command: { action: 'create', title: String(question).replace(/\s+/gu, ' ').trim().replace(/[.!?]+$/u, '') }, missing: [] } : null;
    const deterministicIntent = correction || titleReply || classifyDeterministicIntent(question);
    if (deterministicIntent) {
      intent = deterministicIntent;
    } else {
      // Do not pay for an intent-model call when the user cannot receive a
      // generated legal answer. Deterministic conversations above remain
      // unlimited and cost-free.
      if (testAccount && testAccount.exhausted) return testBudgetSpent();
      try {
        const entitlement = D.answerStatus
          ? await D.answerStatus(chatId, who)
          : await telegramEconomy.getTelegramAnswerStatus(chatId, who);
        // the test account skips the limit and credits, not the
        // one-answer-at-a-time rule
        if (testAccount ? entitlement.pending : !entitlement.allowed) return paymentRequired(entitlement);
      } catch (error) {
        console.warn('[TG-AGENT] preflight entitlement check failed:', error.message);
        return {
          handled: true,
          reply: "AI huquqiy javob huquqingizni hozir tekshirib bo'lmadi. Iltimos, birozdan keyin qayta urinib ko'ring.",
          action: 'quota_unavailable',
          escalate: false,
          meta: { intent: 'huquqiy_savol' },
        };
      }
    try {
      intent = await classifyIntent(question, turns);
    } catch (e) {
      console.warn('[TG-AGENT] intent failed:', e.message);
      intent = { intent: 'huquqiy_savol', missing: [] };
    }
    }
  }

  const complete = async (result) => {
    try {
      await ensureTable();
      const nextState = result.meta && result.meta.conversationState
        ? result.meta.conversationState
        : (result.action === 'clarify' ? 'clarifying' : (result.escalate ? 'awaiting_lawyer' : 'idle'));
      await pool.query(`
        INSERT INTO tg_conversations (chat_id, last_intent, language, state, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (chat_id) DO UPDATE SET
          last_intent = EXCLUDED.last_intent,
          language = EXCLUDED.language,
          state = EXCLUDED.state,
          updated_at = NOW()
      `, [chatId, intent.intent, intent.language === 'ru' ? 'ru' : 'uz', nextState]);
    } catch (e) {
      console.warn('[TG-AGENT] conversation state update failed:', e.message);
    }
    if (D && D.recordAgentEvent) {
      try {
        await D.recordAgentEvent({
          telegramChatId: chatId,
          intent: intent.intent,
          action: result.action,
          legalField: result.meta && result.meta.legalField,
          status: result.handled ? 'completed' : 'failed',
          durationMs: Date.now() - started,
          metadata: result.meta || {},
        });
      } catch (e) {
        console.warn('[TG-AGENT] event telemetry failed:', e.message);
      }
    }
    // Shadow evaluation is intentionally detached from the production reply.
    // Hermes can time out, fail, or disagree without delaying or changing what
    // the Telegram user receives. Only redacted context is sent by the shadow
    // service, and its result is visible to Master Admins as telemetry.
    if (D && D.runShadowEvaluation && result.action === 'answered') {
      const shadowPayload = {
        chatId,
        text: question,
        turns,
        productionResult: result,
      };
      setImmediate(() => {
        let evaluation;
        try {
          evaluation = D.runShadowEvaluation(shadowPayload);
        } catch (error) {
          console.warn('[HERMES-SHADOW] detached evaluation failed:', error.message);
          return;
        }
        Promise.resolve(evaluation).catch(error => {
          console.warn('[HERMES-SHADOW] detached evaluation failed:', error.message);
        });
      });
    }
    return result;
  };

  const remember = async (replyText, nextClarify = 0) => {
    await saveConversation(
      chatId,
      [...turns, { role: 'user', text: question }, { role: 'ai', text: replyText }],
      nextClarify
    );
  };

  // an agent's question: "yo'q" / "нет" is an answer there, not a cancel (its own branch stops on "bekor")
  if (state !== 'idle' && state !== 'awaiting_attorney_choice' && state !== 'agent_answer' && CANCEL_RE.test(question)) {
    const reply = "Amal bekor qilindi. Kerakli xizmatni bosh menyudan qayta tanlashingiz mumkin.";
    await resetConversation(chatId);
    await remember(reply, 0);
    return complete({
      handled: true,
      reply,
      action: 'intake_cancelled',
      escalate: false,
      meta: { intent: intent.intent, conversationState: 'idle' },
    });
  }

  // Text cannot replace a required menu choice because that would reintroduce
  // fuzzy classification. Re-show the relevant deterministic menu instead.
  if (['attorney_intake', 'attorney_field', 'attorney_region', 'document_type'].includes(state)) {
    const normalizedState = state === 'attorney_intake' ? 'attorney_field' : state;
    const menu = normalizedState === 'document_type' ? 'document_type' : normalizedState;
    const reply = normalizedState === 'attorney_region'
      ? "Hududni quyidagi tugmalardan tanlang. Bekor qilish uchun “bekor” deb yozishingiz mumkin."
      : normalizedState === 'document_type'
        ? "Hujjat turini quyidagi tugmalardan tanlang. Bekor qilish uchun “bekor” deb yozishingiz mumkin."
        : "Huquq yo'nalishini quyidagi tugmalardan tanlang. Advokatlar yo'nalishsiz tavsiya qilinmaydi.";
    if (state === 'attorney_intake') await setConversationState(chatId, 'attorney_field', {});
    await remember(reply, 0);
    return complete({
      handled: true,
      reply,
      action: 'menu_selection_required',
      escalate: false,
      meta: { intent: intent.intent, menu, conversationState: normalizedState },
    });
  }

  if (state === 'legal_question_intake' && !isUsefulCaseDescription(question)) {
    const reply = "Iltimos, huquqiy vaziyatni aniqroq yozing: nima sodir bo'ldi, qachon va qanday natija xohlaysiz?";
    await remember(reply, clarifyCount);
    return complete({
      handled: true,
      reply,
      action: 'clarify',
      escalate: false,
      meta: { intent: 'huquqiy_savol', conversationState: 'legal_question_intake' },
    });
  }

  if (state === 'attorney_problem' && !isUsefulCaseDescription(question)) {
    const reply = "Advokatni masalangizga mos tanlash uchun muammoni kamida 1–3 gapda yozing: nima sodir bo'ldi, ish qaysi bosqichda va qanday yordam kerak?";
    await remember(reply, 0);
    return complete({
      handled: true,
      reply,
      action: 'attorney_problem_required',
      escalate: false,
      meta: { intent: 'advokat_kerak', conversationState: 'attorney_problem' },
    });
  }

  if (state === 'document_details' && !isUsefulCaseDescription(question)) {
    const reply = "Hujjat buyurtmasini yuristga yuborish uchun vaziyatni batafsilroq yozing: tomonlar, voqea, mavjud hujjatlar va muhim muddatlar.";
    await remember(reply, 0);
    return complete({
      handled: true,
      reply,
      action: 'clarify',
      escalate: false,
      meta: { intent: 'hujjat_tayyorlash', conversationState: 'document_details' },
    });
  }

  // ── Social ──────────────────────────────────────────────────────────────
  // The initial recommendation never contains a phone. A numbered choice is
  // treated as explicit consent to reveal that one public directory contact;
  // it does not authorize sharing the user's case or identity with anyone.
  if (state === 'awaiting_attorney_choice') {
    const options = Array.isArray(context && context.attorneyOptions) ? context.attorneyOptions.slice(0, 3) : [];

    if (ATTORNEY_COMPARE_RE.test(question) && options.length) {
      const reply = formatAttorneyComparison(options, context && context.criteria);
      await remember(reply, 0);
      return complete({
        handled: true,
        reply,
        action: 'attorney_compare',
        escalate: false,
        meta: { intent: 'advokat_kerak', conversationState: 'awaiting_attorney_choice' },
      });
    }

    if (ATTORNEY_RESTART_RE.test(question)) {
      const reply = "Albatta. Yangi qidiruv uchun huquq yo'nalishini qayta tanlang:";
      await setConversationState(chatId, 'attorney_field', {});
      await remember(reply, 0);
      return complete({
        handled: true,
        reply,
        action: 'attorney_intake_started',
        escalate: false,
        meta: { intent: 'advokat_kerak', conversationState: 'attorney_field' },
      });
    }

    const choice = parseAttorneyChoice(question, options);
    if (choice && choice.cancelled) {
      const reply = "Tushunarli. Hech qaysi advokatning aloqa raqami ochilmadi. Keyinroq kerak bo'lsa yana yozishingiz mumkin.";
      await setConversationState(chatId, 'idle', {});
      await remember(reply, 0);
      return complete({ handled: true, reply, action: 'attorney_contact_cancelled', escalate: false, meta: { intent: 'advokat_kerak' } });
    }
    if (!options.length) {
      const reply = "Oldingi advokat tanlovi eskirgan. Yangi qidiruv uchun huquq yo'nalishini tanlang:";
      await setConversationState(chatId, 'attorney_field', {});
      await remember(reply, 0);
      return complete({
        handled: true,
        reply,
        action: 'attorney_intake_started',
        escalate: false,
        meta: { intent: 'advokat_kerak', conversationState: 'attorney_field' },
      });
    }
    if (!choice || !choice.option) {
      const reply = `Aloqa raqamini olish uchun 1 dan ${options.length} gacha bo'lgan raqamni yuboring. Solishtirish uchun “qaysi biri mos?”, yangi qidiruv uchun “mezonni o'zgartirish”, bekor qilish uchun “yo'q” deb yozing.`;
      await remember(reply, 0);
      return complete({
        handled: true,
        reply,
        action: 'attorney_choice_required',
        escalate: false,
        meta: { intent: 'advokat_kerak', conversationState: 'awaiting_attorney_choice' },
      });
    }

    let contact = null;
    if (D && D.getAttorneyContact) {
      try {
        contact = await D.getAttorneyContact({ telegramChatId: chatId, attorneyRef: choice.option.ref });
      } catch (error) {
        console.warn('[TG-AGENT] attorney contact lookup failed:', error.message);
      }
    }
    if (!contact || !contact.contact_phone) {
      const reply = "Tanlangan advokatning aloqa raqamini hozir rasmiy manbadan qayta tasdiqlab bo'lmadi. Murojaatingiz Master Adminga yuborildi; tekshirilgach shu yerda xabar beramiz.";
      await setConversationState(chatId, 'awaiting_lawyer', {});
      await remember(reply, 0);
      return complete({ handled: true, reply, action: 'attorney_contact_unavailable', escalate: true, meta: { intent: 'advokat_kerak', attorneyRef: choice.option.ref } });
    }

    const reply = [
      `Siz *${contact.full_name || choice.option.name}*ni tanladingiz.`,
      contact.organization_name ? `Advokatlik tuzilmasi: ${contact.organization_name}` : '',
      `Telefon: *${contact.contact_phone}*`,
      contact.source_name ? `Manba: ${contact.source_name}` : '',
      "Sizning shaxsiy ma'lumotlaringiz va murojaat matningiz advokatga yuborilmadi. JuristAI xizmat narxini belgilamaydi va narx bo'yicha muzokara olib bormaydi.",
    ].filter(Boolean).join('\n');
    await setConversationState(chatId, 'idle', {});
    await remember(reply, 0);
    return complete({ handled: true, reply, action: 'attorney_contact_shared', escalate: false, meta: { intent: 'advokat_kerak', attorneyRef: choice.option.ref } });
  }

  if (intent.intent === 'salomlashuv') {
    const reply = intent.kind === 'thanks'
      ? 'Arzimaydi! 🙌 Yana savolingiz bo\'lsa — yozing.'
      : `Assalomu alaykum${firstName ? ', ' + firstName : ''}! 👋\n\nMen JuristAI — O'zbekiston qonunchiligi bo'yicha yordamchiman.\n\nHuquqiy savolingizni yozing: vaziyatni qisqacha tushuntiring, men amaldagi qonun asosida javob beraman.`;
    await resetClarify(chatId);
    return complete({ handled: true, reply, action: 'greeting', escalate: false, meta: { intent: intent.intent } });
  }

  // Identity/capability questions are product FAQ, not legal questions. They
  // must never enter RAG or acquire unrelated statute citations.
  if (intent.intent === 'bot_haqida') {
    const reply = "Men inson yurist yoki advokat emasman. Men JuristAI — O'zbekiston qonunchiligi bo'yicha ma'lumot beruvchi AI yordamchiman.\n\nQonunchilik manbalari asosida tushuntirish beraman, lekin sudda vakillik qilmayman va javobim rasmiy yuridik xulosa hisoblanmaydi. Huquqiy vaziyatingizni yozsangiz, qaysi yo'l tutish mumkinligini tushuntiraman.";
    await remember(reply, clarifyCount);
    return complete({ handled: true, reply, action: 'identity', escalate: false, meta: { intent: intent.intent } });
  }

  // ── Account actions the bot does itself (balance, plans, recent questions,
  // linking, the app link, what it can do). Read-only, no AI call, no quota;
  // a payment or a plan change stays a link the person confirms on the site.
  if (intent.intent === 'hisob_amal' && intent.action) {
    const tools = require('./account-tools');
    const toolLang = intent.language === 'ru' || /[\u0400-\u04ff]/u.test(question) ? 'ru' : 'uz';
    try {
      const out = await tools.runAccountTool(intent.action, { chatId, who: who || {}, lang: toolLang });
      await remember(out.reply, 0);
      return complete({ handled: true, reply: out.reply, action: out.action, escalate: false, meta: { intent: intent.intent, tool: intent.action, lang: toolLang } });
    } catch (e) {
      console.warn('[TG-AGENT] account tool failed:', intent.action, e.message);
      const reply = toolLang === 'ru' ? 'Не удалось получить данные аккаунта. Попробуйте чуть позже или откройте приложение.' : "Akkaunt ma'lumotini hozir olib bo'lmadi. Birozdan keyin qayta urinib ko'ring yoki ilovani oching.";
      return complete({ handled: true, reply, action: 'tool_failed', escalate: false, meta: { intent: intent.intent, tool: intent.action } });
    }
  }

  // ── Matters by voice or text (src/matters/commands.js): the linked account's
  // own matters through the matter store; closing or reopening is confirmed
  // with a button (src/bot/bot.js mtc_). No AI call, no quota.
  // ── Agent tasks in the bot (src/bot/agent-runs.js): the planner service as the linked account
  if (intent.intent === 'agent_task' || intent.intent === 'agent_answer') {
    const agentRuns = require('../bot/agent-runs');
    const lang = /[\u0400-\u04ff]/u.test(question) ? 'ru' : 'uz';
    const R = lang === 'ru';
    const account = await require('../bot/telegram-roles').getLinkedAccount(pool, chatId, who && who.telegramUserId != null && Number(chatId) > 0 ? who.telegramUserId : null).catch(() => null);
    const service = require('./planner-routes').plannerService();
    if (intent.intent === 'agent_answer') await setConversationState(chatId, 'idle', {});
    if (!account || !service) {
      const reply = !account ? require('../matters/commands').texts(lang).noLink : (R ? 'Агент сейчас недоступен.' : "Agent hozir mavjud emas.");
      await remember(reply, 0);
      return complete({ handled: true, reply, action: 'agent_unavailable', escalate: false, meta: { intent: intent.intent } });
    }
    try {
      if (intent.intent === 'agent_answer') {
        if (/^(?:bekor|bekor qil|to'xtat|отмена|стоп)[.!]?$/iu.test(question.trim())) {
          await service.cancel(intent.runId, account.id);
          const reply = R ? 'Задача остановлена.' : "Topshiriq to'xtatildi.";
          return complete({ handled: true, reply, action: 'agent_cancelled', escalate: false, meta: { intent: intent.intent } });
        }
        await service.answer(intent.runId, account.id, question);
        const reply = R ? 'Ответ принят, агент продолжает. Результат придёт сюда.' : 'Javob qabul qilindi, agent davom etmoqda. Natija shu yerga keladi.';
        return complete({ handled: true, reply, action: 'agent_answered', escalate: false, meta: { intent: intent.intent } });
      }
      const out = await service.plan({ adminId: account.id, task: intent.task, matterId: lastMatterByChat.get(String(chatId)) || null, channel: 'telegram', telegram: { chatId } });
      const reply = agentRuns.planText(out, lang);
      await remember(reply, 0);
      return complete({ handled: true, reply, action: 'tool_agent_plan', escalate: false, meta: { intent: intent.intent, runId: out.runId, lang } });
    } catch (e) {
      const reply = e && e.status && e.message ? e.message : (R ? 'Не удалось. Попробуйте позже.' : "Bajarib bo'lmadi. Birozdan keyin urinib ko'ring.");
      if (!(e && e.status)) console.warn('[TG-AGENT] agent task failed:', e && e.message);
      return complete({ handled: true, reply, action: 'agent_failed', escalate: false, meta: { intent: intent.intent } });
    }
  }

  // ── A page of the app (V5): its link and a button; counted as codes only
  // (src/voice/command-events.js). No AI call, no quota, nothing done here.
  if (intent.intent === 'ilova_sahifa' && intent.page) {
    const page = intent.page;
    const R = page.lang === 'ru';
    // "hujjatlarim": the list itself here, with a button a document (src/bot/telegram-library.js), not a link
    if (page.kind === 'open' && page.action === 'documents') {
      const lib = require('../bot/telegram-library');
      const account = await require('../bot/telegram-roles').getLinkedAccount(pool, chatId, who && who.telegramUserId != null && Number(chatId) > 0 ? who.telegramUserId : null).catch(() => null);
      require('../voice/command-events').note(pool, { place: 'telegram', kind: 'open', action: 'documents', outcome: account ? 'run' : 'shown', via: voice ? 'voice' : 'text', lang: page.lang });
      if (!account) {
        const reply = lib.T(page.lang).noLink;
        await remember(reply, 0);
        return complete({ handled: true, reply, action: 'documents_no_link', escalate: false, meta: { intent: intent.intent } });
      }
      const out = await lib.listFor(pool, account.id, page.lang);
      await remember(out.reply, 0);
      return complete({ handled: true, reply: out.reply, action: 'tool_documents_list', escalate: false, meta: { intent: intent.intent, docs: out.docs, url: out.url, lang: page.lang } });
    }
    const url = `${String(process.env.APP_URL || 'https://juristai.uz').replace(/\/+$/u, '')}${require('../voice/commands').appPath(page)}`;
    const reply = page.kind === 'blocked'
      ? (R ? `Это действие не выполняется голосом или в боте — его делают сами на странице:\n${url}` : `Bu amal ovoz bilan yoki botda bajarilmaydi — uni sahifada o'zingiz qilasiz:\n${url}`)
      : `${page.label}\n${url}`;
    require('../voice/command-events').note(pool, { place: 'telegram', kind: page.kind, action: page.action, outcome: 'shown', via: voice ? 'voice' : 'text', lang: page.lang });
    await remember(reply, 0);
    return complete({ handled: true, reply, action: 'tool_open_page', escalate: false, meta: { intent: intent.intent, page: page.action, url, lang: page.lang } });
  }

  if (intent.intent === 'ish_amal' && intent.command) {
    const commands = require('../matters/commands');
    const cmdLang = /[\u0400-\u04ff]/u.test(question) ? 'ru' : 'uz';
    try {
      const account = await require('../bot/telegram-roles').getLinkedAccount(pool, chatId, who && who.telegramUserId != null && Number(chatId) > 0 ? who.telegramUserId : null);
      if (!account) {
        const reply = commands.texts(cmdLang).noLink;
        await remember(reply, 0);
        return complete({ handled: true, reply, action: 'matter_no_link', escalate: false, meta: { intent: intent.intent } });
      }
      const store = matterStore();
      const ug = userGlossary();
      const out = intent.command.action === 'correct'
        ? (await commands.correctPending(intent.command.token, question, { adminId: account.id, store, lang: cmdLang })) || { action: 'matter_confirm_expired', reply: commands.texts(cmdLang).expired }
        // a spoken create / note is shown as heard and confirmed first, with the person's own glossary's suggestion
        : await commands.runCommand(intent.command, { adminId: account.id, store, lang: cmdLang, lastId: lastMatterByChat.get(String(chatId)) || null,
          voice: !!voice, suggest: (t) => ug.suggest(account.id, t) });
      if (out.learn) await ug.learn(account.id, out.learn).catch(() => {});
      if (out.matterId) lastMatterByChat.set(String(chatId), out.matterId);
      if (out.needsTitle) pendingMatterTitle.set(String(chatId), Date.now());
      require('../voice/command-events').note(pool, { place: 'telegram', kind: 'matter', action: intent.command.action, outcome: out.confirm || out.needsTitle ? 'ask' : 'run', via: voice ? 'voice' : 'text', lang: cmdLang });
      if (out.confirm && voice && (out.confirm.action === 'create' || out.confirm.action === 'note')) pendingVoiceWrite.set(String(chatId), { token: out.confirm.token, at: Date.now() });
      await remember(out.reply, 0);
      // "ishlarim": the matters this account is a client of come as one button (src/bot/telegram-portal.js)
      const portalCount = intent.command.action === 'list' && !out.confirm ? await require('../bot/telegram-portal').clientCount(pool, account.id) : 0;
      return complete({ handled: true, reply: out.reply, action: out.confirm ? 'tool_matter_confirm' : out.action, escalate: false,
        meta: { intent: intent.intent, command: intent.command.action, lang: cmdLang, token: out.confirm ? out.confirm.token : undefined, alt: out.confirm && out.confirm.alt ? out.confirm.alt : undefined, portalCount: portalCount || undefined } });
    } catch (e) {
      console.warn('[TG-AGENT] matter command failed:', intent.command.action, e.message);
      const reply = e && e.status && e.message ? e.message : (cmdLang === 'ru' ? 'Не удалось выполнить команду. Попробуйте ещё раз.' : "Buyruqni bajarib bo'lmadi. Qayta urinib ko'ring.");
      return complete({ handled: true, reply, action: 'matter_failed', escalate: false, meta: { intent: intent.intent } });
    }
  }

  // ── Account and authentication support ─────────────────────────────────
  if (intent.intent === 'hisob_yordam') {
    const reply = "Ro'yxatdan o'tish, kirish, OTP va parolni tiklash uchun @" + require('../config/bot-usernames').AUTH_BOT_USERNAME + " yordam beradi.\n\nBotni ochib, kerakli amalni tanlang. Bu bot esa faqat huquqiy savollar uchun ishlaydi.";
    await remember(reply, 0);
    return complete({ handled: true, reply, action: 'account_help', escalate: false, meta: { intent: intent.intent } });
  }

  // ── Paid document preparation ──────────────────────────────────────────
  if (intent.intent === 'hujjat_tayyorlash') {
    if (state !== 'document_details') {
      const reply = "Hujjatni ikki yo'l bilan tayyorlash mumkin: 🤖 AI loyiha darhol, Word faylda; 👨‍⚖️ yoki yurist - narxni yurist belgilaydi, rozilik berguningizcha to'lov yo'q. Kerakli hujjat turini quyidagi tugmalardan tanlang:";
      await setConversationState(chatId, 'document_type', {});
      await remember(reply, 0);
      return complete({
        handled: true,
        reply,
        action: 'document_intake_started',
        escalate: false,
        meta: { intent: intent.intent, conversationState: 'document_type' },
      });
    }

    const serviceSlug = String(context.serviceSlug || detectServiceSlug(question));
    const documentTypeLabel = String(context.documentTypeLabel || 'Yuridik hujjat');
    const caseSummary = [context.caseSummary, question].filter(Boolean).join('\n\nQo\'shimcha ma\'lumot:\n');
    const reply = `*${documentTypeLabel}* bo'yicha ma'lumotlaringiz qabul qilindi va yuristga yuborildi. Yurist narx va muddatni belgilaydi - rozilik berguningizcha to'lov yo'q, javob shu yerga keladi.`;
    await remember(reply, 0);
    return complete({
      handled: true,
      reply,
      action: 'paid_service',
      escalate: true,
      meta: {
        intent: intent.intent,
        serviceSlug,
        documentTypeLabel,
        category: String(context.category || 'Boshqa'),
        intakeClassified: true,
        paidService: true,
        requiresLawyerApproval: true,
        caseSummary,
        sourceQuestion: String(context.caseSummary || ''),
        sourceLegalAnswer: String(context.sourceLegalAnswer || ''),
        selectedNextAction: String(context.selectedNextAction || documentTypeLabel),
      },
    });
  }

  // ── Verified attorney matching ─────────────────────────────────────────
  if (intent.intent === 'advokat_kerak') {
    // A generic "Menga yurist kerak" is not evidence of legal specialism or
    // location. Begin deterministic intake instead of forcing the classifier
    // to invent a field and presenting arbitrary directory entries.
    if (state !== 'attorney_problem') {
      const reply = "Mos advokatni topish uchun avval huquq yo'nalishi va hududni tanlash, keyin muammoni qisqacha yozish kerak. Huquq yo'nalishini tanlang:";
      await setConversationState(chatId, 'attorney_field', {});
      await remember(reply, 0);
      return complete({
        handled: true,
        reply,
        action: 'attorney_intake_started',
        escalate: false,
        meta: { intent: intent.intent, conversationState: 'attorney_field' },
      });
    }

    const legalField = String(context.legalField || '');
    const fieldLabel = String(context.fieldLabel || '');
    const region = String(context.region || '');
    const regionLabel = String(context.regionLabel || (region || 'Barcha hududlar'));
    const category = String(context.category || 'Boshqa');

    if (!legalField || context.needsHumanFieldReview) {
      const reply = "Huquq yo'nalishi aniq tanlanmagani uchun tasodifiy advokat tavsiya qilmayman. Muammo tavsifi Master Adminga yuborildi; yo'nalish tekshirilgach mos mutaxassislar shu yerda taklif qilinadi.";
      await remember(reply, 0);
      await setConversationState(chatId, 'awaiting_lawyer', {
        attorneyIntake: { fieldLabel, region, regionLabel, problem: question },
      });
      return complete({
        handled: true,
        reply,
        action: 'attorney_request',
        escalate: true,
        meta: { intent: intent.intent, legalField: '', region, category, attorneyIds: [] },
      });
    }

    let attorneys = [];
    if (D.findAttorneys) {
      try {
        attorneys = await D.findAttorneys({
          query: question,
          legalField,
          legalSubfield: fieldLabel,
          region,
          strictField: Boolean(context.strictField),
          strictRegion: Boolean(context.strictRegion),
          limit: 3,
        });
      } catch (e) {
        console.warn('[TG-AGENT] attorney matching failed:', e.message);
      }
    }

    if (attorneys.length) {
      const attorneyOptions = attorneys.slice(0, 3).map((item, index) => ({
        index: index + 1,
        ref: item.contact_ref || `local:${item.id}`,
        name: item.full_name,
        organization: item.organization_name || '',
        region: item.region || '',
        licenseNumber: item.license_number || '',
        reasons: Array.isArray(item.match_reasons) ? item.match_reasons : [],
        practices: Array.isArray(item.practice_areas)
          ? item.practice_areas.map(area => area.name_uz).filter(Boolean).slice(0, 3)
          : [],
      }));
      const criteria = { fieldLabel, regionLabel, legalField, region, problem: question };
      const reply = `Tanlangan mezonlar: *${fieldLabel} · ${regionLabel}*.\n\nRasmiy litsenziyasi faol va shu mezonlarga mos kelgan advokatlar:\n\n${formatAttorneyRecommendations(attorneys)}\n\nBu tartib xizmat sifatiga shaxsiy kafolat emas; u rasmiy yo'nalish va hudud mosligiga asoslangan. Solishtirish uchun “qaysi biri mos?” deb yozing.\n\nTelefon raqami faqat aniq tanlovingizdan keyin ochiladi. Bog'lanmoqchi bo'lgan advokat raqamini yuboring: masalan, *1*.\n\nJuristAI xizmat narxini belgilamaydi va narx bo'yicha muzokara olib bormaydi.`;
      await remember(reply, 0);
      await setConversationState(chatId, 'awaiting_attorney_choice', { attorneyOptions, criteria });
      return complete({
        handled: true,
        reply,
        action: 'attorney_matches',
        escalate: false,
        meta: {
          intent: intent.intent,
          legalField,
          region,
          fieldLabel,
          category,
          intakeClassified: true,
          attorneyIds: attorneys.map(item => item.id),
          attorneyRefs: attorneyOptions.map(item => item.ref),
          conversationState: 'awaiting_attorney_choice',
        },
      });
    }

    const reply = `Hozircha *${fieldLabel} · ${regionLabel}* mezonlari bo'yicha litsenziyasi tasdiqlangan mos advokat topilmadi. Murojaatingiz Master Adminga yuborildi — mezonlar qo'lda tekshirilgach shu yerda xabar beramiz.\n\nJuristAI advokat xizmatlari narxini belgilamaydi va narx bo'yicha muzokara olib bormaydi.`;
    await remember(reply, 0);
    await setConversationState(chatId, 'idle');
    return complete({
      handled: true,
      reply,
      action: 'attorney_request',
      escalate: true,
      meta: { intent: intent.intent, legalField, region, fieldLabel, category, intakeClassified: true, attorneyIds: [] },
    });
  }

  // ── Wants a human ───────────────────────────────────────────────────────
  if (intent.intent === 'yurist_kerak') {
    return complete({
      handled: true,
      reply: '👨‍⚖️ Tushunarli — murojaatingiz yuristga yuborildi.\n\nMutaxassis ko\'rib chiqib, shu yerda javob beradi. Kutib turing.',
      action: 'escalate',
      escalate: true,
      meta: { intent: intent.intent },
    });
  }

  // ── Off-topic ───────────────────────────────────────────────────────────
  if (intent.intent === 'mavzudan_tashqari') {
    const reply = 'Men faqat O\'zbekiston qonunchiligi bo\'yicha yordam bera olaman. 🙏\n\nHuquqiy savolingiz bo\'lsa — bemalol yozing.';
    await remember(reply, clarifyCount);
    return complete({ handled: true, reply, action: 'offtopic', escalate: false, meta: { intent: intent.intent } });
  }

  // ── Too vague → ask ONE targeted question, but never loop forever ───────
  if (intent.intent === 'noaniq' && intent.missing.length && clarifyCount < MAX_CLARIFY) {
    const asks = intent.missing.map((m, i) => `${i + 1}. ${m}`).join('\n');
    const reply = `Savolingizga aniq javob berishim uchun quyidagilarni bilishim kerak:\n\n${asks}\n\nShularni yozib yuboring — keyin qonun asosida javob beraman.`;
    await remember(reply, clarifyCount + 1);
    return complete({ handled: true, reply, action: 'clarify', escalate: false, meta: { intent: intent.intent, missing: intent.missing } });
  }

  // ── Answer ──────────────────────────────────────────────────────────────
  if (testAccount && testAccount.exhausted) return complete(testBudgetSpent());
  const quota = testAccount
    ? await claimTestAiAnswer(chatId)
    : D.claimDailyAnswer
      ? await D.claimDailyAnswer(chatId, who)
      : await claimDailyAiAnswer(chatId, who);

  if (!quota.allowed) {
    if (!quota.unavailable) return complete(paymentRequired(quota));
    const reply = "AI huquqiy javob huquqingizni hozir tekshirib bo'lmadi. Iltimos, birozdan keyin qayta urinib ko'ring.";
    return complete({
      handled: true,
      reply,
      action: 'quota_unavailable',
      escalate: false,
      meta: { intent: intent.intent, freeLimit: quota.limit, paidCredits: quota.paidCredits || 0 },
    });
  }

  let answer;
  const groundedQuestion = state === 'clarifying'
    ? buildClarifiedQuestion(question, turns)
    : question;
  try {
    answer = await generateAnswer(groundedQuestion, turns);
  } catch (e) {
    if (D.releaseDailyAnswer) await D.releaseDailyAnswer(chatId, quota).catch(() => {});
    else await releaseDailyAiAnswer(chatId, quota);
    console.error('[TG-AGENT] answer generation failed:', e.message);
    return skip('generation failed: ' + e.message);
  }

  if (!answer.text || answer.text.length < 20) {
    if (D.releaseDailyAnswer) await D.releaseDailyAnswer(chatId, quota).catch(() => {});
    else await releaseDailyAiAnswer(chatId, quota);
    return skip('empty answer');
  }

  // Every critical claim had to be withheld (or the answer was cut off) and
  // little else was left: this is not an answer. The credit is returned, the user is told plainly, and
  // a lawyer takes the question.
  if (answer.substantive === false) {
    if (D.releaseDailyAnswer) await D.releaseDailyAnswer(chatId, quota).catch(() => {});
    else await releaseDailyAiAnswer(chatId, quota);
    const reply = ((answer.meta && answer.meta.lang) === 'ru'
      ? 'Я не смог подтвердить по источнику правовое основание или точные данные ответа (статья, срок, сумма, расчёт), поэтому не отправляю предположительный ответ. Ваш вопрос передан юристу. Кредит за этот ответ не списан.'
      : "Savolingiz bo'yicha javobning huquqiy asosi yoki aniq ma'lumotlarini (modda, muddat, summa, hisoblash) manbada tasdiqlay olmadim, shuning uchun taxminiy javob yubormayman. Savolingiz yuristga yuborildi. Bu javob uchun AI kreditingiz hisobdan yechilmadi.")
      + (answer.text.includes('⚠️') ? `\n\n${answer.text.slice(answer.text.indexOf('⚠️')).trim()}` : '');
    console.log(`[TG-AGENT] chat=${chatId} claims unverified, nothing substantive — escalated, credit released`);
    return complete({
      handled: true,
      reply,
      action: 'escalate',
      escalate: true,
      meta: { intent: intent.intent, ...answer.meta, confidence: 'low', creditReleased: true, ms: Date.now() - started },
    });
  }

  const lowConfidence = answer.confidence === 'low' && ESCALATE_WEAK;

  // A low-confidence answer is still shown — with an honest banner — because
  // silence helps nobody. What changes is that it is labelled as preliminary
  // and a human is put on it.
  const ru = (answer.meta && answer.meta.lang) === 'ru';
  const reasons = answer.meta && (ru ? answer.meta.lowReasonsRu : answer.meta.lowReasons);
  const banner = !lowConfidence ? '' : ru
    ? `\n\n⚠️ _Это предварительный ответ: ${(reasons && reasons.length ? reasons : ['некоторые нормы не удалось подтвердить по проверенным источникам']).join('; ')}. Юрист проверит и уточнит._`
    : `\n\n⚠️ _Bu dastlabki javob: ${(reasons && reasons.length ? reasons : ["ba'zi normalarni tekshirilgan manbalardan tasdiqlay olmadim"]).join('; ')}. Yurist ko'rib chiqib, aniqlashtiradi._`;

  // in test mode only: why the claim check did not run, for the master
  const guardMeta = answer.meta && answer.meta.claimGuard;
  const guardWhy = guardMeta && guardMeta.status === 'unverified' && guardMeta.reason
    ? `\n🔬 Tekshiruvchi ishlamadi, sababi: ${String(guardMeta.reason).replace(/[*_`\[\]]/gu, '').slice(0, 160)}`
    : '';
  // today's free question (B1): what a second question today would draw on; a spoken question is answered in text
  const freeNote = () => {
    const n = quota.limit || 1;
    const more = quota.more || {};
    const next = more.trial > 0
      ? (ru ? ` Ещё вопрос сегодня — из ${more.trial} вопросов тарифа Sinov.` : ` Bugun yana so'rasangiz, Sinovdagi ${more.trial} ta savoldan ishlatiladi.`)
      : more.oneTime > 0
        ? (ru ? ` Ещё вопрос сегодня — из купленного пакета (${more.oneTime}).` : ` Bugun yana so'rasangiz, sotib olingan paketdan (${more.oneTime} ta) ishlatiladi.`)
        : (ru ? ` Ещё сегодня: пакет из 5 вопросов (кнопка ниже) или тариф: ${TARIFF_URL}` : ` Bugun yana kerak bo'lsa: 5 ta savol paketi (pastdagi tugma) yoki tarif: ${TARIFF_URL}`);
    const spoken = voice ? (ru ? ' Ответ на бесплатный вопрос приходит текстом.' : ' Bepul savolga javob matn ko\'rinishida keladi.') : '';
    return (ru ? `\n\n🎁 Бесплатный вопрос на сегодня использован (${n} в день). Завтра будет снова.` : `\n\n🎁 Bugungi bepul savolingiz ishlatildi (kuniga ${n} ta). Ertaga yana beriladi.`) + next + spoken;
  };
  const allowance = quota.dailyFree
    ? freeNote()
    : quota.source === 'test'
    ? `\n\n${testModeNote(testAccount, currentRequestSpend())}${guardWhy}`
    : quota.source === 'paid'
    ? (ru ? `\n\n🎟 Использован ранее купленный кредит. Осталось кредитов: ${quota.paidCredits || 0}.` : `\n\n🎟 Oldin sotib olingan javob krediti ishlatildi. Qolgan kreditlar: ${quota.paidCredits || 0}.`)
    : quota.oneTime
      ? (ru ? `\n\n🎟 Из купленного пакета: осталось ${quota.remaining} вопросов (без срока).` : `\n\n🎟 Sotib olingan paketdan: yana ${quota.remaining} ta savol qoldi (muddatsiz).`)
    : quota.source === 'staff' || quota.legacy
      ? ''
      : quota.kind === 'trial' || quota.plan === 'sinov'
        ? (quota.remaining > 0
          ? (ru ? `\n\n🎁 Sinov: осталось ${quota.remaining} правовых вопроса (разово, не обновляется).` : `\n\n🎁 Sinov: yana ${quota.remaining} ta huquqiy savol qoldi (bir martalik, yangilanmaydi).`)
          : (ru ? `\n\n🎁 Вопросы тарифа Sinov закончились. Дальше: пакет из 5 вопросов (кнопка ниже) или тариф: ${TARIFF_URL}`
            : `\n\n🎁 Sinovdagi huquqiy savollar tugadi. Davom etish: 5 ta savol paketi (pastdagi tugma) yoki tarif: ${TARIFF_URL}`))
        : (ru
          ? `\n\n📊 ${quota.plan ? quota.plan[0].toUpperCase() + quota.plan.slice(1) : 'Тариф'}: осталось ${quota.remaining} правовых вопросов${quota.endsAt ? ` (период до ${tashkentDay(quota.endsAt)})` : ''}.`
          : `\n\n📊 ${quota.plan ? quota.plan[0].toUpperCase() + quota.plan.slice(1) : 'Tarif'}: yana ${quota.remaining} ta huquqiy savol${quota.endsAt ? ` (davr ${tashkentDay(quota.endsAt)} gacha)` : ''}.`);
  const nextActions = buildLegalNextActions({
    question: groundedQuestion,
    answer: answer.text,
    topic: answer.meta && answer.meta.topic,
  });
  const nextQuestions = (answer.meta && Array.isArray(answer.meta.followUpQuestions) ? answer.meta.followUpQuestions : []).slice(0, 2);
  const nextQuestionsText = nextQuestions.length
    ? `\n\n💬 ${ru ? 'Можно также спросить:' : "Yana so'rashingiz mumkin:"}\n${nextQuestions.map(q => `• ${q}`).join('\n')}`
    : '';
  const reply = stripModelDisclaimer(answer.text) + nextQuestionsText + banner + (ru ? DISCLAIMER_RU : DISCLAIMER) + allowance;

  await remember(answer.text, 0);
  await setConversationState(chatId, 'awaiting_next_action', {
    nextActionQuestion: groundedQuestion,
    nextActionAnswer: answer.text,
    nextActionTopic: answer.meta && answer.meta.topic,
    nextActions,
  });
  console.log(`[TG-AGENT] chat=${chatId} intent=${intent.intent} path=${answer.meta.path} conf=${answer.confidence} ${Date.now() - started}ms`);

  return complete({
    handled: true,
    reply,
    action: 'answered',
    escalate: lowConfidence,
    meta: {
      intent: intent.intent,
      ...answer.meta,
      confidence: answer.confidence,
      freeLimit: quota.limit,
      entitlementSource: quota.source,
      reservationId: quota.reservationId,
      // today's free question: answered in text only, and the question pack is offered when nothing else is left for today
      dailyFree: !!quota.dailyFree,
      packOffer: !!quota.dailyFree && !((quota.more || {}).trial > 0) && !((quota.more || {}).oneTime > 0),
      paidCredits: quota.paidCredits || 0,
      ...(testAccount ? { testMode: { until: testAccount.until, budgetUsd: testAccount.budgetUsd, spentBeforeUsd: testAccount.spend.committedUsd } } : {}),
      nextActions,
      // the last Sinov question: the bot adds the one-time question pack to the buttons
      trialSpent: !quota.oneTime && (quota.kind === 'trial' || quota.plan === 'sinov') && quota.source === 'tariff' && Number(quota.remaining) === 0,
      conversationState: 'awaiting_next_action',
      ms: Date.now() - started,
    },
  });
}

/**
 * The answer's Markdown in the form Telegram's legacy Markdown shows
 * (2026-10-13: "[**Об обществах ... (ЗРУ-1137)**](url)" arrived with the
 * asterisks as text - Telegram does not parse bold inside a link label, and
 * its bold is one asterisk, not two):
 *   [**label**](url) -> [label](url)   (no * or _ inside a link label)
 *   **bold**         -> *bold*
 */
function toTelegramMarkdown(text = '') {
  return String(text || '')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/gu, (m, label, url) => `[${label.replace(/[*_]/gu, '').trim()}](${url})`)
    .replace(/\*\*([^*\n]+?)\*\*/gu, '*$1*')
    // a quote of the law: Telegram's Markdown has no blockquote
    .replace(/^[ \t]*>[ \t]?/gmu, '▎ ');
}

/** Split a reply that exceeds Telegram's message limit, preferring paragraph breaks. */
function splitForTelegram(text, limit = TG_LIMIT) {
  const s = toTelegramMarkdown(text);
  if (s.length <= limit) return [s];
  const parts = [];
  let rest = s;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf('\n\n', limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf('\n', limit);
    if (cut < limit * 0.5) cut = rest.lastIndexOf(' ', limit);
    if (cut < limit * 0.5) cut = limit;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

module.exports = {
  docIntakeExpired,
  initTelegramAgent,
  telegramAnswerMaxTokens,
  stripModelDisclaimer,
  handleUserMessage,
  splitForTelegram,
  toTelegramMarkdown,
  isReady,
  // exported for tests
  classifyIntent,
  classifyDeterministicIntent,
  isAccountRequest,
  formatSources,
  formatAttorneyRecommendations,
  detectServiceSlug,
  loadConversation,
  saveConversation,
  resetConversation,
  setConversationState,
  claimDailyAiAnswer,
  finalizeDailyAiAnswer,
  releaseDailyAiAnswer,
  FREE_AI_LIMIT,
  DAILY_AI_LIMIT,
};
