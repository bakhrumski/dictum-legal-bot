'use strict';

// Model comparison (src/services/model-compare.js): stub providers only, no network, no cost.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const mc = require('../src/services/model-compare');
const pricing = require('../src/ai/model-pricing');
const testModel = require('../src/ai/test-model');
const { loadCases } = require('../scripts/answer-eval');
const { build } = require('../scripts/lib/synthetic-contracts');
const { fold } = require('../src/editor/legal-check');

let failed = 0;
async function test(name, fn) {
  try { await fn(); console.log('  ok', name); } catch (e) { failed++; console.error('  FAIL', name, '\n   ', e && e.stack || e); }
}

const CASES = loadCases(path.join(__dirname, '../docs/quality/answer-eval/cases.json'));
const DOCS = build();

function stubDeps(over = {}) {
  const asked = [];
  let n = 0;
  const deps = {
    pauseMs: 0, spendWaitMs: 0, retryWaitMs: 0,
    ask: async ({ path: p, body, model }) => {
      asked.push({ p, model });
      n++;
      if (p === '/api/legal-chat') {
        return { status: 200, ms: 1000, requestId: `r${n}`, data: { reply: `**Tahlil** ${model} Mehnat kodeksi 100-modda. **Xulosa** sudga murojaat qiling.`, provider: model.replace(/^.*\//u, ''),
          rag: { claimGuard: { status: 'verified', withheld: [] }, sources: [] }, citator: [] } };
      }
      return { status: 200, ms: 2000, requestId: `r${n}`, data: { html: '<h2>Kirish</h2><h2>Tahlil</h2><h2>Xulosa</h2><h2>Manbalar</h2>', provider: model.replace(/^.*\//u, '') } };
    },
    spendOf: async (id) => ({ calls: 2, usd: 0.01, unknownCalls: 0, inTokens: 1000, outTokens: 500, cachedTokens: 0, models: [] }),
    scoped: async (label, fn) => { const value = await fn(); return { value, usd: 0.02, unknownCalls: 0, calls: 1, ms: 5, error: null }; },
    callModel: async (messages, opts) => {
      if (opts.model === mc.JUDGE_MODEL) {
        // the judge always likes the answer under letter B best
        const letters = (messages[1].text.match(/ANSWER ([A-D]):/gu) || []).map(x => x.slice(7, 8));
        const scores = Object.fromEntries(letters.map(l => [l, { accuracy: l === 'B' ? 5 : 3, citations: 4, completeness: 4, language: 5, errors: [] }]));
        return { text: 'Here: ' + JSON.stringify({ scores, best: 'B', why: 'x' }), provider: 'gpt-6.2-sol' };
      }
      return { text: '{}', provider: opts.model };
    },
    legalCheck: async (text, { callAI }) => {
      await callAI([{ role: 'user', text: 'x' }], {});
      // one finding on the first planted clause of the document, placed
      const doc = DOCS.find(d => d.text === text);
      return { risks: [{ level: 'high', excerpt: doc.planted[0].sentence, found: true, issue: 'one-sided' }, { level: 'low', excerpt: 'not in the text', found: false, issue: 'y' }], missing: [], coverage: {} };
    },
    retrieve: async () => 'Mehnat kodeksi 100-modda ...',
    cases: () => CASES,
    contracts: () => DOCS,
    scoreChat: require('../scripts/lib/answer-eval-score').scoreRun,
    fold,
    preflight: async () => ({ ok: true, status: 200, organization: 'org-test', project: 'proj_x', listed: { 'gpt-6-luna': true, 'gpt-6.1-terra': true } }),
    volumes: async () => ({ days: 30, chat: 100, telegram: 200, analysis: 10, opinion: 4 }),
    dailyRoom: async () => null,
    ...over,
  };
  return { deps, asked };
}

(async () => {
  console.log('model-compare');

  await test('the chosen cases and contracts exist', () => {
    for (const id of mc.CHAT_CASES) assert.ok(CASES.find(c => c.id === id), id);
    for (const id of [...mc.CONTRACT_DOCS, ...mc.OPINION_DOCS]) assert.ok(DOCS.find(d => d.id === id), id);
    assert.strictEqual(mc.CHAT_CASES.length, 15);
  });

  await test('Terra and the newer Sol are priced from the OpenAI page and allowed as a master test model', () => {
    assert.deepStrictEqual({ ...pricing.MODEL_PRICING['gpt-6.1-terra'] }, { in: 1, out: 5, cached: 0.05 });
    assert.deepStrictEqual({ ...pricing.MODEL_PRICING['gpt-6.2-sol'] }, { in: 2, out: 10, cached: 0.1 });
    assert.ok(pricing.pricingSnapshot('gpt-6.1-terra').checkedAt === '2026-12-19');
    // 1M in + 1M out on Terra
    assert.strictEqual(pricing.calculateTokenCost('gpt-6.1-terra', { inTokens: 1e6, outTokens: 1e6, cachedTokens: 0 }), 6);
    const ids = testModel.TEST_MODELS.map(m => m.id);
    for (const m of [...mc.CHAT_MODELS, ...mc.OPINION_MODELS, mc.JUDGE_MODEL]) {
      assert.ok(pricing.pricingSnapshot(m.replace(/^openai\//u, '')) || pricing.pricingSnapshot(m), `priced: ${m}`);
      if (m !== mc.JUDGE_MODEL) assert.ok(ids.includes(m), `test model: ${m}`);
    }
  });

  await test('a full run: every case on every model, judge letters mapped back, planted clauses counted', async () => {
    const { deps, asked } = stubDeps();
    const c = mc.createModelCompare(deps);
    const rep = await c.run({ maxUsd: 100 });
    assert.strictEqual(rep.stopped, null);
    assert.strictEqual(rep.chat.length, 15);
    assert.strictEqual(asked.filter(a => a.p === '/api/legal-chat').length, 45);
    assert.strictEqual(asked.filter(a => a.p === '/api/draft/legal-opinion').length, mc.OPINION_DOCS.length * mc.OPINION_MODELS.length);
    // every chat request carries one of the three models
    assert.deepStrictEqual([...new Set(asked.filter(a => a.p === '/api/legal-chat').map(a => a.model))].sort(), [...mc.CHAT_MODELS].sort());
    const row = rep.chat[0];
    for (const m of mc.CHAT_MODELS) { assert.ok(row.models[m].ok); assert.ok(row.models[m].answeredByModel, m); assert.strictEqual(row.models[m].usd, 0.01); }
    // the best is the model that stood under B for that question
    const best = rep.chat.map(r => r.judge.best);
    assert.ok(best.every(b => mc.CHAT_MODELS.includes(b)));
    for (const r of rep.chat) assert.strictEqual(r.judge.byModel[r.judge.best].accuracy, 5);
    const s = rep.summary;
    assert.strictEqual(s.chat['openai/gpt-6-luna'].answered, 15);
    assert.strictEqual(s.chat['openai/gpt-6-luna'].avgUsd, 0.01);
    assert.strictEqual(s.contracts['openai/gpt-6.1-terra'].plantedFound, 3);
    assert.strictEqual(s.contracts['openai/gpt-6.1-terra'].planted, 21);
    assert.strictEqual(s.opinions['openai/gpt-6-sol'].allSections, 2);
    // a month: (100 + 200) x 0.01 + 10 x 0.02 + 4 x 0.01
    assert.strictEqual(s.monthly['deepseek/deepseek-flash'].total, 3.24);
    assert.strictEqual(c.status().running, false);
    assert.strictEqual(rep.preflight.organization, 'org-test');
    // the test spend is what the ledger measured: 45 chat + 15 judges + 15 contexts + 9 contracts + 8 opinions
    assert.strictEqual(rep.spentUsd, Number((45 * 0.01 + 15 * 0.02 + 15 * 0.02 + 9 * 0.02 + 8 * 0.01).toFixed(4)));
  });

  await test('the run stops before a step once the spend reaches the cap', async () => {
    const { deps, asked } = stubDeps({ spendOf: async () => ({ calls: 1, usd: 0.4, unknownCalls: 0, inTokens: 1, outTokens: 1, models: [] }) });
    const rep = await mc.createModelCompare(deps).run({ maxUsd: 1 });
    assert.strictEqual(rep.stopped, 'budget');
    assert.strictEqual(asked.length, 3);
    assert.ok(rep.spentUsd >= 1);
  });

  await test('a refused session stops the run; a 429 is asked once more', async () => {
    let calls = 0;
    const { deps } = stubDeps({ ask: async () => { calls++; return calls === 1 ? { status: 429, ms: 1, data: {} } : { status: 401, ms: 1, data: { error: 'auth' } }; } });
    const rep = await mc.createModelCompare(deps).run({ maxUsd: 5 });
    assert.strictEqual(calls, 2);
    assert.strictEqual(rep.stopped, 'session');
  });

  await test('an answer from another provider is marked (a fallback is not the tested model)', async () => {
    const { deps } = stubDeps({ ask: async ({ path: p }) => ({ status: 200, ms: 1, requestId: 'x', data: p === '/api/legal-chat' ? { reply: 'x', provider: 'gemini-2.5-flash' } : { html: '<p>x</p>', provider: 'gemini' } }) });
    const rep = await mc.createModelCompare(deps).run({ maxUsd: 100 });
    assert.strictEqual(rep.summary.chat['openai/gpt-6.1-terra'].answeredByModel, 0);
  });

  await test('the daily AI ceiling refuses a run that could push customers to the free tier', async () => {
    const { deps, asked } = stubDeps({ dailyRoom: async () => ({ budgetUsd: 10, spentUsd: 6 }) });
    await assert.rejects(() => mc.createModelCompare(deps).run({ maxUsd: 8 }), e => e.code === 'DAILY_BUDGET');
    assert.strictEqual(asked.length, 0);
  });

  await test('no OpenAI access: the run stops at the preflight with nothing spent', async () => {
    const { deps, asked } = stubDeps({ preflight: async () => ({ ok: false, status: 401 }) });
    const rep = await mc.createModelCompare(deps).run({ maxUsd: 8 });
    assert.strictEqual(rep.stopped, 'openai_unreachable');
    assert.strictEqual(asked.length, 0);
  });

  await test('every step is saved; a restart mid-run is restored as interrupted and resumes from the next step', async () => {
    const saved = [];
    const { deps, asked } = stubDeps({ save: async (rep, status) => { saved.push({ status, rep: JSON.parse(JSON.stringify(rep)) }); } });
    await mc.createModelCompare(deps).run({ maxUsd: 100 });
    assert.ok(saved.length > 77, 'saved before and after every step');
    assert.strictEqual(saved[saved.length - 1].status, 'done');
    // the process dies in the middle: the last row it wrote is a running one, here the 21st
    const lastRunning = saved.filter(x => x.status === 'running' && x.rep.current)[10];
    assert.ok(lastRunning.rep.current, 'the step in flight is named');
    // a new process after the restart: the last row still says running
    const second = mc.createModelCompare({ ...stubDeps().deps, load: async () => ({ status: 'running', report: lastRunning.rep }) });
    const restored = await second.restore();
    assert.strictEqual(restored.stopped, 'interrupted');
    assert.ok(second.resumable(restored));
    const before = asked.length;
    const doneBefore = restored.chat.reduce((k, r) => k + Object.values(r.models).filter(x => x.ok || x.http).length, 0);
    assert.ok(doneBefore > 0 && doneBefore < 45);
    const { deps: d2, asked: asked2 } = stubDeps();
    const third = mc.createModelCompare(d2);
    const rep = await third.run({ maxUsd: 100, resumeFrom: restored });
    assert.strictEqual(rep.stopped, null);
    // nothing done before is asked again: 45 chat in all, minus what the first run finished
    assert.strictEqual(asked2.filter(a => a.p === '/api/legal-chat').length, 45 - doneBefore);
    assert.ok(before > 0 && rep.resumedAt.length === 1);
    assert.strictEqual(rep.chat.length, 15);
  });

  await test('high memory: the run waits, then stops as memory and can go on; stalls are recorded per step', async () => {
    const { deps, asked } = stubDeps({ memoryMb: () => 500, maxRssMb: 400, memoryWaitMs: 5 });
    const rep = await mc.createModelCompare(deps).run({ maxUsd: 100 });
    assert.strictEqual(rep.stopped, 'memory');
    assert.strictEqual(asked.length, 0);
    let mb = 100;
    const { deps: d2 } = stubDeps({ memoryMb: () => mb, maxRssMb: 400, loopDelay: { reset() {}, maxMs: () => 6200 } });
    const rep2 = await mc.createModelCompare(d2).run({ maxUsd: 100 });
    assert.strictEqual(rep2.stopped, null);
    assert.ok(rep2.memory.length >= 77 && rep2.memory.every(x => x.maxStallMs === 6200 && x.rssMb === 100 && x.ms >= 0));
  });

  await test('each step records what kept the thread busy and how lex.uz pages were read; a profiler that fails never stops the run', async () => {
    let started = 0, stopped = 0;
    const profiler = { start: async () => { started++; }, stop: async () => { stopped++; return { longestBlockMs: 7000, block: [{ at: 'fn src/x.js:1', ms: 6900 }] }; } };
    const { deps } = stubDeps({ profiler, parseStats: () => ({ here: 3, worker: 1 }) });
    const rep = await mc.createModelCompare(deps).run({ maxUsd: 100 });
    assert.strictEqual(rep.stopped, null);
    assert.ok(started >= 77 && started === stopped);
    assert.ok(rep.memory.every(x => x.profile && x.profile.longestBlockMs === 7000 && x.lexPages.worker === 1));
    const broken = { start: async () => { throw new Error('no inspector'); }, stop: async () => { throw new Error('no inspector'); } };
    const { deps: d2 } = stubDeps({ profiler: broken, parseStats: () => { throw new Error('x'); } });
    const rep2 = await mc.createModelCompare(d2).run({ maxUsd: 100 });
    assert.strictEqual(rep2.stopped, null);
    assert.ok(rep2.memory.every(x => !x.profile && !x.lexPages));
    const src = fs.readFileSync(path.join(__dirname, '../src/api/server.js'), 'utf8');
    assert.ok(/profiler: require\('\.\.\/services\/block-profiler'\)\.createBlockProfiler\(\)/u.test(src));
    assert.ok(/parseStats: \(\) => require\('\.\.\/rag\/fetch-lex'\)\.takePageStats\(\)/u.test(src));
  });

  await test('server: master-only routes, the request id only on a master test model, the key never returned', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/api/server.js'), 'utf8');
    assert.ok(/app\.get\('\/api\/admin\/model-compare', requireMasterAdmin,/u.test(src));
    assert.ok(/app\.post\('\/api\/admin\/model-compare', require\('\.\.\/auth\/same-origin'\)\.requireSameOrigin, requireMasterAdmin,/u.test(src));
    assert.ok(/res\.setHeader\('X-JAI-Request-Id', store\.requestId\)/u.test(src));
    const block = src.slice(src.indexOf('const modelCompare = require('), src.indexOf("app.post('/api/admin/model-compare'"));
    // the key is read only to send it to OpenAI; elsewhere only whether it is set
    for (const m of block.matchAll(/.{0,24}GPT_API_KEY/gu)) assert.ok(/(!!?process\.env\.|const key = process\.env\.)GPT_API_KEY$/u.test(m[0]) || /'GPT_API_KEY sozlanmagan/u.test(block.slice(m.index, m.index + 60)), m[0]);
    assert.ok(/openai-organization/u.test(block));
    const tm = fs.readFileSync(path.join(__dirname, '../src/ai/test-model.js'), 'utf8');
    assert.ok(/onApplied\(model, req, res\)/u.test(tm));
  });

  await test('admin page: the section, its strings in Uzbek and Russian, the download', () => {
    const js = fs.readFileSync(path.join(__dirname, '../public/app/admin.js'), 'utf8');
    assert.ok(/\['modellar', 'spark', 'adm.mc', 'tech'\]/u.test(js));
    assert.ok(/modellar: viewMc/u.test(js));
    assert.ok((js.match(/'adm\.mc\.run':/gu) || []).length >= 2);
    assert.ok(/\/api\/admin\/model-compare\?download=1/u.test(js));
    assert.ok(/body: resume \? \{ resume: true \}/u.test(js));
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  console.log('all passed');
})();
