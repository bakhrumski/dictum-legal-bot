'use strict';

/**
 * The production model by the user's plan (owner, 2026-12-22, after the
 * 2026-12-19/20 comparison in Boshqaruv -> Model solishtirish):
 *
 *   paid plans (silver, gold, platinum), master and staff  -> GPT-6.1 Terra
 *   everyone else (free, sinov, no plan)                    -> GPT-6 Luna
 *
 * for the three services measured: chat (web), contract analysis (the
 * editor's analysis) and the legal opinion. As in the comparison, the model
 * is set for the whole request - the answer and its helpers (search plan,
 * checks) - through the same request scope as a master's test model
 * (src/ai/test-model.js; a test model set by a master wins). When OpenAI
 * fails, the call goes to DeepSeek Flash, then to the last resort
 * (server.js callOpenAIChain).
 *
 * Telegram, drafting, explanations and OCR are not changed here.
 *
 *   MODEL_BY_PLAN=off           the old routing (DeepSeek first) for everyone
 *   MODEL_PLAN_PAID=<id>        default openai/gpt-6.1-terra
 *   MODEL_PLAN_FREE=<id>        default openai/gpt-6-luna
 */

const PAID_PLANS = new Set(['silver', 'gold', 'platinum']);
const PATHS = [
  /^\/api\/legal-chat(?:\/stream)?$/u,
  /^\/api\/editor\/docs\/[^/]+\/analysis$/u,
  /^\/api\/editor\/analysis$/u,
  /^\/api\/draft\/legal-opinion$/u,
];

const off = () => String(process.env.MODEL_BY_PLAN || '').trim().toLowerCase() === 'off';
const paidModel = () => String(process.env.MODEL_PLAN_PAID || '').trim() || 'openai/gpt-6.1-terra';
const freeModel = () => String(process.env.MODEL_PLAN_FREE || '').trim() || 'openai/gpt-6-luna';

/** Whether a plan row (subscription-tiers getUserPlan) is a paying or staff account. */
function isPaid(u) {
  if (!u) return false;
  if (u.plan === 'master' || u.staff || (u.role && u.role !== 'user')) return true;
  // a master's test entitlement (kind 'test') with a paid plan's name previews that plan
  return (u.kind === 'paid' || u.kind === 'test') && PAID_PLANS.has(u.plan);
}

/** The model for a plan row, or null when MODEL_BY_PLAN=off. */
function modelFor(u) {
  if (off()) return null;
  return isPaid(u) ? paidModel() : freeModel();
}

/** Whether a request path is one of the measured services. */
function covers(path) {
  const p = String(path || '').split('?')[0];
  return PATHS.some(rx => rx.test(p));
}

/**
 * Express middleware (after the test-model one). getUserPlan(adminId) reads
 * the plan; a failure to read it gives the free model, never an error.
 */
function createMiddleware({ getUserPlan, runWithPlanModel, onApplied = () => {} }) {
  return async (req, res, next) => {
    if (off() || req.method !== 'POST' || !covers(req.originalUrl || req.url)) return next();
    let u = null;
    const adminId = req.session && req.session.adminId;
    if (adminId) { try { u = await getUserPlan(adminId); } catch (_) { u = null; } }
    const model = modelFor(u);
    if (!model) return next();
    try { onApplied(model, req); } catch (_) { /* annotation must not block the request */ }
    return runWithPlanModel(model, next);
  };
}

module.exports = { createMiddleware, modelFor, isPaid, covers, PAID_PLANS };
