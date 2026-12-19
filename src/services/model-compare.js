'use strict';

/**
 * Model comparison (2026-12-19, owner: "Test Luna and Terra" before any switch
 * from DeepSeek; $10 000 of OpenAI credits until 2027-12-18). Evaluation only,
 * master only, one run at a time; nothing in the answer pipeline uses it.
 *
 * What runs, all on synthetic material (no client data):
 *   chat      15 questions of the answer evaluation set (docs/quality/answer-eval/cases.json:
 *             Uzbek Latin, Cyrillic and Russian), each asked through the REAL
 *             POST /api/legal-chat of this server, as the master who started the run, with
 *             the master's test model header (src/ai/test-model.js): the whole request -
 *             planner, answer, Lex cross-check, claim guard - runs on that one model, and
 *             the answer cache is neither read nor written. Scored by the evaluation set's
 *             own checks (src/eval/answer-score.js) and by a blind judge.
 *   contracts 3 synthetic contracts with 7 planted one-sided clauses each
 *             (src/eval/contract-fixtures.js), read by the editor's own legal check
 *             (src/editor/legal-check.js) on each model. Yardstick: planted clauses found.
 *   opinions  2 of those contracts through the REAL POST /api/draft/legal-opinion, on each
 *             model and on the current paid-plan model (GPT-6 Sol).
 *
 * Cost: what the usage ledger recorded for that request (llm_spend_log by request id),
 * at the list prices of src/ai/model-pricing.js - the real tokens, not an estimate.
 * The judge: GPT-6.2 Sol sees the question, the lex.uz excerpts our retrieval finds for
 * it, and the three answers under shuffled letters, and scores each 1-5. A model judging
 * answers of its own family may favour them: read a few answers yourself.
 *
 * The run stops before a step once the measured spend reaches maxUsd.
 */

const CHAT_CASES = Object.freeze(['M01', 'M02', 'M09', 'M10', 'O02', 'O03', 'O07', 'F01', 'F05', 'F13', 'F15', 'I01', 'S03', 'S06', 'T02']);
const CHAT_MODELS = Object.freeze(['deepseek/deepseek-flash', 'openai/gpt-6-luna', 'openai/gpt-6.1-terra']);
const CONTRACT_DOCS = Object.freeze(['D1', 'D2', 'D3']);
const OPINION_DOCS = Object.freeze(['D2', 'D1']);
// the paid plans' opinion model today (MODEL_PREMIUM) is the baseline here
const OPINION_MODELS = Object.freeze([...CHAT_MODELS, 'openai/gpt-6-sol']);
const JUDGE_MODEL = 'openai/gpt-6.2-sol';
const DEFAULT_MAX_USD = 8;
const CONTEXT_MAX = 14000;
const ANSWER_MAX = 7000;
const LABELS = ['A', 'B', 'C', 'D'];
const SCORE_KEYS = Object.freeze(['accuracy', 'citations', 'completeness', 'language']);
const OPINION_HEADINGS = Object.freeze([/kirish|введение/iu, /tahlil|анализ/iu, /xulosa|заключение|вывод/iu, /manbalar|источник/iu]);

const JUDGE_SYSTEM = `You are a senior lawyer of the Republic of Uzbekistan reviewing answers of a legal assistant. You get a client's question, excerpts of the laws (from lex.uz) that apply, and several answers under letters. Judge each answer on its own merits, never on its length or its letter.

Score each answer 1-5 (5 best):
- accuracy: are the legal statements correct under Uzbek law and the excerpts? An invented article, term, amount or rule, or a repealed rule stated as current, is a serious error (accuracy <= 2).
- citations: do the acts and article numbers it cites exist in the excerpts (or are well known) and really support what they are cited for?
- completeness: does it answer what was asked, with the practical steps, deadlines and authority to apply to?
- language: is it in the question's language and script, clear and grammatical, without machine-translation errors?

Return ONLY one JSON object, no other text:
{"scores":{"A":{"accuracy":n,"citations":n,"completeness":n,"language":n,"errors":["short note", ...]}, ...},"best":"A","why":"one sentence"}
List at most 3 errors per answer, each under 160 characters, in English.`;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (n, d = 5) => (n == null || !Number.isFinite(Number(n)) ? null : Number(Number(n).toFixed(d)));
const short = (m) => String(m || '').replace(/^(openai|deepseek)\//u, '');

function shuffled(list, seed) {
  // a fixed shuffle per question (no Math.random): the run can be read again in the same order
  const a = list.slice();
  let x = seed >>> 0 || 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) >>> 0;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const seedOf = s => [...String(s)].reduce((h, c) => ((h * 31) + c.codePointAt(0)) >>> 0, 7);

function parseJson(text) {
  const s = String(text || '');
  const from = s.indexOf('{'), to = s.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  try { return JSON.parse(s.slice(from, to + 1)); } catch (_) { return null; }
}

/** A provider string answered by the model asked for? ('gpt-6-luna', 'DeepSeek deepseek-flash', ...) */
function answeredBy(model, providers) {
  const want = short(model).toLowerCase();
  return (providers || []).some(p => String(p || '').toLowerCase().includes(want));
}

/** Where the planted clauses stand, and whether a placed finding overlaps each (no AI). */
function plantedHits(doc, risks, fold) {
  const text = fold(doc.text);
  const ranges = doc.planted.map(p => { const e = fold(p.sentence), at = text.indexOf(e); return { key: p.key, from: at, to: at < 0 ? -1 : at + e.length }; });
  const placed = (risks || []).filter(r => r && r.found && r.excerpt).map(r => { const e = fold(r.excerpt), at = text.indexOf(e); return at < 0 ? null : { from: at, to: at + e.length }; }).filter(Boolean);
  return ranges.map(p => ({ key: p.key, hit: p.from >= 0 && placed.some(r => r.from < p.to && r.to > p.from) }));
}

const mean = xs => { const v = xs.filter(x => x != null && Number.isFinite(Number(x))).map(Number); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const median = xs => { const v = xs.filter(x => x != null && Number.isFinite(Number(x))).map(Number).sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };

/**
 * deps:
 *   ask({ path, body, model }) -> { status, ms, data, requestId }   the server's own route, as the master, with the test model
 *   spendOf(requestId) -> { usd, unknownCalls, calls, inTokens, outTokens, cachedTokens, models: [..] }
 *   scoped(label, fn) -> { value, usd, unknownCalls, calls, ms, error }  fn runs in its own usage-ledger request
 *   callModel(messages, options) -> { text, provider }                  the server's callOpenAI
 *   legalCheck(text, { callAI }) -> the editor's check result
 *   retrieve(question, topic) -> lex.uz context text (for the judge)
 *   cases() -> the answer evaluation set's cases; contracts() -> the synthetic contracts
 *   scoreChat(case, run) -> answer-eval score; fold(text)
 *   preflight() -> { ok, status, organization, project, listed: { id: bool } }
 *   volumes() -> { days, chat, telegram, analysis, opinion } or null
 *   dailyRoom() -> { budgetUsd, spentUsd } or null (no daily ceiling)
 */
function createModelCompare(deps) {
  const d = { pauseMs: 3000, spendWaitMs: 1500, retryWaitMs: 65000, ...deps };
  const state = { running: false, startedAt: null, step: null, done: 0, total: 0, spentUsd: 0, report: null, error: null, rssMb: null };

  const total = () => CHAT_CASES.length * CHAT_MODELS.length + CHAT_CASES.length + CONTRACT_DOCS.length * CHAT_MODELS.length + OPINION_DOCS.length * OPINION_MODELS.length;

  /** The route once more after a 429 (the server's own rate limit), after a minute. */
  async function askOnce(args) {
    let r = await d.ask(args);
    if (r.status === 429) { await sleep(d.retryWaitMs); r = await d.ask(args); }
    return r;
  }

  async function costOf(requestId) {
    if (!requestId) return null;
    await sleep(d.spendWaitMs);
    let s = await d.spendOf(requestId);
    if (!s || !s.calls) { await sleep(d.spendWaitMs * 2); s = await d.spendOf(requestId); }
    return s || null;
  }

  function over(maxUsd) { return state.spentUsd >= maxUsd; }
  function add(usd) { if (usd != null && Number.isFinite(Number(usd))) state.spentUsd += Number(usd); }

  async function chatOne(c, model) {
    const body = { message: c.question, history: [], databases: ['lex.uz'], topic: null, topics: null, autoDetect: true, stream: false };
    const r = await askOnce({ path: '/api/legal-chat', body, model });
    const cost = await costOf(r.requestId);
    add(cost && cost.usd);
    const data = r.data || {};
    const ok = r.status === 200 && typeof data.reply === 'string';
    const run = { http: r.status, ms: r.ms, error: ok ? null : String((data && (data.error || data.message)) || '').slice(0, 200) || null,
      body: ok ? { reply: data.reply, provider: data.provider, cached: data.cached === true, notSubstantive: data.notSubstantive === true, citator: data.citator || [],
        rag: data.rag ? { claimGuard: data.rag.claimGuard || null, quotes: data.rag.quotes || null, lexLive: data.rag.lexLive || null, sources: data.rag.sources || [],
          lexCrossCheck: data.rag.lexCrossCheck || null } : null } : null };
    const score = d.scoreChat(c, run);
    // who wrote the answer: the route's own provider line (helpers may have run on other models)
    const providers = data.provider ? [data.provider] : (cost ? cost.models || [] : []);
    return {
      ok, http: r.status, ms: r.ms, provider: data.provider || null, answeredByModel: ok ? answeredBy(model, providers) : false,
      usd: cost ? round(cost.usd) : null, unknownCostCalls: cost ? cost.unknownCalls : null, calls: cost ? cost.calls : null,
      inTokens: cost ? cost.inTokens : null, outTokens: cost ? cost.outTokens : null, models: cost ? cost.models : [],
      guard: data.rag && data.rag.claimGuard ? { status: data.rag.claimGuard.status, withheld: (data.rag.claimGuard.withheld || []).length } : null,
      crossCheck: data.rag && data.rag.lexCrossCheck ? data.rag.lexCrossCheck.status : null,
      notSubstantive: data.notSubstantive === true,
      checks: { passed: score.passed, failed: score.failed, warned: score.warned, list: score.checks },
      reply: ok ? String(data.reply).slice(0, 20000) : null, error: run.error,
    };
  }

  async function judgeOne(c, answers) {
    const models = CHAT_MODELS.filter(m => answers[m] && answers[m].ok && answers[m].reply);
    if (models.length < 2) return { skipped: 'fewer than two answers' };
    // the excerpts the judge reads: our retrieval for this question, in its own ledger request
    const ctx = await d.scoped(`model-compare context ${c.id}`, () => d.retrieve(c.question, c.topic));
    add(ctx.usd);
    const context = String(ctx.value || '').slice(0, CONTEXT_MAX);
    const order = shuffled(models, seedOf(c.id));
    const letters = {};
    order.forEach((m, i) => { letters[LABELS[i]] = m; });
    const user = [`QUESTION (${c.lang}):\n${c.question}`, `LAW EXCERPTS (lex.uz):\n${context || '(none found)'}`,
      ...order.map((m, i) => `ANSWER ${LABELS[i]}:\n${String(answers[m].reply).slice(0, ANSWER_MAX)}`)].join('\n\n-----\n\n');
    const out = await d.scoped(`model-compare judge ${c.id}`, () => d.callModel(
      [{ role: 'system', text: JUDGE_SYSTEM }, { role: 'user', text: user }],
      { model: JUDGE_MODEL, maxTokens: 6000, useSearch: false, endpoint: '/api/admin/model-compare/judge' }));
    add(out.usd);
    const j = out.value ? parseJson(out.value.text) : null;
    if (!j || !j.scores) return { error: out.error || 'unreadable judge answer', usd: round(out.usd) };
    const byModel = {};
    for (const [letter, m] of Object.entries(letters)) {
      const s = j.scores[letter] || {};
      byModel[m] = { ...Object.fromEntries(SCORE_KEYS.map(k => [k, Number.isFinite(Number(s[k])) ? Math.max(1, Math.min(5, Number(s[k]))) : null])),
        errors: Array.isArray(s.errors) ? s.errors.slice(0, 3).map(e => String(e).slice(0, 200)) : [] };
    }
    return { byModel, best: letters[j.best] || null, why: String(j.why || '').slice(0, 300), usd: round(out.usd), contextChars: context.length, judge: short(JUDGE_MODEL) };
  }

  async function contractOne(doc, model) {
    const t0 = Date.now();
    const out = await d.scoped(`model-compare contract ${doc.id} ${short(model)}`, () => d.legalCheck(doc.text, {
      callAI: (messages, options = {}) => d.callModel(messages, { ...options, model, endpoint: '/api/admin/model-compare/contract' }),
    }));
    add(out.usd);
    if (!out.value) return { ok: false, ms: Date.now() - t0, usd: round(out.usd), error: out.error };
    const res = out.value;
    const hits = plantedHits(doc, res.risks, d.fold);
    return {
      ok: true, ms: Date.now() - t0, usd: round(out.usd), unknownCostCalls: out.unknownCalls, calls: out.calls,
      findings: (res.risks || []).length, placed: (res.risks || []).filter(r => r.found).length, missing: (res.missing || []).length,
      planted: hits.length, plantedFound: hits.filter(h => h.hit).length, plantedByKey: hits,
      unread: res.coverage && res.coverage.unread ? res.coverage.unread : null,
      risks: (res.risks || []).slice(0, 12).map(r => ({ level: r.level, excerpt: String(r.excerpt || '').slice(0, 240), issue: String(r.issue || '').slice(0, 400) })),
    };
  }

  async function opinionOne(doc, model) {
    const r = await askOnce({ path: '/api/draft/legal-opinion', body: { documentText: doc.text, confirmed: true }, model });
    const cost = await costOf(r.requestId);
    add(cost && cost.usd);
    const data = r.data || {};
    const ok = r.status === 200 && typeof data.html === 'string';
    const text = ok ? String(data.html).replace(/<[^>]+>/gu, ' ').replace(/\s+/gu, ' ').trim() : '';
    return {
      ok, http: r.status, ms: r.ms, provider: data.provider || null, downgraded: data.modelDowngraded === true,
      answeredByModel: ok ? answeredBy(model, data.provider ? [data.provider] : (cost ? cost.models || [] : [])) : false,
      usd: cost ? round(cost.usd) : null, unknownCostCalls: cost ? cost.unknownCalls : null, calls: cost ? cost.calls : null,
      inTokens: cost ? cost.inTokens : null, outTokens: cost ? cost.outTokens : null,
      chars: text.length, sections: OPINION_HEADINGS.filter(re => re.test(text)).length, partial: data.partial === true,
      html: ok ? String(data.html).slice(0, 60000) : null, error: ok ? null : String(data.error || '').slice(0, 200) || null,
    };
  }

  function summarize(rep) {
    const s = { chat: {}, contracts: {}, opinions: {} };
    for (const m of CHAT_MODELS) {
      const rows = rep.chat.map(r => r.models[m]).filter(Boolean);
      const okRows = rows.filter(x => x.ok);
      const judged = rep.chat.map(r => r.judge && r.judge.byModel && r.judge.byModel[m]).filter(Boolean);
      s.chat[m] = {
        asked: rows.length, answered: okRows.length, answeredByModel: okRows.filter(x => x.answeredByModel).length,
        avgUsd: round(mean(okRows.map(x => x.usd))), medianMs: round(median(rows.map(x => x.ms)), 0), avgOutTokens: round(mean(okRows.map(x => x.outTokens)), 0),
        checksPassed: okRows.reduce((n, x) => n + x.checks.passed, 0), checksFailed: okRows.reduce((n, x) => n + x.checks.failed, 0),
        guardVerified: okRows.filter(x => x.guard && ['verified', 'no_claims'].includes(x.guard.status)).length,
        guardWithheld: okRows.reduce((n, x) => n + (x.guard ? x.guard.withheld : 0), 0),
        notSubstantive: okRows.filter(x => x.notSubstantive).length,
        judge: Object.fromEntries(SCORE_KEYS.map(k => [k, round(mean(judged.map(j => j[k])), 2)])),
        judgeBest: rep.chat.filter(r => r.judge && r.judge.best === m).length,
      };
    }
    for (const m of CHAT_MODELS) {
      const rows = rep.contracts.map(r => r.models[m]).filter(Boolean);
      const okRows = rows.filter(x => x.ok);
      s.contracts[m] = { docs: rows.length, read: okRows.length, avgUsd: round(mean(okRows.map(x => x.usd))), medianMs: round(median(rows.map(x => x.ms)), 0),
        planted: okRows.reduce((n, x) => n + x.planted, 0), plantedFound: okRows.reduce((n, x) => n + x.plantedFound, 0),
        findings: okRows.reduce((n, x) => n + x.findings, 0), placed: okRows.reduce((n, x) => n + x.placed, 0) };
    }
    for (const m of OPINION_MODELS) {
      const rows = rep.opinions.map(r => r.models[m]).filter(Boolean);
      const okRows = rows.filter(x => x.ok);
      s.opinions[m] = { docs: rows.length, written: okRows.length, answeredByModel: okRows.filter(x => x.answeredByModel).length,
        avgUsd: round(mean(okRows.map(x => x.usd))), medianMs: round(median(rows.map(x => x.ms)), 0), avgChars: round(mean(okRows.map(x => x.chars)), 0),
        allSections: okRows.filter(x => x.sections === OPINION_HEADINGS.length).length };
    }
    // a month at the volume of the last 30 days, every answer on one model (a planning figure:
    // a Telegram answer is priced as a web answer, an editor check as one synthetic contract)
    const v = rep.volumes;
    if (v) {
      s.monthly = {};
      for (const m of CHAT_MODELS) {
        const chat = s.chat[m].avgUsd, con = s.contracts[m].avgUsd, op = (s.opinions[m] || {}).avgUsd;
        const parts = { chat: chat == null ? null : (v.chat + v.telegram) * chat, analysis: con == null ? null : v.analysis * con, opinion: op == null ? null : v.opinion * op };
        s.monthly[m] = { ...Object.fromEntries(Object.entries(parts).map(([k, x]) => [k, round(x, 2)])),
          total: Object.values(parts).some(x => x == null) ? null : round(Object.values(parts).reduce((a, b) => a + b, 0), 2) };
      }
    }
    return s;
  }

  /** Steps already done in a saved report (a resumed run skips them). */
  const doneChat = (rep, id, m) => { const r = rep.chat.find(x => x.id === id); return !!(r && r.models[m] && (r.models[m].ok || r.models[m].http)); };
  const doneJudge = (rep, id) => { const r = rep.chat.find(x => x.id === id); return !!(r && r.judge); };
  const doneDoc = (list, id, m) => { const r = list.find(x => x.id === id); return !!(r && r.models[m]); };
  const countDone = (rep) => rep.chat.reduce((n, r) => n + Object.keys(r.models).length + (r.judge ? 1 : 0), 0)
    + rep.contracts.reduce((n, r) => n + Object.keys(r.models).length, 0) + rep.opinions.reduce((n, r) => n + Object.keys(r.models).length, 0);

  async function save(rep, status) {
    if (!d.save) return;
    try { await d.save(rep, status); } catch (_) { /* the run goes on; the report is still in memory */ }
  }

  /**
   * Before each step: the server's memory (rss). Above the limit the run waits for it to fall
   * (up to memoryWaitMs), then stops as 'memory' rather than take the site down: the report is
   * saved and the run goes on later from the next step.
   */
  async function memoryOk() {
    if (!d.memoryMb) return true;
    const limit = d.maxRssMb || 400;
    const until = Date.now() + (d.memoryWaitMs == null ? 90000 : d.memoryWaitMs);
    for (;;) {
      const mb = d.memoryMb();
      state.rssMb = mb;
      if (mb == null || mb < limit) return true;
      if (Date.now() >= until) return false;
      await sleep(Math.min(10000, Math.max(1, d.memoryWaitMs || 10000)));
    }
  }

  async function run({ maxUsd = DEFAULT_MAX_USD, startedBy = null, onStart = null, resumeFrom = null } = {}) {
    if (state.running) { const e = new Error('A comparison is already running.'); e.code = 'RUNNING'; throw e; }
    const room = d.dailyRoom ? await d.dailyRoom() : null;
    if (room && room.budgetUsd > 0 && room.budgetUsd - room.spentUsd < maxUsd + 1) {
      const e = new Error(`The daily AI ceiling ($${room.budgetUsd}) has $${Math.max(0, room.budgetUsd - room.spentUsd).toFixed(2)} left today; this run may spend up to $${maxUsd}. Customers would fall back to the free tier. Run it tomorrow or raise LLM_DAILY_BUDGET_USD.`);
      e.code = 'DAILY_BUDGET'; throw e;
    }
    const rep = resumeFrom
      ? { ...resumeFrom, stopped: null, finishedAt: null, resumedAt: [...(resumeFrom.resumedAt || []), new Date().toISOString()], chat: resumeFrom.chat || [], contracts: resumeFrom.contracts || [], opinions: resumeFrom.opinions || [], memory: resumeFrom.memory || [] }
      : { version: 2, startedAt: new Date().toISOString(), startedBy, maxUsd, models: { chat: CHAT_MODELS, opinions: OPINION_MODELS, judge: JUDGE_MODEL },
        preflight: null, volumes: null, chat: [], contracts: [], opinions: [], memory: [], stopped: null };
    rep.maxUsd = maxUsd;
    Object.assign(state, { running: true, startedAt: rep.startedAt, step: 'preflight', done: countDone(rep), total: total(), spentUsd: Number(rep.spentUsd) || 0, error: null });
    state.report = rep;
    if (typeof onStart === 'function') { try { onStart(); } catch (_) { /* the caller's notice only */ } }
    const step = async (label, fn) => {
      if (over(maxUsd)) { rep.stopped = 'budget'; return false; }
      if (!(await memoryOk())) { rep.stopped = 'memory'; return false; }
      state.step = label;
      // saved before the step too: after a restart the report says which step was running
      rep.current = label;
      rep.memory.push({ step: label, at: new Date().toISOString(), rssMb: state.rssMb == null ? null : Math.round(state.rssMb) });
      if (rep.memory.length > 200) rep.memory.shift();
      await save(rep, 'running');
      const t0 = Date.now();
      if (d.loopDelay) d.loopDelay.reset();
      // what kept the thread busy (src/services/block-profiler.js); never fails the step
      if (d.profiler) { try { await d.profiler.start(); } catch (_) { /* no profile */ } }
      try { await fn(); } finally {
        if (d.profiler) {
          let prof = null;
          try { prof = await d.profiler.stop(); } catch (_) { prof = null; }
          if (prof) rep.memory[rep.memory.length - 1].profile = prof;
        }
      }
      // the longest the server's event loop was stuck during this step: Render restarts the
      // service when its health check gets no answer for 5 s (the first run, 2026-12-19)
      const last = rep.memory[rep.memory.length - 1];
      if (d.loopDelay) last.maxStallMs = Math.round(d.loopDelay.maxMs());
      if (d.parseStats) { try { last.lexPages = d.parseStats(); } catch (_) { /* none */ } }
      last.ms = Date.now() - t0;
      state.done++;
      rep.current = null;
      rep.spentUsd = round(state.spentUsd, 4);
      await save(rep, 'running');
      return true;
    };
    try {
      rep.preflight = await d.preflight();
      if (!rep.preflight || !rep.preflight.ok) { rep.stopped = 'openai_unreachable'; return rep; }
      if (!rep.volumes) { try { rep.volumes = d.volumes ? await d.volumes() : null; } catch (_) { rep.volumes = null; } }
      await save(rep, 'running');
      const cases = d.cases().filter(c => CHAT_CASES.includes(c.id));
      for (const c of cases) {
        let row = rep.chat.find(x => x.id === c.id);
        if (!row) { row = { id: c.id, topic: c.topic, lang: c.lang, question: c.question, models: {}, judge: null }; rep.chat.push(row); }
        for (const m of CHAT_MODELS) {
          if (doneChat(rep, c.id, m)) continue;
          const go = await step(`chat ${c.id} ${short(m)}`, async () => {
            row.models[m] = await chatOne(c, m).catch(e => ({ ok: false, error: String(e.message || e).slice(0, 200) }));
          });
          if (!go) return rep;
          if (row.models[m].http === 401 || row.models[m].http === 403) { rep.stopped = 'session'; return rep; }
          await sleep(d.pauseMs);
        }
        if (doneJudge(rep, c.id)) continue;
        const go = await step(`judge ${c.id}`, async () => {
          row.judge = await judgeOne(c, row.models).catch(e => ({ error: String(e.message || e).slice(0, 200) }));
        });
        if (!go) return rep;
      }
      const docs = d.contracts();
      for (const id of CONTRACT_DOCS) {
        const doc = docs.find(x => x.id === id);
        if (!doc) continue;
        let row = rep.contracts.find(x => x.id === id);
        if (!row) { row = { id, type: doc.type, lang: doc.lang, pages: doc.pages, models: {} }; rep.contracts.push(row); }
        for (const m of CHAT_MODELS) {
          if (doneDoc(rep.contracts, id, m)) continue;
          const go = await step(`contract ${id} ${short(m)}`, async () => {
            row.models[m] = await contractOne(doc, m).catch(e => ({ ok: false, error: String(e.message || e).slice(0, 200) }));
          });
          if (!go) return rep;
          await sleep(d.pauseMs);
        }
      }
      for (const id of OPINION_DOCS) {
        const doc = docs.find(x => x.id === id);
        if (!doc) continue;
        let row = rep.opinions.find(x => x.id === id);
        if (!row) { row = { id, type: doc.type, lang: doc.lang, pages: doc.pages, models: {} }; rep.opinions.push(row); }
        for (const m of OPINION_MODELS) {
          if (doneDoc(rep.opinions, id, m)) continue;
          const go = await step(`opinion ${id} ${short(m)}`, async () => {
            row.models[m] = await opinionOne(doc, m).catch(e => ({ ok: false, error: String(e.message || e).slice(0, 200) }));
          });
          if (!go) return rep;
          if (row.models[m].http === 401 || row.models[m].http === 403) { rep.stopped = 'session'; return rep; }
          await sleep(d.pauseMs);
        }
      }
      return rep;
    } catch (e) {
      state.error = String(e.message || e).slice(0, 300);
      rep.stopped = rep.stopped || 'error';
      return rep;
    } finally {
      rep.finishedAt = new Date().toISOString();
      rep.spentUsd = round(state.spentUsd, 4);
      rep.summary = summarize(rep);
      state.running = false;
      state.step = null;
      await save(rep, rep.stopped ? 'stopped' : 'done');
    }
  }
  function status() {
    return { running: state.running, startedAt: state.startedAt, step: state.step, done: state.done, total: state.total || total(),
      spentUsd: round(state.spentUsd, 4), error: state.error, rssMb: state.rssMb == null ? null : Math.round(state.rssMb), report: state.report };
  }

  /** The last saved report when this process has none (after a restart). A run saved as running was cut off. */
  async function restore() {
    if (state.report || !d.load) return state.report;
    try {
      const saved = await d.load();
      if (saved && saved.report) {
        state.report = { ...saved.report, stopped: saved.status === 'running' ? 'interrupted' : saved.report.stopped };
        if (!state.report.summary) state.report.summary = summarize(state.report);
        state.done = countDone(state.report);
        state.spentUsd = Number(state.report.spentUsd) || 0;
      }
    } catch (_) { /* nothing saved, or the table is not there yet */ }
    return state.report;
  }

  /** A run can go on from its next step: stopped by memory, a restart, the budget or an error, and not finished. */
  const resumable = (rep) => !!(rep && rep.stopped && ['memory', 'interrupted', 'error', 'budget'].includes(rep.stopped) && countDone(rep) < total());

  return { run, status, restore, resumable, _internal: { summarize, plantedHits, answeredBy, shuffled, parseJson, total } };
}

module.exports = { createModelCompare, CHAT_CASES, CHAT_MODELS, CONTRACT_DOCS, OPINION_DOCS, OPINION_MODELS, JUDGE_MODEL, DEFAULT_MAX_USD, JUDGE_SYSTEM };
