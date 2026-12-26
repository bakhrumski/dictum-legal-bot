'use strict';

/**
 * Standard API prices in USD per 1M tokens.
 *
 * Keep this module deliberately small and provider-neutral: the request
 * routers, spend log, Hermes shadow report, and tests all use one source of
 * truth instead of silently drifting apart.
 *
 * Sources checked 2026-08-11:
 * - https://developers.openai.com/api/docs/models/compare
 * - https://ai.google.dev/gemini-api/docs/pricing
 */
const MODEL_PRICING = Object.freeze({
  'gpt-5.6-sol':      Object.freeze({ in: 5.00, out: 30.00, cached: 0.50 }),
  'gpt-5.6':          Object.freeze({ in: 5.00, out: 30.00, cached: 0.50 }),
  'gpt-5.6-terra':    Object.freeze({ in: 2.00, out: 12.00, cached: 0.20 }),
  'gpt-5.6-luna':     Object.freeze({ in: 0.20, out:  1.20, cached: 0.02 }),
  'gemini-2.5-flash': Object.freeze({ in: 0.30, out:  2.50, cached: 0.03 }),
  // GPT-6, Standard processing, short-context rates (OpenAI pricing page,
  // checked 2026-09-23). Long-context requests bill at roughly double; this
  // table does not model that, so long prompts are under-reported here.
  'gpt-6-astra':      Object.freeze({ in: 10.00, out: 50.00, cached: 1.00 }),
  'gpt-6-sol':        Object.freeze({ in:  2.00, out: 10.00, cached: 0.20 }),
  'gpt-6-luna':       Object.freeze({ in:  0.10, out:  0.50, cached: 0.01 }),
  // The later GPT-6 versions (developers.openai.com/api/docs/pricing, read
  // 2026-12-19), Standard, short context (up to 272 000 input tokens; above
  // that the long rate bills the whole request).
  'gpt-6.1-terra':    Object.freeze({ in:  1.00, out:  5.00, cached: 0.05 }),
  'gpt-6.1-sol':      Object.freeze({ in:  2.00, out: 10.00, cached: 0.10 }),
  'gpt-6.2-sol':      Object.freeze({ in:  2.00, out: 10.00, cached: 0.10 }),
  'gpt-6.2-astra':    Object.freeze({ in:  8.00, out: 40.00, cached: 0.40 }),
  'gpt-6.3-astra':    Object.freeze({ in:  8.00, out: 40.00, cached: 0.40 }),
  'text-embedding-3-small': Object.freeze({ in: 0.02, out: 0, cached: 0.02 }),
  // VoiceLab list prices from the VoiceLab console, checked 2026-09-23. These
  // are the undiscounted rates on purpose: a trial bought at a discount has to
  // be judged at the price the platform would pay after it.
  'voicelab/aisha-comet': Object.freeze({ in: 0.45, out:  0.70, cached: null }),
  'voicelab/aisha-orbit': Object.freeze({ in: 1.20, out:  4.20, cached: null }),
  'voicelab/aisha-halo':  Object.freeze({ in: 3.20, out: 12.70, cached: null }),
  // DeepSeek (api-docs.deepseek.com/quick_start/pricing, 2026-10-12): the
  // PEAK rates (01-04 and 06-10 UTC, Mon-Fri); off-peak is half. One price
  // per model here, so off-peak calls are reported at up to twice their
  // cost - an over-statement, never an under-statement.
  'deepseek/deepseek-flash': Object.freeze({ in: 0.30, out: 1.20, cached: 0.006 }),
  'deepseek/deepseek-v4-pro': Object.freeze({ in: 1.32, out: 3.96, cached: 0.044 }),
  // the same API model with thinking on (reasoning is billed as output)
  'deepseek/deepseek-flash-thinking': Object.freeze({ in: 0.30, out: 1.20, cached: 0.006 }),
  // Z.AI (docs.z.ai/guides/overview/pricing, 2026-10-12): GLM-5.3-Flash;
  // reasoning is billed as output (no separate field in usage)
  'zai/glm-5.3-flash': Object.freeze({ in: 0.15, out: 0.50, cached: 0.03 }),
  // Gemini 3.5 Transcribe (ai.google.dev/gemini-api/docs/pricing, 2026-10-14):
  // audio input $2.00 / 1M (~$0.003 a minute), text output $12.00 / 1M
  // (~$0.002 a minute); public preview
  'gemini-3.5-transcribe': Object.freeze({ in: 2.00, out: 12.00, cached: null }),
  // Live transcription (aistudio.google.com/docs/pricing, 2026-12-25): the
  // stable model and the one before it
  'gemini-transcribe-live-1': Object.freeze({ in: 2.50, out: 15.00, cached: null }),
  'gemini-3.5-transcribe-live': Object.freeze({ in: 3.50, out: 21.00, cached: null }),
  // Gemini 3.5 Flash-Lite (GA, 2026-07): $0.30 in (text/image/video), $2.50
  // out incl. thinking (ai.google.dev pricing, 2026-10-14)
  'gemini-3.5-flash-lite': Object.freeze({ in: 0.30, out: 2.50, cached: 0.03 }),
  // Gemini 3.6 Flash: $0.75 / $3.75 through 2026-12-31, then $1.50 / $7.50
  // (ai.google.dev pricing, 2026-10-14). Dated in PRICE_SCHEDULE below: the
  // flat figure would price every 2027 call at half its cost.
  'gemini-3.6-flash': Object.freeze({ in: 0.75, out: 3.75, cached: null }),
});

/**
 * Prices that change on a known date (2026-10-20 review). The entry in
 * MODEL_PRICING is the price before the first step; from each `from` date
 * (UTC) the step's price applies. Read through priceAt().
 */
const PRICE_SCHEDULE = Object.freeze({
  'gemini-3.6-flash': Object.freeze([Object.freeze({ from: '2027-01-01', in: 1.50, out: 7.50, cached: null })]),
});

/** A model's price at a moment (default now), from MODEL_PRICING and PRICE_SCHEDULE; null if unpriced. */
function priceAt(model, at = Date.now()) {
  const key = String(model || '').toLowerCase();
  let price = MODEL_PRICING[key] || null;
  for (const step of PRICE_SCHEDULE[key] || []) if (new Date(at).getTime() >= Date.parse(`${step.from}T00:00:00Z`)) price = step;
  return price;
}

/**
 * VoiceLab calls are logged as 'voicelab/<model>'. The table above carries
 * the list prices; VOICELAB_PRICES (JSON, USD per 1M tokens, keyed by
 * VoiceLab model id) overrides them without a deploy when VoiceLab reprices:
 *   {"aisha-comet":{"in":0.45,"out":0.70}}
 * A model priced in neither place returns null like any unknown model, so it
 * is never silently reported as free.
 */
function voicelabPricing(model) {
  const m = /^voicelab\/(.+)$/i.exec(String(model || ''));
  if (!m) return null;
  let table;
  try { table = JSON.parse(process.env.VOICELAB_PRICES || '{}'); } catch (_) { return null; }
  const entry = table && table[m[1].toLowerCase()];
  if (!entry || !Number.isFinite(Number(entry.in)) || !Number.isFinite(Number(entry.out))) return null;
  return {
    in: Number(entry.in),
    out: Number(entry.out),
    cached: Number.isFinite(Number(entry.cached)) ? Number(entry.cached) : null,
  };
}

function normalizeCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

/**
 * Calculate token cost for a known model. Returns null for an unknown model
 * so an externally hosted Hermes model is never misleadingly reported as
 * free merely because its provider price is not configured here.
 */
function calculateTokenCost(model, { inTokens = 0, outTokens = 0, cachedTokens = 0 } = {}) {
  const pricing = voicelabPricing(model) || priceAt(model) || overridePricing(model);
  if (!pricing) return null;

  const input = normalizeCount(inTokens);
  const output = normalizeCount(outTokens);
  const cached = Math.min(input, normalizeCount(cachedTokens));
  const fresh = Math.max(0, input - cached);

  return (fresh / 1e6) * pricing.in
    + (cached / 1e6) * (pricing.cached != null ? pricing.cached : pricing.in)
    + (output / 1e6) * pricing.out;
}

// ── Where each price comes from (2026-10-03) ─────────────────────────────────
// A row's cost is stored with a snapshot of the price it was computed from, so
// a later price change never rewrites an old request's cost. Prices are USD
// per 1M tokens; "confirmation" says who stands behind the number.
const PRICING_SOURCES = Object.freeze({
  openai_2026_08_11: { source: 'https://developers.openai.com/api/docs/models/compare', effectiveFrom: null, checkedAt: '2026-08-11', confirmation: 'official_list' },
  openai_2026_09_23: { source: 'OpenAI pricing page, Standard processing, short context', effectiveFrom: null, checkedAt: '2026-09-23', confirmation: 'official_list' },
  openai_2026_12_19: { source: 'https://developers.openai.com/api/docs/pricing (Standard, short context: up to 272 000 input tokens)', effectiveFrom: null, checkedAt: '2026-12-19', confirmation: 'official_list' },
  gemini_2026_08_11: { source: 'https://ai.google.dev/gemini-api/docs/pricing (paid tier; the free tier bills $0)', effectiveFrom: null, checkedAt: '2026-08-11', confirmation: 'official_list' },
  voicelab_2026_09_23: { source: 'VoiceLab console list prices', effectiveFrom: null, checkedAt: '2026-09-23', confirmation: 'provider_console' },
  zai_2026_10_12: { source: 'https://docs.z.ai/guides/overview/pricing', effectiveFrom: null, checkedAt: '2026-10-12', confirmation: 'official_list' },
  gemini_2026_10_14: { source: 'https://ai.google.dev/gemini-api/docs/pricing (Gemini 3.5 Transcribe, paid tier; preview)', effectiveFrom: null, checkedAt: '2026-10-14', confirmation: 'official_list' },
  gemini_live_2026_12_25: { source: 'https://aistudio.google.com/docs/pricing (Gemini Transcribe Live 1 and 3.5 Transcribe Live, paid tier)', effectiveFrom: null, checkedAt: '2026-12-25', confirmation: 'official_list' },
  gemini_flash_2026_10_14: { source: 'https://ai.google.dev/gemini-api/docs/pricing (Gemini 3.5 Flash-Lite and 3.6 Flash, paid tier; 3.6 Flash doubles from 2027-01-01, see PRICE_SCHEDULE)', effectiveFrom: null, checkedAt: '2026-10-14', confirmation: 'official_list' },
  deepseek_2026_10_12: { source: 'https://api-docs.deepseek.com/quick_start/pricing/ (peak rates; off-peak is half)', effectiveFrom: null, checkedAt: '2026-10-12', confirmation: 'official_list' },
});

const PRICE_SOURCE_OF = Object.freeze({
  'gpt-5.6-sol': 'openai_2026_08_11', 'gpt-5.6': 'openai_2026_08_11', 'gpt-5.6-terra': 'openai_2026_08_11', 'gpt-5.6-luna': 'openai_2026_08_11',
  'gemini-2.5-flash': 'gemini_2026_08_11',
  'gpt-6-astra': 'openai_2026_09_23', 'gpt-6-sol': 'openai_2026_09_23', 'gpt-6-luna': 'openai_2026_09_23',
  'gpt-6.1-terra': 'openai_2026_12_19', 'gpt-6.1-sol': 'openai_2026_12_19', 'gpt-6.2-sol': 'openai_2026_12_19', 'gpt-6.2-astra': 'openai_2026_12_19', 'gpt-6.3-astra': 'openai_2026_12_19',
  'text-embedding-3-small': 'openai_2026_08_11',
  'voicelab/aisha-comet': 'voicelab_2026_09_23', 'voicelab/aisha-orbit': 'voicelab_2026_09_23', 'voicelab/aisha-halo': 'voicelab_2026_09_23',
  'deepseek/deepseek-flash': 'deepseek_2026_10_12', 'deepseek/deepseek-v4-pro': 'deepseek_2026_10_12', 'deepseek/deepseek-flash-thinking': 'deepseek_2026_10_12',
  'zai/glm-5.3-flash': 'zai_2026_10_12',
  'gemini-3.5-transcribe': 'gemini_2026_10_14',
  'gemini-transcribe-live-1': 'gemini_live_2026_12_25', 'gemini-3.5-transcribe-live': 'gemini_live_2026_12_25',
  'gemini-3.5-flash-lite': 'gemini_flash_2026_10_14',
  'gemini-3.6-flash': 'gemini_flash_2026_10_14',
});

/**
 * VoiceLab credits -> USD at the owner's purchase: 1,200,000 credits for $90
 * (confirmed 2026-10-03), $0.000075 a credit. This converts credits the
 * provider REPORTS; how many credits a model, STT or TTS call uses is not
 * assumed here. VOICELAB_CREDIT_USD overrides it after a new purchase.
 */
const VOICELAB_CREDIT = Object.freeze({
  usdPerCredit: 90 / 1200000,
  source: 'owner-confirmed purchase: 1,200,000 credits = $90',
  checkedAt: '2026-10-03',
  confirmation: 'owner_confirmed',
});

function voicelabCreditUsd() {
  const override = Number(process.env.VOICELAB_CREDIT_USD);
  return Number.isFinite(override) && override > 0
    ? { ...VOICELAB_CREDIT, usdPerCredit: override, source: 'VOICELAB_CREDIT_USD', confirmation: 'env_override' }
    : VOICELAB_CREDIT;
}

/**
 * Owner-confirmed prices for models this table does not carry (2026-10-04:
 * gemini-embedding-001's price could not be checked from here), as JSON in
 * AI_PRICE_OVERRIDES, USD per 1M tokens:
 *   {"gemini-embedding-001":{"in":0.15,"out":0,"source":"ai.google.dev/pricing","checkedAt":"2026-10-04"}}
 * Without an entry the model's cost stays unknown.
 */
function overridePricing(model) {
  let table;
  try { table = JSON.parse(process.env.AI_PRICE_OVERRIDES || '{}'); } catch (_) { return null; }
  const e = table && table[String(model || '').toLowerCase()];
  if (!e || !Number.isFinite(Number(e.in))) return null;
  return {
    in: Number(e.in), out: Number.isFinite(Number(e.out)) ? Number(e.out) : 0,
    cached: Number.isFinite(Number(e.cached)) ? Number(e.cached) : null,
    source: e.source ? String(e.source).slice(0, 200) : 'AI_PRICE_OVERRIDES',
    checkedAt: e.checkedAt ? String(e.checkedAt).slice(0, 20) : null,
  };
}

/** The price a token cost is computed from, as stored with the row, or null. */
function pricingSnapshot(model) {
  const key = String(model || '').toLowerCase();
  const override = voicelabPricing(model);
  const custom = override ? null : overridePricing(model);
  const table = priceAt(key);
  const price = override || table || custom;
  if (!price) return null;
  const meta = custom && !table
    ? { source: custom.source, effectiveFrom: null, checkedAt: custom.checkedAt, confirmation: 'owner_confirmed' }
    : override
    ? { source: 'VOICELAB_PRICES', effectiveFrom: null, checkedAt: null, confirmation: 'env_override' }
    : (PRICING_SOURCES[PRICE_SOURCE_OF[key]] || { source: null, effectiveFrom: null, checkedAt: null, confirmation: 'unknown' });
  return {
    model: key, unit: 'USD per 1M tokens', currency: 'USD',
    in: price.in, out: price.out, cached: price.cached == null ? null : price.cached,
    ...meta,
  };
}

/**
 * The cost of one recorded call and where it came from:
 *   provider_reported — the provider returned the cost;
 *   calculated        — provider-reported usage (tokens, or VoiceLab credits)
 *                       times a price with a known source;
 *   estimated         — usage itself was estimated (e.g. characters / 4);
 *   unknown           — no usage, or no price: cost_usd stays null, never $0.
 * Token rules: cached input is part of input (billed at the cached rate);
 * reasoning tokens are part of output and are not added again.
 */
// Priced per successful request, not per token (2026-10-27): DeepSeek's Search
// and Fetch APIs, $0.75 per 1 000 requests that return HTTP 200 with a result;
// a failed or empty request is not billed (api-docs.deepseek.com/guides/search).
const REQUEST_PRICES = Object.freeze({
  'deepseek/tools-search': Object.freeze({ usd: 0.00075, source: 'https://api-docs.deepseek.com/quick_start/pricing/ (Search: $0.75 / 1 000 successful requests; billed from 2026-11-01)', checkedAt: '2026-10-27' }),
  'deepseek/tools-fetch': Object.freeze({ usd: 0.00075, source: 'https://api-docs.deepseek.com/quick_start/pricing/ (Fetch: $0.75 / 1 000 successful requests; billed from 2026-11-01)', checkedAt: '2026-10-27' }),
});

function costForUsage(model, usage = {}) {
  const u = usage || {};
  const perRequest = REQUEST_PRICES[model];
  if (perRequest) {
    const billed = Math.max(0, Number(u.billedRequests) || 0);
    return { costUsd: billed * perRequest.usd, costSource: 'calculated', snapshot: { basis: 'per successful request', usdPerRequest: perRequest.usd, currency: 'USD', source: perRequest.source, checkedAt: perRequest.checkedAt } };
  }
  if (Number.isFinite(Number(u.providerCostUsd)) && u.providerCostUsd !== null && u.providerCostUsd !== undefined) {
    return { costUsd: Number(u.providerCostUsd), costSource: 'provider_reported', snapshot: { basis: 'provider-reported cost', currency: 'USD' } };
  }
  if (Number.isFinite(Number(u.credits)) && u.credits !== null && u.credits !== undefined) {
    const rate = voicelabCreditUsd();
    return {
      costUsd: Number(u.credits) * rate.usdPerCredit,
      costSource: 'calculated',
      snapshot: { basis: 'provider-reported VoiceLab credits x credit rate', unit: 'USD per credit', currency: 'USD', usdPerCredit: rate.usdPerCredit, source: rate.source, checkedAt: rate.checkedAt, confirmation: rate.confirmation },
    };
  }
  const hasTokens = (u.inTokens != null && Number(u.inTokens) > 0) || (u.outTokens != null && Number(u.outTokens) > 0);
  const snapshot = pricingSnapshot(model);
  if (!hasTokens || !snapshot) return { costUsd: null, costSource: 'unknown', snapshot: snapshot || null };
  const costUsd = calculateTokenCost(model, { inTokens: u.inTokens, outTokens: u.outTokens, cachedTokens: u.cachedTokens });
  return { costUsd, costSource: u.estimated ? 'estimated' : 'calculated', snapshot };
}

// ── Upper bound of one call, before it is made (pilot budget, 2026-10-06) ──
// A strict budget can reserve a call's cost only if the call cannot cost
// more. That needs: a price with a known source; a hard cap on billed
// output (reasoning included); an upper bound on input tokens; and no
// billable part the table does not carry. Where any of these is missing the
// bound is null with the reason - never a guess.
//
//   - input: a byte-level BPE token is at least one UTF-8 byte, so the UTF-8
//     byte count of the text (plus a per-message overhead) bounds the input
//     tokens; an image, file or audio part has no such bound here;
//   - output: OpenAI Responses max_output_tokens caps visible output AND
//     reasoning; Gemini 2.5's maxOutputTokens does NOT cap its thinking
//     tokens (billed as output) - unbounded unless a thinking budget is set;
//   - VoiceLab may bill in credits whose rate per token is not confirmed -
//     its list price is not a proven upper bound;
//   - GPT-6 long-context requests bill at about double (not in the table):
//     the bound doubles every GPT-6 price;
//   - web search tool calls and their result tokens are billed on top and are
//     not priced here: unbounded.
const MESSAGE_OVERHEAD_TOKENS = 16;
const REQUEST_OVERHEAD_TOKENS = 64;
const BOUND_MULTIPLIER = Object.freeze({ 'gpt-6': 2 });

/** Upper bound on input tokens for text messages, or null (a non-text part). */
function inputTokenBound(messages) {
  if (!Array.isArray(messages)) return null;
  let n = REQUEST_OVERHEAD_TOKENS;
  for (const m of messages) {
    const content = m && (m.text != null ? m.text : m.content);
    if (Array.isArray(content)) {
      for (const part of content) {
        if (!part || (part.type && !/^(text|input_text)$/u.test(part.type))) return null;
        n += Buffer.byteLength(String(part.text || ''), 'utf8');
      }
    } else if (content != null && typeof content !== 'string') {
      return null;
    } else {
      n += Buffer.byteLength(String(content || ''), 'utf8');
    }
    n += MESSAGE_OVERHEAD_TOKENS;
  }
  return n;
}

/**
 * The most one call can cost: { usd, basis } or { usd: null, reason }.
 * model: as logged ('gpt-6-luna', 'voicelab/aisha-comet', ...).
 * inputTokensMax: from inputTokenBound; outputTokensMax: the cap sent to the
 * provider (it must cap reasoning too); thinkingUncapped / webSearch /
 * creditBilling: billable parts this table cannot bound.
 */
function callCostBound({ model, inputTokensMax = null, outputTokensMax = null, thinkingUncapped = false, webSearch = false, creditBilling = false, inputOnly = false } = {}) {
  const key = String(model || '').toLowerCase();
  if (webSearch) return { usd: null, reason: 'web search calls and result tokens are not priced' };
  if (thinkingUncapped) return { usd: null, reason: 'thinking tokens are not capped by the output limit' };
  if (creditBilling) return { usd: null, reason: 'billed in provider credits; credits per token not confirmed' };
  const snap = pricingSnapshot(key);
  if (!snap) return { usd: null, reason: 'no price with a known source' };
  if (!Number.isFinite(Number(inputTokensMax)) || inputTokensMax == null) return { usd: null, reason: 'input size has no upper bound (non-text input)' };
  // an embedding bills input only (its output price is 0)
  if (inputOnly && Number(snap.out) === 0) outputTokensMax = 0;
  else if (!Number.isFinite(Number(outputTokensMax)) || outputTokensMax == null || outputTokensMax <= 0) return { usd: null, reason: 'no output cap sent to the provider' };
  const mult = Object.entries(BOUND_MULTIPLIER).reduce((m, [prefix, k]) => (key.startsWith(prefix) ? Math.max(m, k) : m), 1);
  const usd = ((Number(inputTokensMax) * snap.in + Number(outputTokensMax) * snap.out) / 1e6) * mult;
  return { usd, basis: { model: key, inputTokensMax: Number(inputTokensMax), outputTokensMax: Number(outputTokensMax), in: snap.in, out: snap.out, multiplier: mult, priceSource: snap.source, checkedAt: snap.checkedAt } };
}

module.exports = { REQUEST_PRICES, MODEL_PRICING, PRICE_SCHEDULE, priceAt, PRICING_SOURCES, VOICELAB_CREDIT, calculateTokenCost, pricingSnapshot, costForUsage, voicelabCreditUsd, inputTokenBound, callCostBound };
