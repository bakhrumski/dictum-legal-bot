'use strict';

/**
 * Data protection E3 (docs/design/shifrlash-1-bosqich.md §4): personal
 * identifiers are replaced by placeholders before a text goes to an AI
 * provider, and put back in what the provider returns. No AI: rules only.
 *
 *   [PASPORT_1]  passport / ID card     AA1234567, AA 1234567
 *   [JSHSHIR_1]  personal number (14)   only next to "JShShIR / PINFL / ПИНФЛ", or 14 digits starting 3-6
 *   [STIR_1]     tax number (9)         only next to "STIR / INN / ИНН"
 *   [TELEFON_1]  phone                  +998 xx xxx xx xx, 998..., (9x) xxx-xx-xx
 *   [KARTA_1]    bank card (16)         only when the Luhn check passes
 *   [HISOB_1]    account number (20)
 *   [EMAIL_1]    email
 *   [AVTO_1]     car plate              01 A 123 BC, 01 123 ABC
 *   [SHAXS_1]    a person's name        only the names given (the account holder's own)
 *                                       and the words after "F.I.Sh." / "fuqaro"
 *   [TOMON_1]    a party of a document  only the terms a caller gives for its request (F2c,
 *   [MAXFIY_1]   the person's own word  src/privacy/doc-privacy.js): names read from the document, words the
 *                                       person added - written in any case, apostrophe or quote form
 *
 * Amounts, dates, article and clause numbers are never touched - a legal
 * answer depends on them and the claim guard checks them.
 *
 * One request keeps one map (the usage-ledger request scope), so every call
 * of a request (digest parts, then the final call) sees the same placeholder
 * for the same value; the map lives in memory only and goes with the request
 * - never in a log, the ledger or the database: only the counts are recorded.
 *
 * E4 (2026-10-29): the legal-answer pipeline - /api/legal-chat (streamed
 * too), /api/rag/* and the Telegram bot - is redacted the same way, but only
 * with REDACT_LEGAL_CHAT=on (default off until the owner has seen the
 * 20-question before/after, scripts/redaction-eval.js) or a master's
 * X-JAI-Redact header for one request.
 */

const TAGS = Object.freeze(['PASPORT', 'JSHSHIR', 'STIR', 'TELEFON', 'KARTA', 'HISOB', 'EMAIL', 'AVTO', 'SHAXS', 'TOMON', 'MAXFIY']);
// the tags a caller may give terms for (a term never makes a rule-made placeholder such as [PASPORT_n])
const TERM_TAGS = new Set(['TOMON', 'MAXFIY', 'SHAXS']);

function luhn(digits) {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
}
const onlyDigits = s => String(s).replace(/\D/gu, '');

// Each rule: a regex with the value in group `v` (or the whole match), and an
// optional check. Order matters: longer numbers first, so a card is not read
// as a phone or a personal number.
const RULES = [
  { tag: 'EMAIL', re: /\b(?<v>[\w.+-]+@[\w-]+(?:\.[\w-]+)+)\b/gu },
  { tag: 'HISOB', re: /(?<![\d])(?<v>\d{20})(?![\d])/gu },
  // the same 20 digits written in groups ("2020 8000 0000 0000 0001") - only right after the word for an account
  // (F2c: a requisites block the person chose to send; grouped digits anywhere else may be amounts)
  { tag: 'HISOB', re: /(?:hisob[\s-]*raqam\p{L}*|h\/r|x\/r|ҳисоб[\s-]*рақам\p{L}*|р\/с|(?:расч[её]тн\p{L}+\s+)?сч[её]т\p{L}*)[\s:№#-]*(?<v>\d(?:[ \u00a0]?\d){19})(?![ \u00a0]?\d)/giu, ok: v => onlyDigits(v).length === 20 },
  { tag: 'KARTA', re: /(?<![\d])(?<v>\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4})(?![\d])/gu, ok: v => luhn(onlyDigits(v)) },
  { tag: 'JSHSHIR', re: /(?:jshshir|jshir|pinfl|пинфл|жшшир)[\s:№#-]*(?<v>\d{14})(?![\d])/giu },
  { tag: 'JSHSHIR', re: /(?<![\d])(?<v>[3-6]\d{13})(?![\d])/gu },
  { tag: 'STIR', re: /(?:stir|inn|инн|стир)[\s:№#-]*(?<v>\d{3}[ \u00a0]?\d{3}[ \u00a0]?\d{3})(?![ \u00a0]?\d)/giu },
  { tag: 'PASPORT', re: /(?<![A-Za-z])(?<v>[A-Z]{2}\s?\d{7})(?![\d])/gu },
  { tag: 'TELEFON', re: /(?<v>\+?998[\s().-]*\d{2}[\s().-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2})(?![\d])/gu },
  { tag: 'TELEFON', re: /(?<![\d])(?<v>\(\d{2}\)[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2})(?![\d])/gu },
  { tag: 'AVTO', re: /(?<![\w])(?<v>\d{2}\s?[A-Z]\s?\d{3}\s?[A-Z]{2}|\d{2}\s?\d{3}\s?[A-Z]{3})(?![\w])/gu },
  // the words right after a full-name marker (2-3 capitalised words)
  { tag: 'SHAXS', re: /(?:F\.?\s?I\.?\s?(?:Sh|Ş)\.?|FI(?:Sh|Ş)|[Ff]uqaro|Ф\.?\s?И\.?\s?О\.?|гражданин(?:ка)?)[\s:,-]+(?<v>[A-ZА-ЯЎҚҒҲ][\p{Ll}ʻʼ'’-]+(?:\s+[A-ZА-ЯЎҚҒҲ][\p{Ll}ʻʼ'’-]+){1,2})/gu },
];

function createMap() {
  return { byValue: new Map(), byTag: new Map(), next: Object.fromEntries(TAGS.map(t => [t, 0])), counts: {} };
}

function placeholder(map, tag, value) {
  const key = `${tag}\u0000${value}`;
  if (map.byValue.has(key)) return map.byValue.get(key);
  map.next[tag] += 1;
  const ph = `[${tag}_${map.next[tag]}]`;
  map.byValue.set(key, ph);
  map.byTag.set(ph, value);
  map.counts[tag] = (map.counts[tag] || 0) + 1;
  return ph;
}

const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
/**
 * A term as a pattern: any apostrophe or quote form, any run of spaces, never inside a longer word - in any
 * case, unless `exact` (a one-word company name is a common word in another case). A name takes endings
 * ("MChJning", "Valiyevga", "Комбината"): after a term of TERM_SUFFIX_FROM characters or more up to
 * TERM_SUFFIX_MAX letters may follow - they stay outside the placeholder ("[TOMON_1]ning"). A shorter term
 * stands only as a whole word (it could be the start of any other). `quoted`: only where the term stands
 * between quote marks («Nur», "Nur") - a short company name is a common word anywhere else; the marks stay
 * outside the placeholder. A term never runs over a line break.
 *
 * What a placeholder stands for is put back into the provider's answer as it is - and that answer is often
 * JSON. So a hidden value never holds a quote mark, a backslash or a line break (`jsonSafe`): a company's
 * name is hidden inside its quotes, "[TOMON_1]" MChJ.
 */
const jsonSafe = v => !/["\\\n\r]/u.test(String(v));
const TERM_SUFFIX_FROM = 5, TERM_SUFFIX_MAX = 6;
function termRe(value, { exact = false, quoted = false } = {}) {
  const v = String(value).trim();
  const after = v.length >= TERM_SUFFIX_FROM
    ? `(?=[\\p{L}'‘’ʻʼ]{0,${TERM_SUFFIX_MAX}}(?![\\p{L}\\p{N}'‘’ʻʼ]))`
    : '(?![\\p{L}\\p{N}])';
  const body = escapeRe(v)
    .replace(/['‘’ʻʼ`´]/gu, "['‘’ʻʼ`´]")
    .replace(/[«»"“”„]/gu, '[«»"“”„]')
    .replace(/\s+/gu, '[^\\S\\n\\r]+');
  if (quoted) return new RegExp(`(?<=[«"“„][^\\S\\n\\r]*)${body}(?=[^\\S\\n\\r]*[»"”“])`, 'giu');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}${after}`, exact ? 'gu' : 'giu');
}

/**
 * The text with identifiers replaced; `map` is extended. names: full names
 * to hide as well (e.g. the account holder's), each word of 3+ letters.
 * terms: [{ tag, value }] of the request (F2c: a document's parties, the
 * person's own words) - the longest first, each surface form its own
 * placeholder, so what comes back is restored exactly as it was written.
 */
function redact(text, map = createMap(), { names = [], terms = [] } = {}) {
  if (typeof text !== 'string' || !text) return text;
  let out = text;
  for (const rule of RULES) {
    out = out.replace(rule.re, (...args) => {
      const groups = args[args.length - 1];
      const whole = args[0];
      const v = groups && groups.v != null ? groups.v : whole;
      if (rule.ok && !rule.ok(v)) return whole;
      return whole.replace(v, placeholder(map, rule.tag, v));
    });
  }
  const known = [...names.map(n => String(n || '').trim()).filter(n => n.length >= 4 && /\s/u.test(n)), // a single word is too likely a common word
    // a name found after "F.I.Sh." / "fuqaro" (in this text or an earlier one of the request) is hidden wherever else it is written
    ...[...map.byTag.entries()].filter(([ph]) => ph.startsWith('[SHAXS_')).map(([, v]) => v)];
  for (const n of [...new Set(known)].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(escapeRe(n), 'gu'), m => placeholder(map, 'SHAXS', m));
  }
  const given = (Array.isArray(terms) ? terms : []).filter(t => t && TERM_TAGS.has(t.tag) && String(t.value || '').trim().length >= 2 && jsonSafe(String(t.value).trim()))
    .sort((a, b) => String(b.value).length - String(a.value).length);
  for (const t of given) out = out.replace(termRe(t.value, { exact: !!t.exact, quoted: !!t.quoted }), m => (jsonSafe(m) ? placeholder(map, t.tag, m) : m));
  return out;
}

const PLACEHOLDER = new RegExp(`\\[(?:${TAGS.join('|')})_(\\d+)\\]`, 'gu');
// A model sometimes writes a placeholder back changed (audit #22): "[Tomon_1]", "[TOMON 1]", "[TOMON-1]",
// "TOMON_1" without brackets, or in Cyrillic "[ТОМОН_1]" when it answers in Cyrillic. Such a form is put back
// too - only when this map has that placeholder, so nothing else in the text is touched.
const CYRILLIC_TAGS = Object.freeze({ 'ТОМОН': 'TOMON', 'ШАХС': 'SHAXS', 'МАХФИЙ': 'MAXFIY', 'ПАСПОРТ': 'PASPORT', 'ТЕЛЕФОН': 'TELEFON',
  'КАРТА': 'KARTA', 'ҲИСОБ': 'HISOB', 'ХИСОБ': 'HISOB', 'СТИР': 'STIR', 'ЖШШИР': 'JSHSHIR', 'АВТО': 'AVTO' });
const LOOSE_PLACEHOLDER = new RegExp(`\\[\\s*(${[...TAGS, ...Object.keys(CYRILLIC_TAGS)].join('|')})\\s*[_\\s-]?\\s*(\\d+)\\s*\\]|(?<![\\p{L}\\p{N}_])(${TAGS.join('|')})_(\\d+)(?![\\p{N}_])`, 'giu'); // an Uzbek suffix may follow (TOMON_1ning)
const canonical = (tag, n) => `[${CYRILLIC_TAGS[String(tag).toUpperCase()] || String(tag).toUpperCase()}_${Number(n)}]`;

/** The provider's text with the placeholders of this map put back (also in the forms a model may alter them to). */
function restore(text, map) {
  if (typeof text !== 'string' || !text || !map || !map.byTag.size) return text;
  return text.replace(PLACEHOLDER, ph => (map.byTag.has(ph) ? map.byTag.get(ph) : ph))
    .replace(LOOSE_PLACEHOLDER, (m, t1, n1, t2, n2) => { const ph = canonical(t1 || t2, n1 || n2); return map.byTag.has(ph) ? map.byTag.get(ph) : m; });
}

/**
 * The provider's streamed text restored piece by piece: a piece that ends
 * inside what may be a placeholder ("[PASP", "[PASPORT_1") is held until the
 * next piece shows whether it is one. push(delta) -> text to show now;
 * flush() -> what is left at the end.
 */
function createStreamRestorer(map) {
  let held = '';
  const PARTIAL = /\[(?:[A-Z]{0,8}(?:_\d{0,4})?)$/u;
  return {
    push(delta) {
      const text = held + String(delta == null ? '' : delta);
      const m = PARTIAL.exec(text);
      const cut = m ? m.index : text.length;
      held = text.slice(cut);
      return restore(text.slice(0, cut), map);
    },
    flush() { const t = held; held = ''; return restore(t, map); },
  };
}

/** Every string `text` (or `content`) of a messages array redacted (images and other parts untouched). */
function redactMessages(messages, map, opts) {
  if (!Array.isArray(messages)) return messages;
  return messages.map(m => {
    if (!m) return m;
    if (typeof m.text === 'string') return { ...m, text: redact(m.text, map, opts) };
    if (typeof m.content === 'string') return { ...m, content: redact(m.content, map, opts) };
    return m;
  });
}

const LEGAL_KIND = /\/api\/legal-chat|\/api\/rag\//u;
/** The legal-answer pipeline: the web chat, its advanced RAG routes and the Telegram bot. */
const isLegalPipeline = store => !!store && (store.service === 'telegram' || LEGAL_KIND.test(String(store.kind || '')));

/**
 * Whether the calls of this request are redacted, and its map.
 * The legal-answer pipeline (E4) only with REDACT_LEGAL_CHAT=on, or when a
 * database master turned it on or off for that one request
 * (store.shared.redactLegal, header X-JAI-Redact) - the owner's 20-question
 * before/after (scripts/redaction-eval.js) decides the default.
 * REDACT_AI=off stops it all.
 */
function forRequest(store, env = process.env) {
  if (String(env.REDACT_AI || 'on').toLowerCase() === 'off') return null;
  if (store) {
    if (isLegalPipeline(store)) {
      const override = store.shared.redactLegal;
      const on = typeof override === 'boolean' ? override : String(env.REDACT_LEGAL_CHAT || 'off').toLowerCase() === 'on';
      if (!on) return null;
    }
    if (!store.shared.redaction) store.shared.redaction = createMap();
    return store.shared.redaction;
  }
  return createMap();
}

const countsOf = map => (map && Object.keys(map.counts).length ? { ...map.counts } : null);

/**
 * withRedaction(messages, options, run): run(redactedMessages, options +
 * detail.redacted counts) and the text it returns restored. current(): the
 * usage-ledger request scope; loadName(userId): the account holder's full
 * name (read once per request).
 */
// the account holder's name loader the server sets once (setNameLoader), for
// wrappers made where the database is not at hand (the hybrid pipeline)
let sharedLoadName = async () => null;
function setNameLoader(fn) { if (typeof fn === 'function') sharedLoadName = fn; }

function createWrapper({ current = () => null, loadName = (uid) => sharedLoadName(uid), env = process.env } = {}) {
  async function scope() {
    const store = current();
    const map = forRequest(store, env);
    if (!map) return null;
    if (store && store.shared.redactNames === undefined) {
      store.shared.redactNames = [];
      const uid = store.userIdOf && store.userIdOf();
      if (uid) {
        try { const n = await loadName(uid); if (n) store.shared.redactNames = [n]; } catch (_) { /* the rules alone */ }
      }
    }
    return { map, names: (store && store.shared.redactNames) || [], terms: (store && store.shared.redactTerms) || [] };
  }
  async function withRedaction(messages, options, run) {
    const sc = await scope();
    if (!sc) return run(messages, options);
    const msgs = redactMessages(messages, sc.map, { names: sc.names, terms: sc.terms });
    // the call's ledger row says how many of each were hidden (never the values)
    const counts = countsOf(sc.map);
    const opts = counts ? { ...options, detail: { ...(options && options.detail), redacted: counts } } : options;
    const result = await run(msgs, opts);
    return result && typeof result.text === 'string' ? { ...result, text: restore(result.text, sc.map) } : result;
  }
  /**
   * A text as this request's calls will send it (the same map, names and terms): for a caller that must
   * shorten a text BEFORE it is sent - cut first and a name is cut in two, and half a name is not hidden.
   */
  withRedaction.text = async function redactText(text) {
    const sc = await scope();
    return sc ? redact(String(text == null ? '' : text), sc.map, { names: sc.names, terms: sc.terms }) : String(text == null ? '' : text);
  };
  /**
   * The same for a streamed call: run(redactedMessages, options, onToken)
   * where onToken gets restored pieces (a possible placeholder held across
   * pieces), and the final text restored.
   */
  withRedaction.stream = async function withRedactionStream(messages, options, onToken, run) {
    const sc = await scope();
    if (!sc) return run(messages, options, onToken);
    const msgs = redactMessages(messages, sc.map, { names: sc.names, terms: sc.terms });
    const counts = countsOf(sc.map);
    const opts = counts ? { ...options, detail: { ...(options && options.detail), redacted: counts } } : options;
    const restorer = createStreamRestorer(sc.map);
    const emit = (delta) => { const t = restorer.push(delta); if (t && typeof onToken === 'function') onToken(t); };
    let result;
    try { result = await run(msgs, opts, emit); }
    finally { const rest = restorer.flush(); if (rest && typeof onToken === 'function') { try { onToken(rest); } catch (_) { /* consumer */ } } }
    return result && typeof result.text === 'string' ? { ...result, text: restore(result.text, sc.map) } : result;
  };
  return withRedaction;
}

module.exports = { TAGS, TERM_TAGS, termRe, jsonSafe, PLACEHOLDER, LOOSE_PLACEHOLDER, createMap, redact, restore, redactMessages, createStreamRestorer, isLegalPipeline, forRequest, countsOf, createWrapper, setNameLoader, luhn };
