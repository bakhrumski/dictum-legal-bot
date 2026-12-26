#!/usr/bin/env node
'use strict';

/**
 * F2-0 of the focus design (docs/design/fokus-2-mahsulot.md, 2026-12-04): how should the editor's legal check
 * read a LONG contract? Evaluation only - never loaded by the server. DRY RUN BY DEFAULT: no AI call, nothing
 * sent anywhere.
 *
 * Three ways on the five synthetic contracts of scripts/lib/synthetic-contracts.js (about 11-28 pages):
 *
 *   A  digest     what the editor does today: analyzeDocumentText(forEditor) - a document over 14 000
 *                 characters is digested first (document-explain buildDigest), then ONE call analyses the digest.
 *   B  sections   the SAME production prompt, but the document itself, read part by part (parts cut at
 *                 headings, <= PART_MAX characters each), findings joined.
 *   C  ids        the way F2b took (since 2026-12-04 the editor's own reader, src/editor/legal-check.js, is what
 *                 runs here): part by part, every line carries an id of ours; the model returns the id of the
 *                 risky line instead of copying its words, no score, no praise, missing clauses from one extra
 *                 call that sees the outline only; an unreadable answer is repaired or asked once more.
 *
 * Measured per document and way: calls, tokens, cost at the list price, waiting time, findings, the share whose
 * place in the document is found (A, B: the excerpt word for word, as the editor looks for it; C: an id this
 * run issued), and how many of the PLANTED clauses got a finding on them. The planted clauses are a mechanical
 * yardstick, not a legal judgement, and nothing here says a finding is right: a lawyer reads the answers.
 *
 * Every call goes to DeepSeek deepseek-flash, the first provider of the editor's analysis in production, with
 * the caps production sends (the caller's cap x2). Not as in production: the redaction of identifiers
 * (src/privacy/redact.js) and the fall-back to another provider are not run - a failed call is a failed part.
 *
 *   node scripts/editor-analysis-eval.js                     the plan: documents, parts, reserve, the run sha
 *   node scripts/editor-analysis-eval.js --docs D1,D3 --arms A,C
 *
 * Live (only with the owner's approval) needs every one of:
 *   EDITOR_EVAL_LIVE=yes  --live  --budget-usd N (<= 2)  --out <dir outside the repo>  --approve <run sha>
 * The whole reserve (a bound per planned call from the price table) must fit N before the first call; each call
 * then takes its own bound from what is left and is not made if it does not fit; the measured cost replaces the
 * bound after the call (scripts/lib/eval-budget.js). Answers and the report go to --out only.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pricing = require('../src/ai/model-pricing');
const deepseek = require('../src/ai/deepseek');
const ex = require('../src/rag/document-explain');
const { analyzeDocumentText } = require('../src/ocr/routes');
const editorAnalysis = require('../src/editor/analysis');
const legalCheck = require('../src/editor/legal-check');
const evalBudget = require('./lib/eval-budget');
const { build } = require('./lib/synthetic-contracts');

const args = process.argv.slice(2);
const arg = (n, d = null) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const has = n => args.includes(n);
const REPO = path.resolve(__dirname, '..');

const MODEL = 'deepseek/deepseek-flash';
const BUDGET_CAP_USD = 2; // the owner's limit for F2-0
const PART_MAX = legalCheck.PART_MAX; // 8 000: analyzeDocumentText takes 9 000 characters whole
const DIGEST_FROM = 14000; // server.js digestLongDocumentDetailed: shorter documents pass whole
const SECTION_CONCURRENCY = 4;
const C_PART_MAX_TOKENS = legalCheck.PART_MAX_TOKENS;
const C_OUTLINE_MAX_TOKENS = legalCheck.OUTLINE_MAX_TOKENS;
const TOP = 12; // F2b: at most 12 findings shown
const LEVELS = { high: 0, medium: 1, low: 2 };
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');

/* ------------------------------------------------------------------ way C is the editor's own reader */

// the prompts, the parts, the ids and the outline are src/editor/legal-check.js's: one source, so what is
// measured here is what the editor runs
const { SYSTEM: C_SYSTEM, OUTLINE_SYSTEM: C_OUTLINE_SYSTEM, isHeading, splitParts, outlineOf, repairKeys } = legalCheck;

/** The parts with their ids, as the reader marks them: { parts: [{ index, text, marked }], byId: Map(id -> { line, part }), key }. */
function markLines(text) {
  const m = legalCheck.markParts(text);
  return { parts: m.parts, key: m.key, byId: new Map([...m.byId].map(([id, u]) => [id, { line: u.text, part: u.part, order: u.order }])) };
}

const fold = editorAnalysis.fold;
const words = s => (fold(s).match(/[\p{L}\p{N}]{4,}/gu) || []);

/** Where the planted clauses stand in the folded text. */
function plantedRanges(doc) {
  const f = fold(doc.text);
  return doc.planted.map(p => { const e = fold(p.sentence), at = f.indexOf(e); return { ...p, from: at, to: at < 0 ? -1 : at + e.length, words: new Set(words(p.sentence)) }; });
}

/**
 * What a way's findings come to (no AI): `risks` are [{ level, found, from, to, text }] - from / to in the
 * folded text for a located finding, `text` the model's own excerpt for one that was not located.
 */
function scoreRisks(doc, risks) {
  const planted = plantedRanges(doc);
  const located = risks.filter(r => r.found);
  const hits = planted.map(p => {
    const on = located.some(r => r.from < p.to && r.to > p.from);
    // not located, but most of the excerpt's words are the planted clause's: the model saw it, the page could not show where
    const near = !on && risks.some(r => { if (r.found) return false; const w = words(r.text); return w.length >= 5 && w.filter(x => p.words.has(x)).length / w.length >= 0.6; });
    return { key: p.key, where: p.where, located: on, mentionedOnly: near };
  });
  const sorted = [...located].sort((a, b) => a.from - b.from);
  let overlaps = 0;
  for (let i = 1; i < sorted.length; i++) if (sorted[i].from < sorted[i - 1].to) overlaps += 1;
  const top = [...risks].sort((a, b) => (LEVELS[a.level] ?? 3) - (LEVELS[b.level] ?? 3)).slice(0, TOP);
  // a finding that was not placed, but whose words are nearly all in ONE line of the document (a comma dropped, a
  // word moved): a looser search could show its line - not replace its words, the excerpt is not the document's
  const lineWords = String(doc.text).split('\n').filter(l => l.trim()).map(l => new Set(words(l)));
  const nearLine = risks.filter(r => {
    if (r.found) return false;
    const w = words(r.text);
    return w.length >= 5 && lineWords.some(set => w.filter(x => set.has(x)).length / w.length >= 0.85);
  }).length;
  return {
    risks: risks.length, located: located.length, locatedShare: risks.length ? located.length / risks.length : null, nearLineOnly: nearLine,
    top: top.length, topLocated: top.filter(r => r.found).length,
    levels: { high: risks.filter(r => r.level === 'high').length, medium: risks.filter(r => r.level === 'medium').length, low: risks.filter(r => r.level === 'low').length },
    planted: planted.length, plantedLocated: hits.filter(h => h.located).length, plantedMentionedOnly: hits.filter(h => h.mentionedOnly).length,
    plantedByPlace: hits, sameSentenceTwice: overlaps,
  };
}

/** A located excerpt's range in the folded text (the editor's own folding). */
function rangeOf(foldedText, excerpt) {
  const e = fold(excerpt);
  if (e.length < 4 || /\.\.\.|…/u.test(e)) return null;
  const at = foldedText.indexOf(e);
  return at < 0 ? null : { from: at, to: at + e.length };
}

/* ------------------------------------------------------------------ the provider call, counted and bounded */

function createCaller({ live, budget, record }) {
  // `messages` are { role, text }, as the server's callAI takes them
  return async function callAI(messages, options = {}, stage = 'call') {
    const maxTokens = deepseek.maxTokensFor(options.maxTokens || 8192);
    const bound = pricing.callCostBound({ model: MODEL, inputTokensMax: pricing.inputTokenBound(messages), outputTokensMax: maxTokens });
    const row = { stage: (options.detail && options.detail.phase) || stage, part: (options.detail && options.detail.part) || null, maxTokens, boundUsd: bound.usd, inputBytes: pricing.inputTokenBound(messages) };
    if (!live) { record({ ...row, status: 'planned' }); throw Object.assign(new Error('dry run'), { code: 'DRY_RUN' }); }
    const took = evalBudget.take(budget, bound.usd);
    if (!took.ok) { record({ ...row, status: 'not_made', reason: took.reason }); throw Object.assign(new Error(`budget: ${took.reason}`), { code: 'BUDGET' }); }
    const started = Date.now();
    try {
      const r = await deepseek.chatCompletion(messages, { maxTokens, temperature: options.temperature });
      const usd = pricing.calculateTokenCost(MODEL, r.usage);
      const s = evalBudget.settle(budget, bound.usd, { listUsd: usd }, { stage: row.stage });
      record({ ...row, status: 'ok', ms: Date.now() - started, ...r.usage, usd, costStatus: s.costStatus, truncated: !!r.truncated });
      return { text: r.text, provider: r.provider, truncated: r.truncated, usage: r.usage };
    } catch (e) {
      const usage = e && e.usage ? e.usage : null;
      const usd = usage ? pricing.calculateTokenCost(MODEL, usage) : null;
      // a call that may have reached the provider keeps its reserve unless its usage came back
      const s = evalBudget.settle(budget, bound.usd, { listUsd: usd }, { stage: row.stage });
      record({ ...row, status: 'failed', ms: Date.now() - started, ...(usage || {}), usd, costStatus: s.costStatus, reason: String((e && e.message) || 'error').slice(0, 160) });
      throw e;
    }
  };
}

async function inPool(items, fn, n) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

/** An answer as the reader parses it (a key without its opening quote is the one repair): the object, or null. */
const parseJson = (raw, { repair = true } = {}) => {
  const p = legalCheck.parseAnswer(raw);
  if (!p || (p.repaired && !repair)) return null;
  if (p.repaired) Object.defineProperty(p.json, '_repaired', { value: true });
  return p.json;
};

/* ------------------------------------------------------------------ the three ways */

async function armDigest(doc, callAI) {
  const info = { digested: false, digest: null };
  const digestLongDocument = async (full) => {
    if (ex.contentChars(full) <= DIGEST_FROM) return full;
    const d = await ex.buildDigest(full, { callAI: (m, o) => callAI(m, o, 'digest') });
    info.digested = true;
    info.digest = { chunks: d.chunks, readParts: d.readParts, failed: d.failed.length, cut: d.truncated.length, chars: d.text.length, calls: d.calls };
    return d.text;
  };
  const out = await analyzeDocumentText(doc.text, { callAI: (m, o) => callAI(m, o, 'final'), digestLongDocument, forEditor: true, langHint: doc.lang, endpoint: 'eval' });
  if (!out.analysis) return { ...info, parseErrors: 1, risks: [], missing: 0, compliance: 0, shaped: null };
  const shaped = editorAnalysis.shape(out.analysis, doc.text);
  const f = fold(doc.text);
  const risks = shaped.risks.map(r => { const at = r.found ? rangeOf(f, r.excerpt) : null; return { level: r.level, found: !!at, ...(at || {}), text: r.excerpt, replacement: !!r.replacement }; });
  return { ...info, parseErrors: 0, risks, missing: shaped.missing.length, compliance: shaped.compliance.length, score: shaped.score, shaped };
}

async function armSections(doc, callAI) {
  const parts = splitParts(doc.text);
  const f = fold(doc.text);
  let parseErrors = 0, failed = 0, missing = 0, compliance = 0;
  const shapedParts = [];
  const res = await inPool(parts, async (p) => {
    try {
      const out = await analyzeDocumentText(p.text, { callAI: (m, o) => callAI(m, { ...o, detail: { phase: 'section', part: String(p.index) } }, 'section'), digestLongDocument: null, forEditor: true, langHint: doc.lang, endpoint: 'eval' });
      if (!out.analysis) { parseErrors += 1; return []; }
      const shaped = editorAnalysis.shape(out.analysis, doc.text);
      shapedParts.push({ part: p.index, ...shaped });
      missing += shaped.missing.length; compliance += shaped.compliance.length;
      return shaped.risks.map(r => { const at = r.found ? rangeOf(f, r.excerpt) : null; return { level: r.level, found: !!at, ...(at || {}), text: r.excerpt, replacement: !!r.replacement, part: p.index }; });
    } catch (e) { if (e.code === 'DRY_RUN') return []; failed += 1; return []; }
  }, SECTION_CONCURRENCY);
  return { parts: parts.length, failedParts: failed, parseErrors, risks: res.flat(), missing, compliance, shaped: shapedParts };
}

/** The n-th time these words stand in the folded text (the reader's `occ`): { from, to } or null. */
function rangeOfNth(foldedText, excerpt, n = 0) {
  const e = fold(excerpt);
  if (e.length < 4) return null;
  let at = -1;
  for (let i = 0; i <= n; i++) { at = foldedText.indexOf(e, at + 1); if (at < 0) return null; }
  return { from: at, to: at + e.length };
}

async function armIds(doc, callAI) {
  const f = fold(doc.text);
  let result;
  try { result = await legalCheck.check(doc.text, { callAI: (m, o) => callAI(m, o, 'section'), langHint: editorAnalysis.docLang(doc.text), endpoint: 'eval' }); }
  catch (e) { if (e.code === 'DRY_RUN') return { risks: [], missing: 0, compliance: 0, parseErrors: 0 }; throw e; }
  const cov = result.coverage;
  let withReplacement = 0, keepsNumber = 0;
  const risks = result.risks.map((r) => {
    const at = rangeOfNth(f, r.excerpt, r.occ);
    if (r.replacement) { withReplacement += 1; const num = /^\s*(\d+(?:\.\d+)*\.)/u.exec(r.excerpt); if (!num || r.replacement.startsWith(num[1])) keepsNumber += 1; }
    return { level: r.level, found: !!at, ...(at || {}), text: r.excerpt, replacement: !!r.replacement, part: r.part };
  });
  return {
    parts: cov.parts, failedParts: cov.unread.length, parseErrors: cov.unread.filter(u => u.why !== 'failed').length, risks,
    missing: result.missing.length, compliance: 0, invalidIds: cov.refusedIds, repairedAnswers: cov.repaired, retriedParts: cov.retried,
    unreadParts: cov.unread.map(u => u.part), missingList: cov.missing, kept: result.risks.length, notKept: result.more, withReplacement, keepsNumber,
    shaped: result,
  };
}

const ARMS = { A: ['digest', armDigest], B: ['sections', armSections], C: ['ids', armIds] };

/* ------------------------------------------------------------------ the run */

function planOf(docs, armKeys) {
  return {
    model: MODEL, reader: legalCheck.VERSION, partMax: PART_MAX, digestFrom: DIGEST_FROM, top: TOP, arms: armKeys,
    caps: { final: deepseek.maxTokensFor(6144), digest: deepseek.maxTokensFor(ex.DIGEST_MAX_TOKENS), cPart: deepseek.maxTokensFor(C_PART_MAX_TOKENS), cOutline: deepseek.maxTokensFor(C_OUTLINE_MAX_TOKENS) },
    prompts: { cSystem: sha(C_SYSTEM).slice(0, 12), cOutline: sha(C_OUTLINE_SYSTEM).slice(0, 12), digest: sha(String(ex.DIGEST_SYSTEM)).slice(0, 12) },
    docs: docs.map(d => ({ id: d.id, sha256: sha(d.text).slice(0, 16), chars: d.chars })),
  };
}

const sum = (rows, k) => rows.reduce((n, r) => n + (Number(r[k]) || 0), 0);
function usageOf(calls) {
  const made = calls.filter(c => c.status === 'ok' || c.status === 'failed');
  return {
    calls: made.length, failedCalls: calls.filter(c => c.status === 'failed').length, notMade: calls.filter(c => c.status === 'not_made').length,
    truncatedCalls: calls.filter(c => c.truncated).length,
    inTokens: sum(made, 'inTokens'), outTokens: sum(made, 'outTokens'), cachedTokens: sum(made, 'cachedTokens'),
    usd: made.every(c => c.usd != null) ? sum(made, 'usd') : null, unknownCostCalls: made.filter(c => c.usd == null).length,
    byStage: Object.fromEntries([...new Set(calls.map(c => c.stage))].map(s => [s, { calls: calls.filter(c => c.stage === s).length, inTokens: sum(calls.filter(c => c.stage === s), 'inTokens'), outTokens: sum(calls.filter(c => c.stage === s), 'outTokens') }])),
  };
}

async function main() {
  const live = has('--live');
  const all = build();
  const pickDocs = arg('--docs') ? arg('--docs').split(',') : all.map(d => d.id);
  const armKeys = (arg('--arms') ? arg('--arms').split(',') : ['A', 'B', 'C']).filter(k => ARMS[k]);
  const docs = all.filter(d => pickDocs.includes(d.id));
  const plan = planOf(docs, armKeys);
  const budgetUsd = Number(arg('--budget-usd', '0'));
  const runSha = sha(JSON.stringify({ plan, budgetUsd })).slice(0, 12);

  // the dry pass: every planned call with its bound (the digest's re-reads are added at their limit)
  const dryCalls = [];
  for (const d of docs) {
    for (const k of armKeys) {
      const rows = [];
      const dry = createCaller({ live: false, budget: null, record: r => rows.push(r) });
      if (k === 'A') {
        const digested = ex.contentChars(d.text) > DIGEST_FROM;
        if (digested) {
          const chunks = ex.digestChunks(d.text).chunks;
          for (const c of chunks) await dry([{ role: 'system', text: String(ex.DIGEST_SYSTEM) }, { role: 'user', text: c.text }], { maxTokens: ex.DIGEST_MAX_TOKENS, detail: { phase: 'digest' } }).catch(() => {});
          // re-reads of cut parts: at most maxExtraCalls more, each no larger than the largest part
          const big = chunks.reduce((m, c) => (c.text.length > m.length ? c.text : m), '');
          for (let i = 0; i < ex.DIGEST_LIMITS.maxExtraCalls; i++) await dry([{ role: 'system', text: String(ex.DIGEST_SYSTEM) }, { role: 'user', text: big }], { maxTokens: ex.DIGEST_MAX_TOKENS, detail: { phase: 'digest_reread' } }).catch(() => {});
        }
        // the final call reads the digest (no longer than the document) or the document itself
        await dry([{ role: 'system', text: 'x'.repeat(4200) }, { role: 'user', text: d.text.slice(0, digested ? Math.min(d.text.length, 30000) : d.text.length) }], { maxTokens: 6144, detail: { phase: 'final' } }).catch(() => {});
      } else if (k === 'B') {
        for (const p of splitParts(d.text)) await dry([{ role: 'system', text: 'x'.repeat(4200) }, { role: 'user', text: p.text }], { maxTokens: 6144, detail: { phase: 'section' } }).catch(() => {});
      } else {
        // the reader may ask every part and the outline once more: the reserve holds both tries
        const m = markLines(d.text);
        for (let attempt = 1; attempt <= 2; attempt++) {
          for (const p of m.parts) await dry([{ role: 'system', text: C_SYSTEM }, { role: 'user', text: p.marked }], { maxTokens: C_PART_MAX_TOKENS, detail: { phase: 'section' } }).catch(() => {});
          await dry([{ role: 'system', text: C_OUTLINE_SYSTEM }, { role: 'user', text: outlineOf(d.text).text }], { maxTokens: C_OUTLINE_MAX_TOKENS, detail: { phase: 'outline' } }).catch(() => {});
        }
      }
      dryCalls.push({ doc: d.id, arm: k, calls: rows.length, reserveUsd: sum(rows, 'boundUsd'), inputBytes: sum(rows, 'inputBytes') });
    }
  }
  const reserve = sum(dryCalls, 'reserveUsd');

  console.log(`F2-0: the editor's legal check on long contracts - ${live ? 'LIVE' : 'dry run (no AI call)'}`);
  console.log(`model ${MODEL}; parts <= ${PART_MAX} chars; digest from ${DIGEST_FROM} chars; ways ${armKeys.join(', ')}`);
  for (const d of docs) console.log(`  ${d.id} ${d.type.padEnd(10)} ${d.lang}  ${String(d.chars).padStart(6)} chars  ${String(d.pages).padStart(4)} pages  parts ${splitParts(d.text).length}  planted ${d.planted.length}`);
  console.log('planned calls and reserve (a bound per call: UTF-8 bytes of the input + the output cap, at the list price):');
  for (const r of dryCalls) console.log(`  ${r.doc} ${r.arm}  calls <= ${String(r.calls).padStart(2)}  reserve $${r.reserveUsd.toFixed(4)}`);
  console.log(`whole reserve $${reserve.toFixed(4)}  (a reserve is not the expected cost)   run sha ${runSha}`);

  if (!live) { console.log('\ndry run only. Live: EDITOR_EVAL_LIVE=yes --live --budget-usd N --out <dir> --approve ' + runSha); return; }

  // ---- live
  const fail = m => { console.error('refused: ' + m); process.exit(2); };
  if (process.env.EDITOR_EVAL_LIVE !== 'yes') fail('EDITOR_EVAL_LIVE=yes is not set');
  if (!(budgetUsd > 0) || budgetUsd > BUDGET_CAP_USD) fail(`--budget-usd must be above 0 and at most ${BUDGET_CAP_USD}`);
  if (arg('--approve') !== runSha) fail(`--approve must be this run's sha (${runSha})`);
  const outDir = arg('--out') ? path.resolve(arg('--out')) : null;
  if (!outDir) fail('--out <dir> is needed');
  if (outDir === REPO || outDir.startsWith(REPO + path.sep)) fail('--out must be outside the repository');
  if (reserve > budgetUsd) fail(`the whole reserve $${reserve.toFixed(4)} does not fit the budget $${budgetUsd}`);
  if (!String(process.env.DEEPSEEK_API_KEY || '').trim()) fail('DEEPSEEK_API_KEY is not set');
  fs.mkdirSync(path.join(outDir, 'answers'), { recursive: true });
  fs.mkdirSync(path.join(outDir, 'documents'), { recursive: true });

  const budget = evalBudget.newBudget(budgetUsd);
  const results = [];
  for (const d of docs) {
    fs.writeFileSync(path.join(outDir, 'documents', `${d.id}.txt`), d.text);
    for (const k of armKeys) {
      const [name, run] = ARMS[k];
      const calls = [];
      const callAI = createCaller({ live: true, budget, record: r => calls.push(r) });
      const started = Date.now();
      let out, error = null;
      try { out = await run(d, callAI); } catch (e) { error = String((e && e.message) || e).slice(0, 200); out = { risks: [], missing: 0, compliance: 0, parseErrors: 0 }; }
      const ms = Date.now() - started;
      const { shaped, risks, ...rest } = out;
      const row = { doc: d.id, type: d.type, lang: d.lang, chars: d.chars, pages: d.pages, arm: k, way: name, ms, error, ...rest, ...scoreRisks(d, risks || []), usage: usageOf(calls) };
      results.push(row);
      fs.writeFileSync(path.join(outDir, 'answers', `${d.id}-${k}.json`), JSON.stringify({ doc: d.id, arm: k, planted: d.planted, result: shaped, calls }, null, 2));
      console.log(`  ${d.id} ${k} ${name.padEnd(8)} ${String(Math.round(ms / 1000)).padStart(4)} s  calls ${String(row.usage.calls).padStart(2)}  in ${String(row.usage.inTokens).padStart(6)}  out ${String(row.usage.outTokens).padStart(6)}  $${row.usage.usd == null ? 'unknown' : row.usage.usd.toFixed(4)}  findings ${String(row.risks).padStart(2)}  placed ${String(row.located).padStart(2)}  planted ${row.plantedLocated}/${row.planted}${error ? '  ERROR ' + error : ''}`);
      if (budget.halted) break;
    }
    if (budget.halted) { console.log('budget halted: ' + JSON.stringify(budget.haltedBy)); break; }
  }
  const report = { at: new Date().toISOString(), runSha, plan, budget: { usd: budgetUsd, spent: budget.spent, left: budget.left, heldUnknown: budget.heldUnknown, unknownCalls: budget.unknownCalls, halted: budget.halted }, results };
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`spent $${budget.spent.toFixed(4)} of $${budgetUsd} (list price); unknown-cost calls ${budget.unknownCalls}; report: ${path.join(outDir, 'report.json')}`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

module.exports = { splitParts, markLines, outlineOf, isHeading, scoreRisks, rangeOf, rangeOfNth, plantedRanges, usageOf, planOf, parseJson, repairKeys, C_SYSTEM, C_OUTLINE_SYSTEM, PART_MAX, TOP, BUDGET_CAP_USD, MODEL };
