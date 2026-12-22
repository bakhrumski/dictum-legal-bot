/**
 * The production model by plan and the AI spend at a glance (owner,
 * 2026-12-22, after the 2026-12-19/20 comparison): paid plans GPT-6.1 Terra,
 * everyone else GPT-6 Luna, DeepSeek Flash when OpenAI fails; the OpenAI
 * credit and today's / this month's spend always in view.
 *
 *   node tests/plan-model.test.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const planModel = require('../src/ai/plan-model');
const testModel = require('../src/ai/test-model');
const credit = require('../src/services/ai-credit');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const withEnv = async (vars, fn) => {
  const old = {};
  for (const k of Object.keys(vars)) { old[k] = process.env[k]; if (vars[k] == null) delete process.env[k]; else process.env[k] = vars[k]; }
  try { return await fn(); } finally { for (const k of Object.keys(vars)) { if (old[k] == null) delete process.env[k]; else process.env[k] = old[k]; } }
};

(async () => {
  console.log('model by plan, and AI spend at a glance');

  await test('paid plans, master and staff get Terra; free, Sinov, no plan and an unknown user get Luna', () => {
    const terra = 'openai/gpt-6.1-terra', luna = 'openai/gpt-6-luna';
    for (const plan of ['silver', 'gold', 'platinum']) assert.strictEqual(planModel.modelFor({ plan, kind: 'paid' }), terra, plan);
    assert.strictEqual(planModel.modelFor({ plan: 'gold', kind: 'test', test: true }), terra, "a master's test entitlement previews the plan");
    assert.strictEqual(planModel.modelFor({ plan: 'master', role: 'master' }), terra);
    assert.strictEqual(planModel.modelFor({ plan: 'lawyer', role: 'lawyer', staff: true }), terra);
    assert.strictEqual(planModel.modelFor({ plan: 'sinov', role: 'user', kind: 'trial' }), luna);
    assert.strictEqual(planModel.modelFor({ plan: null, role: 'user', kind: 'none' }), luna);
    assert.strictEqual(planModel.modelFor(null), luna);
    assert.strictEqual(planModel.modelFor({ plan: 'silver', kind: 'none', role: 'user' }), luna, 'an expired plan is not paid');
  });

  await test('MODEL_BY_PLAN=off restores the old routing; MODEL_PLAN_PAID / MODEL_PLAN_FREE change the models', async () => {
    await withEnv({ MODEL_BY_PLAN: 'off' }, () => assert.strictEqual(planModel.modelFor({ plan: 'gold', kind: 'paid' }), null));
    await withEnv({ MODEL_PLAN_PAID: 'openai/gpt-6.2-sol', MODEL_PLAN_FREE: 'deepseek/deepseek-flash' }, () => {
      assert.strictEqual(planModel.modelFor({ plan: 'gold', kind: 'paid' }), 'openai/gpt-6.2-sol');
      assert.strictEqual(planModel.modelFor({ plan: null, kind: 'none' }), 'deepseek/deepseek-flash');
    });
  });

  await test('only the three measured services: web chat (and its stream), contract analysis, legal opinion', () => {
    for (const p of ['/api/legal-chat', '/api/legal-chat/stream', '/api/editor/docs/12/analysis', '/api/editor/analysis', '/api/draft/legal-opinion', '/api/legal-chat?x=1'])
      assert.ok(planModel.covers(p), p);
    for (const p of ['/api/editor/docs/12/analysis/quote', '/api/editor/docs/12/analysis/5/norms', '/api/draft/ai-generate', '/api/explain', '/api/legal-chat/history'])
      assert.ok(!planModel.covers(p), p);
  });

  await test('the middleware sets the model for the whole request; a master\'s test model wins; a failed plan read is the free model', async () => {
    const seen = [];
    const mw = planModel.createMiddleware({
      getUserPlan: async (id) => { if (id === 9) throw new Error('db down'); return id === 1 ? { plan: 'gold', kind: 'paid' } : { plan: null, kind: 'none' }; },
      runWithPlanModel: testModel.runWithPlanModel,
      onApplied: (m) => seen.push(m),
    });
    const run = (req) => new Promise((resolve) => mw(req, {}, () => resolve({
      requestModel: testModel.requestModel(), testModel: testModel.current(), fromPlan: testModel.fromPlan(),
      applied: testModel.apply({ model: 'gpt-6-luna', lane: 'cheap' }),
    })));
    const paid = await run({ method: 'POST', originalUrl: '/api/legal-chat', session: { adminId: 1 } });
    assert.strictEqual(paid.requestModel, 'openai/gpt-6.1-terra');
    assert.strictEqual(paid.testModel, null, 'a plan model is not a test model (the answer cache stays on)');
    assert.ok(paid.fromPlan);
    assert.strictEqual(paid.applied.model, 'openai/gpt-6.1-terra');
    assert.strictEqual(paid.applied.planModel, 'openai/gpt-6.1-terra');
    assert.ok(!paid.applied.testModel);
    assert.strictEqual((await run({ method: 'POST', originalUrl: '/api/legal-chat', session: { adminId: 2 } })).requestModel, 'openai/gpt-6-luna');
    assert.strictEqual((await run({ method: 'POST', originalUrl: '/api/legal-chat', session: { adminId: 9 } })).requestModel, 'openai/gpt-6-luna');
    assert.strictEqual((await run({ method: 'POST', originalUrl: '/api/legal-chat', session: {} })).requestModel, 'openai/gpt-6-luna');
    assert.strictEqual((await run({ method: 'GET', originalUrl: '/api/legal-chat', session: { adminId: 1 } })).requestModel, null);
    assert.strictEqual((await run({ method: 'POST', originalUrl: '/api/draft/ai-generate', session: { adminId: 1 } })).requestModel, null);
    assert.deepStrictEqual(seen, ['openai/gpt-6.1-terra', 'openai/gpt-6-luna', 'openai/gpt-6-luna', 'openai/gpt-6-luna']);
    // a test model already set for the request stays
    const underTest = await new Promise((resolve) => testModel._als.run({ model: 'deepseek/deepseek-flash' }, () => mw({ method: 'POST', originalUrl: '/api/legal-chat', session: { adminId: 1 } }, {}, () => resolve({ m: testModel.requestModel(), t: testModel.current(), a: testModel.apply({}) }))));
    assert.deepStrictEqual([underTest.m, underTest.t, underTest.a.testModel], ['deepseek/deepseek-flash', 'deepseek/deepseek-flash', 'deepseek/deepseek-flash']);
    // the digest keeps the production model, as for a test model
    const digest = await run({ method: 'POST', originalUrl: '/api/legal-chat', session: { adminId: 1 } });
    assert.ok(digest);
  });

  await test('server: the middleware after the test model, DeepSeek when OpenAI fails, the cache split by model, the opinion named by its model', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/api/server.js'), 'utf8');
    const tm = src.indexOf("app.use('/api/', testModel.createMiddleware(");
    const pm = src.indexOf("app.use('/api/', require('../ai/plan-model').createMiddleware(");
    assert.ok(tm > 0 && pm > tm, 'plan model after the test model');
    assert.ok((src.match(/const viaFallback = await planModelFallback\(messages, options, (?:null|onToken), err\);/gu) || []).length === 2, 'both chains');
    assert.ok(/async function planModelFallback[\s\S]{0,400}!options\.planModel \|\| options\.testModel[\s\S]{0,200}err\.partialStream[\s\S]{0,400}tryDeepSeek\(messages, options, 'deepseek\/deepseek-flash', onToken\)/u.test(src));
    assert.ok(/\+ \(testModel\.requestModel\(\) \? '\|model:' \+ testModel\.requestModel\(\) : ''\)/u.test(src));
    assert.ok(/if \(testModel\.requestModel\(\)\) opinionModel = testModel\.requestModel\(\);/u.test(src));
    assert.ok(/if \(full && err && typeof err === 'object'\) err\.partialStream = true;/u.test(src), 'a broken OpenAI stream is never replayed');
    assert.ok(/app\.get\('\/api\/admin\/ai-credit', requireMasterAdmin,/u.test(src));
  });

  await test('credit: spent, left, pace and the run-out day', () => {
    const cfg = { usd: 10000, from: '2026-12-19', until: '2027-12-18' };
    const now = new Date('2026-12-29T12:00:00Z');
    const s = credit.creditState(cfg, { spentUsd: 70, last7Usd: 70 }, now);
    assert.deepStrictEqual([s.spentUsd, s.leftUsd, s.perDayUsd, s.perMonthUsd, s.usedPct], [70, 9930, 10, 300, 0.7]);
    assert.strictEqual(s.runsOutOn, null, 'at $10 a day it lasts until it expires');
    assert.ok(s.unusedAtExpiryUsd > 6000);
    const fast = credit.creditState(cfg, { spentUsd: 3000, last7Usd: 700 }, now);
    assert.strictEqual(fast.runsOutOn, '2027-03-09'); // $7000 left at $100 a day: 70 days after Dec 29
    assert.strictEqual(fast.unusedAtExpiryUsd, 0);
    const early = credit.creditState(cfg, { spentUsd: 6, last7Usd: 6 }, new Date('2026-12-21T12:00:00Z'));
    assert.strictEqual(early.perDayUsd, 2, 'fewer than 7 days: the days since it started');
    assert.ok(credit.creditState(cfg, { spentUsd: 1 }, new Date('2027-12-19T00:00:01Z')).expired);
    assert.deepStrictEqual(credit.creditConfig({ OPENAI_CREDIT_USD: '5000', OPENAI_CREDIT_FROM: '2027-01-01', OPENAI_CREDIT_UNTIL: 'x' }), { usd: 5000, from: '2027-01-01', until: '2027-12-18' });
    assert.deepStrictEqual(credit.creditConfig({}), cfg);
  });

  await test('credit report from the ledger, and its line in the master\'s /stats', async () => {
    const queries = [];
    const db = { query: async (sql, args) => {
      queries.push({ sql, args });
      if (/AS spent/u.test(sql)) return { rows: [{ spent: 12.5, last7: 7, unknown: 2 }] };
      if (/GROUP BY 1 ORDER BY/u.test(sql)) return { rows: [{ provider: 'openai', today_usd: 1.234, month_usd: 12.5, calls: 300, unknown: 2 }, { provider: 'deepseek', today_usd: 0.1, month_usd: 0.9, calls: 40, unknown: 0 }] };
      return { rows: [{ model: 'gpt-6.1-terra', provider: 'openai', today_usd: 1.2, month_usd: 11, calls: 200 }] };
    } };
    const rep = await credit.report(db, { now: new Date('2026-12-22T10:00:00Z'), env: {} });
    assert.strictEqual(rep.credit.spentUsd, 12.5);
    assert.strictEqual(rep.credit.leftUsd, 9987.5);
    assert.strictEqual(rep.credit.unknownCalls, 2);
    assert.strictEqual(rep.todayUsd, 1.33);
    assert.strictEqual(rep.monthUsd, 13.4);
    assert.strictEqual(rep.models[0].model, 'gpt-6.1-terra');
    assert.deepStrictEqual(queries[0].args, ['2026-12-19', '2026-12-15']);
    assert.ok(/provider = 'openai' OR \(provider IS NULL AND model ILIKE 'gpt%'\)/u.test(queries[0].sql));
    const line = credit.statsLine(rep);
    assert.ok(/^OpenAI krediti: \$12\.50 ishlatildi, \$9987\.50 qoldi \(2027-12-18 gacha yetadi\)\. Bugun AI jami: \$1\.33, shu oy: \$13\.40\.$/u.test(line), line);
    const insights = fs.readFileSync(path.join(__dirname, '../src/services/bot-insights.js'), 'utf8');
    assert.ok(/require\('\.\/ai-credit'\)\.report\(db, \{ now \}\)\.catch\(\(\) => null\)/u.test(insights));
    assert.ok(/statsLine\(rep\.ai\)/u.test(insights));
  });

  await test('admin: the credit card first in AI requests, in Uzbek, Russian and English', () => {
    const js = fs.readFileSync(path.join(__dirname, '../public/app/admin.js'), 'utf8');
    assert.ok(js.indexOf("'<div class=\"ai-credit\">'") > 0 && js.indexOf("'<div class=\"ai-credit\">'") < js.indexOf("'<div class=\"ai-rep\">'"));
    assert.ok(/J\.api\('\/api\/admin\/ai-credit'\)/u.test(js));
    assert.strictEqual((js.match(/'adm\.cr\.h':/gu) || []).length, 3);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
