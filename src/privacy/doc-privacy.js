'use strict';

/**
 * F2c of the focus design (docs/design/fokus-2-mahsulot.md §6, owner 2026-12-04): what of a contract does NOT
 * leave for an AI provider when the editor checks it. Rules only - no AI, no network.
 *
 *   1. The requisites block ("Tomonlarning rekvizitlari", "Адреса и реквизиты сторон" ...: addresses, bank
 *      accounts, tax numbers, signatures) and loose signature lines are WITHHELD: those lines are not sent at
 *      all. A legal check has nothing to say about an account number.
 *   2. The parties' names read from the preamble and the requisites - the name an organisation carries beside
 *      its legal form ("Baraka" MChJ, ООО «Пример»), the people who sign for them, a sole trader - are HIDDEN:
 *      each becomes [TOMON_n] / [SHAXS_n] before the text leaves and is put back in what comes back
 *      (src/privacy/redact.js, the same request map as the identifiers). The name is hidden INSIDE its quotes
 *      ("[TOMON_1]" MChJ): the legal form is no secret, and a value with a quote mark in it would break a JSON
 *      answer when it is put back. The roles («Ijarachi», «Покупатель») stay: the check reads who owes what
 *      by them.
 *   3. The person may add words of their own ([MAXFIY_n]).
 *
 * `scan` gives the list the page shows BEFORE the price button, so the person sees what is hidden and can add
 * to it. A name these rules do not recognise is not hidden - the list is there for the person to see that.
 */

const { createMap, redact } = require('./redact');

const MAX_BLOCK_LINES = 80;
const EXTRA_MAX = 20;

/* ------------------------------------------------------------------ 1. the requisites block */

// a heading of the requisites / signatures section (uz Latin and Cyrillic, ru)
const REQ_HEAD = /rekvizit|реквизит|tomonlarning\s+(?:yuridik\s+)?manzil|томонларнинг\s+(?:юридик\s+)?манзил|tomonlarning\s+imzo|томонларнинг\s+имзо|yuridik\s+manzil|юридик\s+манзил|адреса\s+(?:и\s+)?(?:банковские\s+)?(?:реквизиты\s+)?сторон|юридические\s+адреса|подписи\s+сторон/iu;
// a clause ("5.4. Tomonlar rekvizitlari o'zgarsa ...") names requisites too: a heading has no clause number and no sentence end
const isReqHeading = (line) => {
  const t = String(line || '').trim();
  return t.length > 0 && t.length <= 110 && REQ_HEAD.test(t) && !/^\d+\.\d+/u.test(t) && !/[.;!?]$/u.test(t);
};
// where the block ends: the next numbered section or an annex
const isNextSection = (line) => {
  const t = String(line || '').trim();
  if (!t || isReqHeading(t)) return false;
  if (/^(?:\d+\s*-\s*)?(?:ilova|илова)\b|^(?:ilova|илова|приложение)\s*(?:№|n|#)?\s*\d*/iu.test(t) && t.length <= 140) return true;
  if (/^\d{1,2}\.\s+\p{Lu}/u.test(t) && t.length <= 110 && !/[.;!?]$/u.test(t)) return true;
  // The block also ends where the contract plainly goes on (2026-12-14 audit, item 7: a block that ran on swallowed
  // ordinary clauses, which were then neither checked nor sent): a numbered clause ("7.1. ..."), an article or
  // chapter ("7-modda", "Статья 7", "VII. YAKUNIY QOIDALAR"), or a long sentence of contract text - a requisites
  // line is short: a name, an address, a number.
  if (/^\d{1,2}\.\d{1,2}\.?(?:\d{1,2}\.?)?\s/u.test(t)) return true;
  if (/^(?:\d{1,3}\s*-\s*(?:modda|bob|bo['‘’ʻ]lim|модда|боб|бўлим)|(?:статья|глава|раздел)\s+\d{1,3})(?![\p{L}])/iu.test(t)) return true;
  if (/^[IVXLC]{1,6}\.\s+\p{Lu}/u.test(t) && t.length <= 110) return true;
  // A party's requisites may also be written as one long line ("Поставщик: ООО «...». Адрес: ... Расч. счёт ..."):
  // a line with an account, a tax or bank code, a passport or a long number is never read as contract text.
  return t.length >= 220 && /[.;]$/u.test(t) && t.split(/\s+/u).length >= 25 && !REQ_MARK.test(t);
};
const REQ_MARK = /\d{5,}|(?<![\p{L}])(?:stir|inn|инн|стир|mfo|мфо|okonx|оконх|h\/r|x\/r|р\/с|ҳ\/р|х\/р|bank|банк|pasport|паспорт|tel|тел)(?![\p{L}])|hisob\s*raqam|ҳисоб\s*рақам|расч|сч[её]т|swift|iban/iu;
// a signature line standing outside the block: "Direktor ________ A. Valiyev", "M.O'.", "(imzo)"
const SIGN_LINE = /^(?:\s*(?:direktor|rahbar|bosh\s+hisobchi|директор|руководитель|главный\s+бухгалтер|раҳбар|бош\s+ҳисобчи)\b[^\n]{0,80}_{3,}[^\n]{0,80}|\s*(?:m\.\s?o['‘’ʻ]?\.?|м\.\s?п\.?|м\.\s?ў\.?|\(imzo\)|\(подпись\)|\(имзо\))\s*)$/iu;

/**
 * The lines that are not sent: { skip: Set(line index), requisites: { heading, lines } | null, signLines }.
 * A block that would run past MAX_BLOCK_LINES is cut there - a heading read wrongly must not swallow the
 * document.
 */
function withheld(text) {
  const lines = String(text || '').split('\n');
  const skip = new Set();
  let requisites = null, signLines = 0;
  for (let i = 0; i < lines.length; i++) {
    if (!isReqHeading(lines[i])) continue;
    let j = i + 1, n = 0;
    while (j < lines.length && !isNextSection(lines[j]) && n < MAX_BLOCK_LINES) { if (lines[j].trim()) n += 1; j += 1; }
    // a heading with nothing under it (a table of contents) withholds nothing
    if (!n) continue;
    for (let k = i; k < j; k++) skip.add(k);
    if (!requisites) requisites = { heading: lines[i].trim().slice(0, 120), lines: 0 };
    requisites.lines += n;
    i = j - 1;
  }
  for (let i = 0; i < lines.length; i++) {
    if (!skip.has(i) && SIGN_LINE.test(lines[i])) { skip.add(i); signLines += 1; }
  }
  return { skip, requisites, signLines, lines };
}

/* ------------------------------------------------------------------ 2. the parties' names */

const FORMS = "MChJ|MCHJ|MCHZH|AJ|XK|QK|OK|DUK|DK|UK|NTM|NNT|FX|QMJ|YaTT|YATT|МЧЖ|АЖ|ХК|ҚК|ДУК|ДК|ЯТТ|ФХ|ООО|ОАО|ЗАО|АО|ЧП|ИП|СП|ГУП|ДП|УП";
const Q_OPEN = '[«"“„]', Q_CLOSE = '[»"”“]';
const ORG_A = new RegExp(`(?<![\\p{L}])(?:${FORMS})\\s*${Q_OPEN}([^«»"“”„\\n]{2,80})${Q_CLOSE}`, 'gu');
const ORG_B = new RegExp(`${Q_OPEN}([^«»"“”„\\n]{2,80})${Q_CLOSE}\\s*(?:${FORMS})(?![\\p{Lu}])`, 'gu');
// the legal form written in full, in any case: "Baraka" mas'uliyati cheklangan jamiyati, Общество с ограниченной ответственностью «Пример»
const AP = "['‘’ʻʼ]";
const FULL = `mas${AP}uliyati\\s+cheklangan\\s+jamiyat(?:i)?|aksiyadorlik\\s+jamiyat(?:i)?|xususiy\\s+korxona(?:si)?|qo${AP}shma\\s+korxona(?:si)?|oilaviy\\s+korxona(?:si)?|fermer\\s+xo${AP}jaligi|масъулияти\\s+чекланган\\s+жамият(?:и)?|акциядорлик\\s+жамият(?:и)?|хусусий\\s+корхона(?:си)?|общество\\s+с\\s+ограниченной\\s+ответственностью|акционерное\\s+общество|частное\\s+предприятие|совместное\\s+предприятие`;
const ORG_FULL_A = new RegExp(`(?<![\\p{L}])(?:${FULL})\\s*${Q_OPEN}([^«»"“”„\\n]{2,80})${Q_CLOSE}`, 'giu');
const ORG_FULL_B = new RegExp(`${Q_OPEN}([^«»"“”„\\n]{2,80})${Q_CLOSE}\\s*(?:${FULL})`, 'giu');
const CAP = 'A-ZА-ЯЁЎҚҒҲ', LOW = "\\p{Ll}ʻʼ'’‘-";
const NAME = `(?:(?:[${CAP}]\\.\\s?){1,2}[${CAP}][${LOW}]+|[${CAP}][${LOW}]+\\s+(?:[${CAP}]\\.\\s?){1,2}|[${CAP}][${LOW}]+(?:\\s+[${CAP}][${LOW}]+){1,2})`;
// The role before a name is read in any case ("Direktor", "DIREKTOR"); the name itself only as a name is written -
// capital letters where a name has them. (With one case-blind pattern "rahbarini tayinlaydi va" read as a name.)
const NAME_AT = new RegExp(NAME, 'uy');
// the parties of a contract or a claim, by their role (Uzbek Latin and Cyrillic, Russian)
const ROLES = "ijaraga\\s+beruvchi|ijaraga\\s+oluvchi|ijarachi|sotuvchi|sotib\\s+oluvchi|xaridor|buyurtmachi|pudratchi|ijrochi|ish\\s+beruvchi|xodim|qarz\\s+beruvchi|qarz\\s+oluvchi|ishonch\\s+bildiruvchi|ishonchli\\s+vakil|da['‘’ʻʼ]vogar|javobgar|arizachi|yetkazib\\s+beruvchi|garovga\\s+qo['‘’ʻʼ]yuvchi|garov\\s+oluvchi|kafil|hadya\\s+qiluvchi|hadya\\s+oluvchi|ижарага\\s+берувчи|ижарага\\s+олувчи|ижарачи|сотувчи|сотиб\\s+олувчи|харидор|буюртмачи|пудратчи|ижрочи|иш\\s+берувчи|ходим|қарз\\s+берувчи|қарз\\s+олувчи|даъвогар|жавобгар|аризачи|етказиб\\s+берувчи|кафил|арендодатель|арендатор|наймодатель|наниматель|продавец|покупатель|заказчик|подрядчик|исполнитель|работодатель|работник|займодавец|заемщик|заёмщик|доверитель|поверенный|истец|ответчик|заявитель|поставщик|залогодатель|залогодержатель|поручитель|даритель|одаряемый";
const PERSON_RULES = [
  // "... direktor A. B. Valiyev nomidan", "rahbari Valiyev Anvar Karimovich tomonidan"
  { lead: /(?<![\p{L}])(?:direktor(?:i)?|rahbar(?:i)?|bosh\s+hisobchi(?:si)?|vakil(?:i)?|директор(?:и)?|раҳбар(?:и)?)\s+/giu, tail: /\s+(?:nomidan|tomonidan|номидан|томонидан)/uy },
  // "в лице директора А. Б. Образцова", "в лице генерального директора Иванова И. И."
  { lead: /(?<![\p{L}])в\s+лице\s+(?:генерального\s+|исполнительного\s+)?(?:директора|руководителя|представителя|председателя)\s+/giu },
  // "Direktor: ________ A. B. Valiyev" (requisites), "Директор _____ Образцов А. Б."
  { lead: /(?<![\p{L}])(?:direktor|rahbar|bosh\s+hisobchi|директор|руководитель|главный\s+бухгалтер)(?:\s*:\s*|\s+)_{0,40}\s*/giu },
  // a sole trader: "yakka tartibdagi tadbirkor Dilnoza Karimova", "ИП Каримов А. Б."
  { lead: /(?<![\p{L}])(?:yakka\s+tartibdagi\s+tadbirkor|якка\s+тартибдаги\s+тадбиркор|индивидуальный\s+предприниматель)\s+/giu },
  { lead: /(?<![\p{L}])(?:YaTT|ЯТТ|ИП)\s+/gu },
  // a party named by its role, then a dash or a colon: "Ijarachi — Saidova D.", "Арендодатель: Иванов И. И."
  // (the mark is required: without it "sotuvchi Toshkent shahrida" would read a place as a person; the name
  //  stands on the same line, so a requisites heading "Sotuvchi:" does not take the address under it)
  { lead: new RegExp(`(?<![\\p{L}])(?:${ROLES})[^\\S\\n]*(?:[—–:]|[^\\S\\n]-)[^\\S\\n]*_{0,40}[^\\S\\n]*`, 'giu') },
];
// a "name" that is a common word after a role (rare, but a rule must not hide the document's own terms)
const NOT_A_NAME = /^(?:Ustav|Nizom|Ishonchnoma|Shartnoma|Tomonlar|Устав|Положение|Доверенность|Договор|Стороны)\b/u;

/**
 * The names read from the document: [{ tag: 'TOMON' | 'SHAXS', value, exact?, quoted? }], longest first.
 * An organisation's name is the words inside its quotes:
 *   - two words or more ("Baraka Savdo"): hidden wherever it stands, in any case;
 *   - one word of 6 letters or more ("Baraka"): wherever it stands as written (`exact` - in another case it is
 *     the common word "baraka", which the check must go on reading), and in any case between quote marks;
 *   - a shorter one ("Nur"): only between quote marks (`quoted`) - anywhere else it is a word like any other.
 */
function partyTerms(text) {
  const s = String(text || '');
  const out = new Map();
  const add = (tag, value, mode = '') => {
    const v = String(value || '').replace(/\s+/gu, ' ').trim();
    const min = mode === 'quoted' ? 2 : 4;
    if (v.length >= min && !out.has(`${mode}|${v}`)) out.set(`${mode}|${v}`, { tag, value: v, ...(mode ? { [mode]: true } : {}) });
  };
  for (const re of [ORG_A, ORG_B, ORG_FULL_A, ORG_FULL_B]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(s))) {
      const inner = m[1].trim();
      if (/\s/u.test(inner)) add('TOMON', inner);
      else { add('TOMON', inner, 'quoted'); if (inner.length >= 6) add('TOMON', inner, 'exact'); }
    }
  }
  for (const rule of PERSON_RULES) {
    rule.lead.lastIndex = 0;
    let m;
    while ((m = rule.lead.exec(s))) {
      NAME_AT.lastIndex = m.index + m[0].length;
      const n = NAME_AT.exec(s);
      if (!n || NOT_A_NAME.test(n[0])) continue;
      if (rule.tail) { rule.tail.lastIndex = NAME_AT.lastIndex; if (!rule.tail.test(s)) continue; }
      add('SHAXS', n[0]);
    }
  }
  return [...out.values()].sort((a, b) => b.value.length - a.value.length);
}

/** The person's own words to hide: trimmed, without quote marks (see above), 2-80 characters, at most EXTRA_MAX, each once. */
function extraTerms(list) {
  const seen = new Set();
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    const v = String(x == null ? '' : x).replace(/[«»"“”„\\]/gu, ' ').replace(/\s+/gu, ' ').trim();
    if (v.length < 2 || v.length > 80 || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push({ tag: 'MAXFIY', value: v });
    if (out.length >= EXTRA_MAX) break;
  }
  return out;
}

/* ------------------------------------------------------------------ 3. what the page shows, what the call uses */

/**
 * scan(text, { extra, names, sendAll }) ->
 *   { sendText, skip, requisites, signLines, terms, items: [{ kind, value }], count }
 * `sendText` is the document without the withheld lines; `terms` go to the request's redaction; `items` are the
 * distinct values that are replaced in what IS sent (parties, people, the person's words, and the identifiers
 * the standing rules hide - accounts, tax numbers, phones ...), for the list shown before the price.
 * `names`: the account holder's own name, as the standing redaction takes it. `sendAll`: the person sends the
 * withheld lines after all - they are found and reported as before, and `sendText` is the whole document.
 */
function scan(text, { extra = [], names = [], sendAll = false } = {}) {
  const w = withheld(text);
  const sendText = sendAll ? w.lines.join('\n') : w.lines.filter((_, i) => !w.skip.has(i)).join('\n');
  // the names are read from the WHOLE document (the requisites name the parties too), hidden in what is sent
  const terms = partyTerms(text).concat(extraTerms(extra));
  const map = createMap();
  redact(sendText, map, { names, terms });
  const items = [...map.byTag.entries()].map(([ph, value]) => ({ kind: /^\[([A-Z]+)_/u.exec(ph)[1], value }));
  return { sendText, skip: w.skip, requisites: w.requisites, signLines: w.signLines, terms, items, count: items.length };
}

module.exports = { scan, withheld, partyTerms, extraTerms, isReqHeading, EXTRA_MAX, MAX_BLOCK_LINES };
