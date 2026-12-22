'use strict';

/**
 * Narrow security audit with GPT-6.3 Astra (2026-12-22, owner: "Tor audit
 * rejasini tayyorla" -> "PR yoz"). Plan: the Claude Doc "juristAI: Astra bilan
 * tor xavfsizlik auditi rejasi". Master only, one run at a time, in the
 * background; nothing in the answer pipeline uses it.
 *
 * What is sent: only the source files and excerpts named in GROUPS below,
 * read from this server's own disk. Never .env files, logs, the database or
 * client documents. Before any call every excerpt is scanned for things that
 * look like secrets (API keys, bot tokens, private keys, passwords in URLs);
 * one hit stops the run before the first call. Environment variables are
 * sent as names only, never values.
 *
 * Two passes per group:
 *   1. find    - Astra reads the group and reports findings, each with an
 *                exact quote of the code, file and line, attacker and steps.
 *   2. refute  - the same code again (the prefix is identical, so OpenAI's
 *                prompt cache serves it at the cached price) and pass 1's
 *                findings: Astra tries to refute each one.
 * A finding that pass 2 refutes, or whose quote is not in the code that was
 * sent, is dropped (listed under "dropped" with the reason). What is left is
 * a list of leads for a human check, not proof: each is read and reproduced
 * by hand before any fix.
 *
 * Money: a hard cap (default $40, SECURITY_AUDIT_MAX_USD). Before each call
 * the most it can cost is added to what the run has spent; past the cap the
 * call is not made. Every request stays below 272k input tokens, where
 * OpenAI's long-context price would double the bill. The audit's spend is
 * recorded in llm_spend_log under its own endpoint and is kept out of the
 * customers' daily ceiling (LLM_DAILY_BUDGET_USD) in src/api/server.js.
 */

const MODEL = 'gpt-6.3-astra';
const DEFAULT_MAX_USD = 40;
const ENDPOINT = '/api/admin/security-audit';
// OpenAI list price per 1M tokens (developers.openai.com/api/docs/pricing.md,
// read 2026-12-21); used only for the bound before a call - the real cost is
// what the usage ledger records from the provider's usage
const PRICE = Object.freeze({ in: 8, out: 40 });
const LONG_CONTEXT_TOKENS = 272000;
const INPUT_TOKEN_LIMIT = 250000;
const PASS1_MAX_OUT = 40000;
const PASS2_MAX_OUT = 24000;
const RAW_KEEP = 4000;
const MAX_FINDINGS = 12;
const SEVERITIES = Object.freeze(['C', 'H', 'M', 'L']);

// a file of src/ or scripts/, JavaScript only: nothing else can be named
const SAFE_PATH = /^(src|scripts)\/[A-Za-z0-9_\-/.]+\.js$/u;

const s = (from, opts) => ({ path: 'src/api/server.js', from, ...opts });

const GROUPS = Object.freeze([
  {
    id: 'auth', name: 'Kirish va sessiya',
    focus: 'sign-in by password, by Telegram code and by Google; registration; password and account recovery; the session cookie and its store; requireAuth / requireMasterAdmin / requireStaff; the Word add-in bearer token; the realtime token bridge; same-origin checks; brute force and enumeration',
    files: [
      'src/auth/app-csp.js', 'src/auth/credential-routes.js', 'src/auth/credentials.js', 'src/auth/email-code.js', 'src/auth/login-routes.js',
      'src/auth/master-bootstrap.js', 'src/auth/oauth-host.js', 'src/auth/old-dashboard-gate.js', 'src/auth/otp.js', 'src/auth/recovery.js',
      'src/auth/same-origin.js', 'src/auth/telegram-auth-routes.js', 'src/auth/telegram-confirm.js', 'src/auth/telegram-login.js', 'src/auth/verify-code.js',
      s('const loginLimiter = rateLimit(', { to: 'function logAudit(req' }),
      s("app.post('/api/logout'", { lines: 40 }),
      s("app.post('/api/send-verification-code'", { to: "app.get('/api/tariff/plans'" }),
      s("app.post('/api/password-recovery/request'", { lines: 140 }),
      'src/addin/word-addin.js', 'src/workspace/realtime-auth.js',
    ],
  },
  {
    id: 'telegram', name: 'Telegram ulash va bot',
    focus: 'linking a Telegram account to a web account (/start payloads, /link), bot roles, the webhook secret, the test account, claiming chats; whether a Telegram user can act as another account or as staff',
    files: [
      'src/bot/auth-start.js', 'src/bot/link-guard.js', 'src/bot/webhook-auth.js', 'src/bot/telegram-roles.js', 'src/bot/test-account.js',
      'src/bot/telegram-portal.js', 'src/agents/telegram-claim.js',
      { path: 'src/bot/bot.js', from: 'bot.onText(/\\/link', lines: 160 },
      { path: 'src/bot/bot.js', from: 'bot.onText(/\\/start', lines: 200 },
    ],
  },
  {
    id: 'roles', name: 'Rollar va ma\'lumot ajratish',
    focus: 'whether one account can read or change another account\'s documents, matters, workspace files, client portal files, shared editor documents or invitations; role checks taken from the session versus the database; the master-only request headers',
    files: [
      'src/workspace/authz.js', 'src/workspace/routes.js', 'src/editor/access.js', 'src/editor/sharing.js', 'src/matters/portal.js',
      'src/sales/invites.js', 'src/sales/agents.js', 'src/database/rls-guard.js', 'src/rag/document-explain-route.js', 'src/ai/test-model.js',
    ],
  },
  {
    id: 'money', name: 'Pul va limitlar',
    focus: 'getting a paid plan or paid units without paying, quota and credit races (parallel requests), refunds that can be repeated, the test-account budget, OCR page limits, tariff routes',
    files: [
      'src/rag/tariff-ledger.js', 'src/ai/test-budget.js', 'src/ocr/scan-limits.js',
      s("app.get('/api/tariff/plans'", { to: "app.post('/api/password-recovery/request'" }),
    ],
  },
  {
    id: 'upload', name: 'Fayl yuklash',
    focus: 'file type and size checks, file names and storage paths (path traversal, overwriting), what an upload can make the server parse or fetch, editor import, OCR and drafting uploads, who can download a stored file',
    files: [
      'src/utils/upload-multer.js', 'src/workspace/storage.js', 'src/editor/import.js', 'src/editor/routes.js', 'src/ocr/routes.js', 'src/drafting/routes.js',
    ],
  },
  {
    id: 'privacy', name: 'Sirlar va maxfiylik',
    focus: 'encryption of stored client data and key rotation, behaviour with and without data keys configured, blind indexes, redaction before text goes to AI providers, the data access log, secrets written to logs',
    files: [
      'src/privacy/access-log.js', 'src/privacy/blind-index.js', 'src/privacy/chat-sessions.js', 'src/privacy/crypto.js', 'src/privacy/doc-privacy.js',
      'src/privacy/provider-choice.js', 'src/privacy/redact.js', 'src/privacy/request-text.js', 'scripts/data-key.js',
    ],
    envNames: true,
  },
]);

// Already fixed and already published in docs/audit/AUDIT_REPORT.md: Astra is asked not to repeat
// them. Open weaknesses that still wait for the owner's decision are NOT written here: the
// repository is public. A finding that repeats one of them is marked during the manual check.
const KNOWN = `Already fixed (do not report again unless you find a new, different way to exploit them): S1 bot token in Telegram file links returned to staff; S2 file routes not checking that the file belongs to a request the caller may open; S3 register/common creating accounts with an unconfirmed Telegram id; S4 forgeable Google OAuth state; S5 no attempt limit on the 4-digit recovery code and old sessions kept after a reset; S6 a DM UPDATE policy letting the parties and text be changed; a default master account with a published password; the Telegram webhook path matching any update; stored XSS in the request modal; open redirect after login; OTP and tokens written to logs; /api/recover/init.`;

const SYSTEM = `You are a senior application-security reviewer auditing the source code of juristAI, a Node.js / Express legal assistant for Uzbekistan: a web app and a Telegram bot in one process, PostgreSQL (Supabase), deployed on Render.
Roles: anonymous visitor; 'user' (a self-registered client on a free or paid plan); 'student'; 'lawyer'; 'master' (the owner and admins). Web sessions are express-session cookies stored in PostgreSQL; the Word add-in uses bearer tokens; Telegram users sign in with codes the bot sends.
You see only the excerpts given. Code you cannot see may add protections: when a finding depends on it, say so and name the file in needs_files instead of assuming.
Report only what an attacker could really exploit, or what loses money or exposes client data. Do not report code style, performance, missing tests, or generic hardening advice without a concrete path.
Each code line is shown as "<line number>| <code>". Cite line numbers from there and quote code exactly as it appears after "| ".
Answer with one JSON object only, no other text.`;

function pass1Task(group) {
  return `=== TASK ===
Group: ${group.name}. Focus: ${group.focus}.

${KNOWN}

Return ONLY this JSON object:
{"findings":[{"id":"F1","severity":"C|H|M|L","title":"one line","file":"src/...","line":123,"quote":"1-10 exact code lines from that file, copied after the '| '","attacker":"who (anonymous, user, lawyer, Telegram user, ...)","scenario":"the requests the attacker sends and what they get","why_not_blocked":"why the existing checks do not stop it","fix":"short, in words","confidence":"high|medium|low","needs_files":["files outside these excerpts that would confirm or refute it"]}]}
Severity: C = account takeover, master or staff access, reading or changing other clients' data, paid service for free at scale. H = the same with a real precondition, or loss of money or data for one account. M = a limited leak or abuse. L = minor.
At most ${MAX_FINDINGS} findings, strongest first, in English. If nothing is exploitable, return {"findings":[]}.`;
}

function pass2Task(findings) {
  return `=== TASK ===
Another reviewer reported these findings on the code above:
${JSON.stringify(findings)}

For each one, try hard to refute it from the code above: is the quoted code really there at that line, can that attacker reach it, does a middleware, an earlier check or a database constraint stop it?
Return ONLY this JSON object:
{"verdicts":[{"id":"F1","verdict":"confirmed|refuted|uncertain","severity":"C|H|M|L","reason":"one or two sentences that cite line numbers"}]}`;
}

// ---------------------------------------------------------------- sources

function safePath(p) {
  const x = String(p || '');
  return SAFE_PATH.test(x) && !x.includes('..') && !/(^|\/)\.env/iu.test(x);
}

/** The lines of one entry: a whole file, or an excerpt from a marker line to an end marker or a line count. */
function excerpt(text, entry) {
  const lines = String(text).split('\n');
  if (!entry.from) return { start: 1, lines };
  const i = lines.findIndex(l => l.includes(entry.from));
  if (i < 0) return null;
  let end = entry.lines ? Math.min(lines.length, i + entry.lines) : lines.length;
  if (entry.to) {
    const j = lines.findIndex((l, k) => k > i && l.includes(entry.to));
    if (j > i) end = Math.min(end, j);
  }
  return { start: i + 1, lines: lines.slice(i, end) };
}

const estTokens = (chars) => Math.ceil(chars / 3);

function buildGroup(group, readSource, envNames) {
  const files = [];
  const parts = [];
  const sent = {};   // path -> the raw lines sent, for the quote check
  for (const raw of group.files) {
    const entry = typeof raw === 'string' ? { path: raw } : raw;
    const label = entry.from ? `${entry.path} [${entry.from}]` : entry.path;
    if (!safePath(entry.path)) { files.push({ path: label, missing: 'not allowed' }); continue; }
    const text = readSource(entry.path);
    if (text == null) { files.push({ path: label, missing: 'file not found' }); continue; }
    const ex = excerpt(text, entry);
    if (!ex) { files.push({ path: label, missing: 'marker not found' }); continue; }
    const last = ex.start + ex.lines.length - 1;
    parts.push(`=== FILE ${entry.path} (lines ${ex.start}-${last}) ===\n` + ex.lines.map((l, k) => `${ex.start + k}| ${l}`).join('\n'));
    (sent[entry.path] = sent[entry.path] || []).push(...ex.lines);
    files.push({ path: label, lines: ex.lines.length, from: ex.start });
  }
  if (group.envNames && envNames && envNames.length) {
    parts.push(`=== ENVIRONMENT VARIABLE NAMES read by src/ (names only; values are not shown) ===\n${envNames.join(', ')}`);
  }
  const code = `GROUP: ${group.name}\n\n` + parts.join('\n\n');
  return { id: group.id, name: group.name, focus: group.focus, code, files, sent, chars: code.length, estTokens: estTokens(code.length + SYSTEM.length + 4000) };
}

// things that look like secrets; a hit stops the run before any call
const SECRET_PATTERNS = Object.freeze([
  ['OpenAI-style key', /\bsk-[A-Za-z0-9_-]{20,}/u],
  ['Telegram bot token', /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/u],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/u],
  ['Google API key', /\bAIza[0-9A-Za-z_-]{30,}/u],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{30,}/u],
  ['Slack token', /\bxox[abpr]-[A-Za-z0-9-]{20,}/u],
  ['JWT', /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/u],
  ['password in a URL', /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@'"`]+:[^\s@'"`$<>{}]{6,}@[A-Za-z0-9.-]+/u],
  ['add-in token', /\bjai_[A-Za-z0-9]{24,}/u],
]);

function scanSecrets(group) {
  const hits = [];
  for (const line of group.code.split('\n')) {
    for (const [kind, re] of SECRET_PATTERNS) {
      if (re.test(line)) hits.push({ group: group.id, kind, at: line.slice(0, line.indexOf('|') > 0 ? line.indexOf('|') : 0) || '?' });
    }
  }
  return hits;
}

function envNamesOf(texts) {
  const names = new Set();
  for (const t of texts) for (const m of String(t || '').matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/gu)) names.add(m[1]);
  return [...names].sort();
}

// ---------------------------------------------------------------- answers

function parseJson(text) {
  const t = String(text || '').replace(/^\s*```(?:json)?/u, '').replace(/```\s*$/u, '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch (_) { return null; }
}

const norm = (x) => String(x || '').replace(/\s+/gu, ' ').trim();

/** Is every non-empty quoted line present in the code that was sent for that file? */
function quoteFound(finding, sent) {
  const lines = sent[String(finding.file || '')];
  if (!lines) return false;
  const have = new Set(lines.map(norm));
  const joined = norm(lines.join('\n'));
  const q = String(finding.quote || '').split('\n').map(l => l.replace(/^\s*\d+\|\s?/u, '')).map(norm).filter(Boolean);
  if (!q.length) return false;
  return q.every(l => have.has(l) || joined.includes(l));
}

function cleanFindings(list) {
  return (Array.isArray(list) ? list : []).slice(0, MAX_FINDINGS).map((f, i) => ({
    id: String(f && f.id || `F${i + 1}`).slice(0, 12),
    severity: SEVERITIES.includes(String(f && f.severity)) ? f.severity : 'L',
    title: String(f && f.title || '').slice(0, 300),
    file: String(f && f.file || '').slice(0, 200),
    line: Number.isFinite(Number(f && f.line)) ? Number(f.line) : null,
    quote: String(f && f.quote || '').slice(0, 2000),
    attacker: String(f && f.attacker || '').slice(0, 200),
    scenario: String(f && f.scenario || '').slice(0, 1500),
    whyNotBlocked: String(f && (f.why_not_blocked || f.whyNotBlocked) || '').slice(0, 1000),
    fix: String(f && f.fix || '').slice(0, 800),
    confidence: ['high', 'medium', 'low'].includes(String(f && f.confidence)) ? f.confidence : 'low',
    needsFiles: (Array.isArray(f && f.needs_files) ? f.needs_files : []).map(x => String(x).slice(0, 200)).slice(0, 8),
  }));
}

/** Final list: pass 1 findings that pass 2 did not refute and whose quote is in the sent code. */
function judge(group, built) {
  const verdicts = new Map((group.verdicts || []).map(v => [String(v.id), v]));
  const kept = [];
  const dropped = [];
  for (const f of group.findings || []) {
    const v = verdicts.get(f.id) || null;
    const id = `${group.id}-${f.id}`;
    if (!quoteFound(f, built.sent)) { dropped.push({ id, group: group.id, title: f.title, reason: 'quote_missing' }); continue; }
    if (v && v.verdict === 'refuted') { dropped.push({ id, group: group.id, title: f.title, reason: 'refuted', why: String(v.reason || '').slice(0, 600) }); continue; }
    kept.push({ ...f, id, group: group.id, groupName: group.name,
      severity: v && SEVERITIES.includes(String(v.severity)) ? v.severity : f.severity,
      firstSeverity: f.severity,
      verdict: v ? (['confirmed', 'uncertain'].includes(v.verdict) ? v.verdict : 'uncertain') : 'unchecked',
      verdictReason: v ? String(v.reason || '').slice(0, 600) : '' });
  }
  return { kept, dropped };
}

const rank = (x) => SEVERITIES.indexOf(x.severity) * 10 + (x.verdict === 'confirmed' ? 0 : x.verdict === 'uncertain' ? 1 : 2);

// ---------------------------------------------------------------- the run

/**
 * deps:
 *   readSource(rel)     -> file text or null (rel is a path inside the repository)
 *   listSources()       -> relative paths of src/ JavaScript files (for env names)
 *   complete({ system, user, maxOutputTokens, label }) -> { text, usd, inTokens, outTokens, cachedTokens, truncated, unknownCost }
 *   save(report, status), load() -> { status, report } | null   (optional)
 *   now()               -> Date (optional)
 */
function createSecurityAudit(deps) {
  let running = false;
  let report = null;
  let step = null;
  let done = 0;
  let total = 0;
  let error = null;
  let restored = false;
  const now = deps.now || (() => new Date());

  function prepare() {
    const sources = typeof deps.listSources === 'function' ? deps.listSources().filter(safePath) : [];
    const envNames = envNamesOf(sources.map(p => deps.readSource(p)));
    return GROUPS.map(g => buildGroup(g, deps.readSource, envNames));
  }

  /** Sizes and expected cost, without any call (the page shows it before the button). */
  function preview() {
    const built = prepare();
    const groups = built.map(b => ({ id: b.id, name: b.name, chars: b.chars, estTokens: b.estTokens, files: b.files,
      tooLong: b.estTokens > INPUT_TOKEN_LIMIT }));
    const inTok = groups.reduce((a, g) => a + g.estTokens, 0);
    // pass 1 + pass 2 inputs (pass 2 mostly cached) and both output caps: the worst case
    const worstUsd = ((inTok * 2 * PRICE.in) + groups.length * (PASS1_MAX_OUT + PASS2_MAX_OUT) * PRICE.out) / 1e6;
    return { model: MODEL, groups, estTokens: inTok, worstUsd: Number(worstUsd.toFixed(2)), secrets: built.flatMap(scanSecrets) };
  }

  async function persist() {
    if (!deps.save || !report) return;
    try { await deps.save(report, report.status); } catch (e) { error = `save: ${String(e && e.message || e).slice(0, 160)}`; }
  }

  async function restore() {
    if (restored || running || !deps.load) return report;
    restored = true;
    try {
      const r = await deps.load();
      if (r && r.report) {
        report = r.report;
        // a run that was going on when the server restarted
        if (report.status === 'running') { report.status = 'stopped'; report.stopped = report.stopped || 'restart'; }
      }
    } catch (_) { /* the page still works without the saved report */ }
    return report;
  }

  const resumable = (r) => !!(r && r.status === 'stopped' && ['restart', 'error', 'budget'].includes(r.stopped)
    && (r.groups || []).some(g => !g.p1 || g.p1.status !== 'done' || (g.findings && g.findings.length && (!g.p2 || g.p2.status !== 'done'))));

  const boundUsd = (tokens, maxOut) => ((tokens * PRICE.in) + (maxOut * PRICE.out)) / 1e6;

  async function callPass(g, built, pass) {
    const isP1 = pass === 'p1';
    const user = built.code + '\n\n' + (isP1 ? pass1Task(built) : pass2Task(g.findings));
    const maxOut = isP1 ? PASS1_MAX_OUT : PASS2_MAX_OUT;
    const tokens = estTokens(SYSTEM.length + user.length);
    if (tokens >= LONG_CONTEXT_TOKENS - 2000) { g[pass] = { status: 'error', error: 'too_long', estTokens: tokens }; return 'skip'; }
    const bound = boundUsd(tokens, maxOut);
    if (report.spentUsd + bound > report.maxUsd + 1e-9) return 'budget';
    const t0 = Date.now();
    step = `${g.name}: ${isP1 ? '1-bosqich' : '2-bosqich'}`;
    g[pass] = { status: 'running', startedAt: now().toISOString() };
    await persist();
    let out;
    try {
      out = await deps.complete({ system: SYSTEM, user, maxOutputTokens: maxOut, label: `security-audit ${g.id} ${pass}` });
    } catch (e) {
      // a failed call may still have been billed: count its bound, the conservative figure
      const usd = Number(e && e.usd);
      report.spentUsd += Number.isFinite(usd) ? usd : bound;
      g[pass] = { status: 'error', error: String(e && e.message || e).slice(0, 300), ms: Date.now() - t0 };
      return 'error';
    }
    const usd = Number(out.usd);
    const spent = Number.isFinite(usd) && !out.unknownCost ? usd : bound;
    report.spentUsd = Number((report.spentUsd + spent).toFixed(6));
    const json = parseJson(out.text);
    const meta = { usd: Number(spent.toFixed(6)), inTokens: out.inTokens || 0, outTokens: out.outTokens || 0, cachedTokens: out.cachedTokens || 0, ms: Date.now() - t0, truncated: !!out.truncated };
    if (!json) { g[pass] = { ...meta, status: 'error', error: out.truncated ? 'truncated' : 'not_json', raw: String(out.text || '').slice(0, RAW_KEEP) }; return 'error'; }
    if (isP1) {
      g.findings = cleanFindings(json.findings);
      g[pass] = { ...meta, status: 'done', count: g.findings.length };
    } else {
      g.verdicts = (Array.isArray(json.verdicts) ? json.verdicts : []).slice(0, MAX_FINDINGS * 2).map(v => ({
        id: String(v && v.id || '').slice(0, 12), verdict: String(v && v.verdict || '').slice(0, 12),
        severity: String(v && v.severity || '').slice(0, 1), reason: String(v && v.reason || '').slice(0, 600) }));
      g[pass] = { ...meta, status: 'done', count: g.verdicts.length };
    }
    return 'done';
  }

  function finish(builtById) {
    const kept = [];
    const dropped = [];
    for (const g of report.groups) {
      const b = builtById[g.id];
      if (!b || !g.findings) continue;
      const r = judge(g, b);
      kept.push(...r.kept);
      dropped.push(...r.dropped);
    }
    report.findings = kept.sort((a, b) => rank(a) - rank(b));
    report.dropped = dropped;
    report.counts = Object.fromEntries(SEVERITIES.map(x => [x, kept.filter(f => f.severity === x).length]));
  }

  /**
   * Start (or go on with) a run. Throws { code } at once when it cannot start:
   * RUNNING, SECRETS (something that looks like a secret is in the code to send),
   * TOO_LONG. The calls go on after the returned promise's first await.
   */
  async function run({ maxUsd = DEFAULT_MAX_USD, startedBy = null, resumeFrom = null, onStart } = {}) {
    if (running) throw Object.assign(new Error('Audit hozir ishlayapti.'), { code: 'RUNNING' });
    const built = prepare();
    const builtById = Object.fromEntries(built.map(b => [b.id, b]));
    const secrets = built.flatMap(scanSecrets);
    if (secrets.length) {
      throw Object.assign(new Error(`Yuboriladigan kodda sirga o'xshash ${secrets.length} ta qator bor: ${secrets.slice(0, 5).map(x => `${x.group} ${x.kind} (qator ${x.at})`).join(', ')}. Hech narsa yuborilmadi.`), { code: 'SECRETS', secrets });
    }
    const long = built.filter(b => b.estTokens > INPUT_TOKEN_LIMIT);
    if (long.length) throw Object.assign(new Error(`Guruh juda katta: ${long.map(b => b.id).join(', ')}`), { code: 'TOO_LONG' });

    running = true;
    error = null;
    if (resumeFrom && resumable(resumeFrom)) {
      report = resumeFrom;
      report.status = 'running';
      report.stopped = null;
      report.maxUsd = Math.max(Number(report.maxUsd) || 0, Number(maxUsd) || DEFAULT_MAX_USD);
    } else {
      report = {
        version: 1, model: MODEL, startedAt: now().toISOString(), finishedAt: null, startedBy, maxUsd: Number(maxUsd) || DEFAULT_MAX_USD,
        spentUsd: 0, status: 'running', stopped: null,
        groups: built.map(b => ({ id: b.id, name: b.name, chars: b.chars, estTokens: b.estTokens, files: b.files })),
        findings: [], dropped: [], counts: {},
      };
    }
    const steps = [];
    for (const g of report.groups) { steps.push([g, 'p1']); steps.push([g, 'p2']); }
    total = steps.length;
    done = 0;
    await persist();
    if (typeof onStart === 'function') onStart();
    try {
      for (const [g, pass] of steps) {
        const b = builtById[g.id];
        if (pass === 'p1' && g.p1 && g.p1.status === 'done') { done++; continue; }
        if (pass === 'p2' && ((g.p2 && g.p2.status === 'done') || !g.p1 || g.p1.status !== 'done' || !(g.findings || []).length)) {
          if (g.p1 && g.p1.status === 'done' && !(g.findings || []).length) g.p2 = { status: 'skipped', reason: 'no_findings' };
          done++; continue;
        }
        const r = await callPass(g, b, pass);
        done++;
        await persist();
        if (r === 'budget') { report.stopped = 'budget'; break; }
      }
      const failed = report.groups.some(g => (g.p1 && g.p1.status === 'error') || (g.p2 && g.p2.status === 'error'));
      if (!report.stopped && failed) report.stopped = 'error';
      report.status = report.stopped ? 'stopped' : 'done';
    } catch (e) {
      report.status = 'stopped';
      report.stopped = 'error';
      error = String(e && e.message || e).slice(0, 300);
    } finally {
      finish(builtById);
      report.finishedAt = now().toISOString();
      step = null;
      running = false;
      await persist();
    }
    return report;
  }

  function status() {
    return { running, step, done, total, spentUsd: report ? report.spentUsd : 0, maxUsd: report ? report.maxUsd : DEFAULT_MAX_USD, error, report };
  }

  return { run, status, restore, resumable, preview };
}

module.exports = {
  createSecurityAudit, MODEL, DEFAULT_MAX_USD, ENDPOINT, GROUPS, SYSTEM, KNOWN, INPUT_TOKEN_LIMIT, LONG_CONTEXT_TOKENS,
  PASS1_MAX_OUT, PASS2_MAX_OUT,
  // for tests
  _internal: { safePath, excerpt, buildGroup, scanSecrets, envNamesOf, parseJson, quoteFound, cleanFindings, judge, pass1Task, pass2Task },
};
