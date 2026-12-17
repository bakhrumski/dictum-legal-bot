'use strict';

/**
 * F2c (docs/design/fokus-2-mahsulot.md §6): what of a contract does not leave for an AI provider - the rules
 * alone, no AI, no network (src/privacy/doc-privacy.js, the terms of src/privacy/redact.js, the reader's
 * `skip` in src/editor/legal-check.js, `privacyOf` of src/editor/analysis.js).
 *
 *   node tests/doc-privacy.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const P = require('../src/privacy/doc-privacy');
const R = require('../src/privacy/redact');
const L = require('../src/editor/legal-check');
const { privacyOf } = require('../src/editor/analysis');
const { batches } = require('../src/editor/spell');
const { build } = require('../scripts/lib/synthetic-contracts');

let passed = 0, failed = 0;
const pending = [];
function test(name, fn) {
  pending.push(async () => {
    try { await fn(); console.log(`  ✓ ${name}`); passed++; }
    catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
  });
}

const DOC = [
  'IJARA SHARTNOMASI',
  '"Nur" MChJ, keyingi o\'rinlarda «Ijaraga beruvchi» deb ataladi, direktor A. B. Valiyev nomidan, bir tomondan, va «Baraka Savdo» mas\'uliyati cheklangan jamiyati, keyingi o\'rinlarda «Ijarachi» deb ataladi, rahbari Karimov Anvar Tohirovich tomonidan, ikkinchi tomondan, ushbu shartnomani tuzdilar.',
  '1. SHARTNOMA PREDMETI',
  '1.1. Ijaraga beruvchi joyni Ijarachiga beradi.',
  '5.4. Tomonlar rekvizitlari o\'zgarsa, bu haqda 5 kun ichida xabar beradilar.',
  '6. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI',
  'Ijaraga beruvchi: "Nur" MChJ. Manzil: Toshkent shahri. H/r: 20208000900123456001, MFO 00444, STIR 301234567.',
  'Direktor: __________ A. B. Valiyev',
  'Ijarachi: «Baraka Savdo» MChJ. H/r: 20208000900654321002.',
  '',
  '1-ILOVA. TOPSHIRISH-QABUL QILISH DALOLATNOMASI',
  '1. "Nur" MChJning vakili joyni Baraka Savdoga topshirdi. A. B. Valiyevga xabar berildi.',
].join('\n');

test('a requisites heading is recognised in Latin, Cyrillic and Russian; a clause that names requisites is not one', () => {
  for (const h of ['6. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI', 'Tomonlarning rekvizitlari va imzolari', 'ТОМОНЛАРНИНГ РЕКВИЗИТЛАРИ', '13. АДРЕСА И БАНКОВСКИЕ РЕКВИЗИТЫ СТОРОН', 'Юридические адреса и подписи сторон', 'ПОДПИСИ СТОРОН']) {
    assert.ok(P.isReqHeading(h), h);
  }
  for (const h of ['5.4. Tomonlar rekvizitlari o\'zgarsa, bu haqda 5 kun ichida xabar beradilar.', 'Tomonlar bank rekvizitlari o\'zgargani haqida xabar beradi.', '1. SHARTNOMA PREDMETI', '']) {
    assert.ok(!P.isReqHeading(h), h);
  }
});

test('the block is withheld up to the annex - the clause before it and the annex after it are sent', () => {
  const w = P.withheld(DOC);
  const lines = DOC.split('\n');
  const held = [...w.skip].sort((a, b) => a - b).map(i => lines[i]);
  assert.deepStrictEqual(held, lines.slice(5, 10));
  assert.deepStrictEqual(w.requisites, { heading: '6. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI', lines: 3 });
  const s = P.scan(DOC);
  assert.ok(s.sendText.includes('5.4. Tomonlar rekvizitlari') && s.sendText.includes('1-ILOVA. TOPSHIRISH'));
  assert.ok(!/20208000900|MFO|STIR|__________/u.test(s.sendText));
});

test('a heading with nothing under it withholds nothing; a block never runs past its cap; a next section ends it', () => {
  assert.strictEqual(P.withheld('MUNDARIJA\n6. TOMONLARNING REKVIZITLARI\n7. YAKUNIY QOIDALAR\n7.1. Matn.').skip.size, 0);
  const long = ['TOMONLARNING REKVIZITLARI'].concat(Array.from({ length: 200 }, (_, i) => `satr ${i + 1}`)).join('\n');
  const w = P.withheld(long);
  assert.strictEqual(w.requisites.lines, P.MAX_BLOCK_LINES);
  assert.strictEqual(w.skip.size, P.MAX_BLOCK_LINES + 1);
  const mid = P.withheld('8. TOMONLARNING REKVIZITLARI\nH/r: 1\n9. YAKUNIY QOIDALAR\n9.1. Shartnoma ikki nusxada tuzildi.');
  assert.deepStrictEqual([...mid.skip], [0, 1]);
});

test('the block ends where the contract goes on: a numbered clause, an article, a Roman chapter, a long sentence (audit 2026-12-14, item 7)', () => {
  const ends = [
    '6. TOMONLARNING REKVIZITLARI\nH/r: 1\n7.1. Shartnoma ikki nusxada tuzildi.\n7.2. Nizolar sudda hal qilinadi.',
    'Tomonlarning rekvizitlari\nH/r: 1\n7-modda. Yakuniy qoidalar\nShartnoma ikki nusxada tuzildi.',
    'Tomonlarning rekvizitlari\nH/r: 1\nVII. YAKUNIY QOIDALAR\nShartnoma ikki nusxada tuzildi.',
    'Адреса и реквизиты сторон\nИНН 123\nСтатья 8. Прочие условия\nТекст.',
  ];
  for (const d of ends) assert.deepStrictEqual([...P.withheld(d).skip], [0, 1], d.split('\n')[2]);
  const prose = 'Ijarachining yuridik manzili\n' + 'Ijarachi o‘z manzili o‘zgarganda uch kun ichida Ijaraga beruvchini yozma ravishda xabardor qilishi shart, aks holda barcha xatlar eski manzilga yuborilgan hisoblanadi va yetkazilgan deb topiladi, bu haqda tomonlar alohida kelishgan.';
  assert.strictEqual(P.withheld(prose).skip.size, 0, 'a clause of contract text is not a requisites line');
  // a real block with no section after it is still withheld whole: every line is short
  const real = '8. TOMONLARNING REKVIZITLARI\nIjaraga beruvchi: "Baraka Savdo" MChJ\nManzil: Toshkent sh., Chilonzor tumani, Bunyodkor ko‘chasi, 12-uy\nSTIR: 123456789\nH/r: 20208000900123456001\nBank: "Kapitalbank" ATB, MFO: 00974\nDirektor ____________ A. Valiyev\nIjarachi: YaTT Dilnoza Karimova\nManzil: Toshkent sh., Yunusobod tumani, 4-kvartal, 7-uy, 15-xonadon\n(imzo)';
  assert.strictEqual(P.withheld(real).skip.size, real.split('\n').length);
  // one long line per party, with its account and tax numbers, is still a requisites line
  const oneLine = 'Адреса и реквизиты сторон\n' + 'Поставщик: ООО «Пример Импорт». Адрес: город Самарканд, улица Образцовая, дом 1, офис 12, почтовый индекс 140100. Расч. счёт 20208000900123456001 в АКБ «Пример Банк», МФО 00974, ИНН 123456789, ОКЭД 46690, телефон для связи по всем вопросам исполнения договора.';
  assert.strictEqual(P.withheld(oneLine).skip.size, 2);
});

test('signature lines outside the block are withheld too', () => {
  const w = P.withheld('1.1. Matn.\nDirektor ____________ A. Valiyev\nM.O\'.\n(imzo)\nМ.П.\n1.2. Direktor qaror qabul qiladi.');
  assert.deepStrictEqual([...w.skip].sort(), [1, 2, 3, 4]);
  assert.strictEqual(w.signLines, 4);
  assert.strictEqual(w.requisites, null);
});

test('the parties: the name beside a legal form (either side, short or in full) and the people who sign', () => {
  const t = P.partyTerms(DOC);
  assert.deepStrictEqual(t, [
    { tag: 'SHAXS', value: 'Karimov Anvar Tohirovich' },
    { tag: 'SHAXS', value: 'A. B. Valiyev' },
    { tag: 'TOMON', value: 'Baraka Savdo' },
    // a three-letter name is hidden only between quote marks: anywhere else it is the start of other words
    { tag: 'TOMON', value: 'Nur', quoted: true },
  ]);
  const ru = P.partyTerms('ООО «Пример Трейд», в лице генерального директора Иванова И. И., и Акционерное общество «Сбыт», ИП Каримов А. Б.');
  assert.deepStrictEqual(ru.map(x => `${x.tag}:${x.value}${x.quoted ? ':q' : ''}`).sort(), ['SHAXS:Иванова И. И.', 'SHAXS:Каримов А. Б.', 'TOMON:Сбыт:q', 'TOMON:Пример Трейд'].sort());
});

test('what is hidden never holds a quote mark, a backslash or a line break: put back into a JSON answer, it stays JSON', () => {
  const terms = P.partyTerms(DOC).concat(P.extraTerms(['"Zangori" Ekran', 'a\\b loyiha']));
  assert.ok(terms.every(t => R.jsonSafe(t.value)), JSON.stringify(terms));
  const map = R.createMap();
  const sentText = R.redact(DOC, map, { terms });
  assert.ok(/"\[TOMON_\d+\]" MChJ, keyingi/u.test(sentText) && /«\[TOMON_\d+\]» mas'uliyati cheklangan jamiyati/u.test(sentText), sentText.slice(0, 300));
  assert.ok([...map.byTag.values()].every(R.jsonSafe));
  // the model's JSON with the tokens of every hidden value, restored: still one valid JSON
  const answer = JSON.stringify({ risks: [...map.byTag.keys()].map(ph => ({ issue: `\"${ph}\" MChJ uchun xavfli`, replacement: `${ph}ga` })) });
  assert.doesNotThrow(() => JSON.parse(R.restore(answer, map)));
  // a name is never read across a line break
  const m2 = R.createMap();
  assert.strictEqual(R.redact('Baraka\nSavdo', m2, { terms }), 'Baraka\nSavdo');
});

test('a role is not a name: "rahbarini tayinlaydi", "direktor Ustav asosida", a clause about the director', () => {
  const t = P.partyTerms('Jamiyat rahbarini tayinlaydi va ishdan oladi. Direktor Ustav asosida ish yuritadi. direktor yangi tartibni tasdiqlaydi. Tip Shartnoma. DIREKTOR Valiyev Anvar Karimovich tomonidan imzolandi.');
  assert.deepStrictEqual(t, [{ tag: 'SHAXS', value: 'Valiyev Anvar Karimovich' }]);
});

test('the hide list is the document\'s (audit item 8): one list in the page, saved on the server, moved once from this browser', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const ed = read('public/app/editor.js');
  const ai = read('public/app/editor-ai.js');
  assert.strictEqual(ed.split('conf: CONF, hide: HIDE,').length - 1, 3, 'the check, AI spelling and the side chat read one list');
  assert.ok(/'\/hide', \{ method: 'POST', body: op \}/u.test(ed) && /m\.type === 'hide'\) HIDE\.apply\(m\.words\)/u.test(ed));
  assert.ok(/body: \{ add: old \}/u.test(ed) && /localStorage\.removeItem\(k\)/u.test(ed), 'the old browser list goes to the server, then is forgotten');
  assert.ok(/hide\.change\(\{ add: w \}\)/u.test(ai) && /hide\.change\(\{ remove: /u.test(ai));
  assert.ok(/k === 'MAXFIY' && hide\.owner \?/u.test(ai), 'only the owner sees the remove button');
  assert.ok(!/jai-ed-hide/u.test(read('public/app/editor-ask.js')) && !/jai-ed-hide/u.test(read('public/app/editor-check.js')));
  for (const f of ['analysis.js', 'spell.js', 'ask-privacy.js']) assert.ok(/hideList\.merged\(/u.test(read(`src/editor/${f}`)), f);
});

test('a party named by its role and a dash or colon (audit item 9): Uzbek Latin and Cyrillic, Russian', () => {
  const v = (x) => P.partyTerms(x).map(t => t.value).sort();
  assert.deepStrictEqual(v('Ijaraga beruvchi — Karimov Aziz Botirovich, ijarachi — Saidova D. Kafil: A. B. Valiyev'), ['A. B. Valiyev', 'Karimov Aziz Botirovich', 'Saidova D.']);
  assert.deepStrictEqual(v('Арендодатель: Иванов И. И., арендатор - Петров Пётр. Даъвогар — Рустамов Бобур'), ['Иванов И. И.', 'Петров Пётр', 'Рустамов Бобур']);
  assert.deepStrictEqual(v('Xaridor: ________ A. B. Valiyev'), ['A. B. Valiyev']);
});

test('a role without the mark, or with the name on the next line, is not a name', () => {
  assert.deepStrictEqual(P.partyTerms('Sotuvchi Toshkent Shahrida joylashgan. Ijrochi: Shartnoma bo‘yicha. Sotuvchi:\nToshkent Chilonzor'), []);
});

test('a one-word name: as written wherever it stands, in any case between quote marks; in another case it is the common word', () => {
  const t = P.partyTerms('"Baraka" MChJ bilan.');
  assert.deepStrictEqual(t, [{ tag: 'TOMON', value: 'Baraka', quoted: true }, { tag: 'TOMON', value: 'Baraka', exact: true }]);
  const map = R.createMap();
  const out = R.redact('Baraka tovarni oldi. Ishda baraka bo\'lsin. «BARAKA» mchj va "Baraka" MChJ. Barakali kun.', map, { terms: t });
  assert.strictEqual(out, '[TOMON_2] tovarni oldi. Ishda baraka bo\'lsin. «[TOMON_1]» mchj va "[TOMON_2]" MChJ. [TOMON_2]li kun.');
});

test('a hidden name keeps its ending outside the placeholder and comes back exactly as it was written', () => {
  const terms = P.partyTerms(DOC).concat(P.extraTerms(['Ali', 'Sharq tongi']));
  const text = '"Nur" MChJning majburiyati. «NUR»  MChJ va “Nur” MChJ. Baraka Savdoga topshiriladi. A. B. Valiyevga, Karimov Anvar Tohirovichning roziligi. Ali keldi, Alisher ketdi. Sharq  tongi ko\'chasi, sharq tongining boshi.';
  const map = R.createMap();
  const out = R.redact(text, map, { terms });
  for (const leak of ['Nur', 'NUR', 'Baraka', 'Valiyev', 'Karimov', 'Ali keldi', 'tongi']) assert.ok(!out.includes(leak), `${leak} | ${out}`);
  assert.ok(/"\[TOMON_\d+\]" MChJning majburiyati/u.test(out) && /\[TOMON_\d+\]ga topshiriladi/u.test(out) && /\[SHAXS_\d+\]ga, \[SHAXS_\d+\]ning/u.test(out) && /\[MAXFIY_\d+\]ning boshi/u.test(out));
  // a short term stands only as a whole word
  assert.ok(out.includes('Alisher ketdi'));
  assert.strictEqual(R.restore(out, map), text);
});

test('a term never makes a rule\'s placeholder, and the standing rules still hide identifiers in what is sent', () => {
  const map = R.createMap();
  const out = R.redact('Pasport AB1234567, hisob 20208000900123456001, Maxfiy Loyiha.', map, { terms: [{ tag: 'PASPORT', value: 'Maxfiy Loyiha' }, { tag: 'MAXFIY', value: 'Maxfiy Loyiha' }] });
  assert.ok(/\[PASPORT_1\]/u.test(out) && /\[HISOB_1\]/u.test(out) && /\[MAXFIY_1\]/u.test(out) && !/\[PASPORT_2\]/u.test(out), out);
  assert.ok(R.TAGS.includes('TOMON') && R.TAGS.includes('MAXFIY') && R.TERM_TAGS.has('SHAXS') && !R.TERM_TAGS.has('PASPORT'));
});

test('the person\'s own words: trimmed, without quote marks, each once, 2-80 characters, at most 20', () => {
  assert.deepStrictEqual(P.extraTerms(['«Zangori» "Ekran"', '"']), [{ tag: 'MAXFIY', value: 'Zangori Ekran' }]);
  const t = P.extraTerms(['  Maxfiy   Loyiha ', 'maxfiy loyiha', 'x', 'y'.repeat(81), null, 42].concat(Array.from({ length: 30 }, (_, i) => `so'z ${i}`)));
  assert.strictEqual(t.length, P.EXTRA_MAX);
  assert.deepStrictEqual(t.slice(0, 2), [{ tag: 'MAXFIY', value: 'Maxfiy Loyiha' }, { tag: 'MAXFIY', value: '42' }]);
  assert.deepStrictEqual(P.extraTerms('not a list'), []);
});

test('scan: the list the page shows is what will be replaced in what is sent - nothing of the withheld block', () => {
  const s = P.scan(DOC, { extra: ['dalolatnomasi'], names: ['Sinov Yurist'] });
  const kinds = s.items.map(i => i.kind);
  assert.ok(kinds.includes('TOMON') && kinds.includes('SHAXS') && kinds.includes('MAXFIY'));
  // the account numbers stand only in the requisites block: not sent, so not in the list of replaced values
  assert.ok(!s.items.some(i => /20208000900/u.test(i.value)));
  assert.strictEqual(s.count, s.items.length);
  assert.ok(s.items.every(i => typeof i.value === 'string' && i.value.length >= 2));
});

test('five synthetic contracts: no requisites line and no party name is in what the reader sends', async () => {
  for (const d of build()) {
    const s = P.scan(d.text);
    assert.ok(s.requisites && s.requisites.lines >= 2, d.id);
    assert.ok(s.terms.filter(t => t.tag === 'TOMON').length >= 2 && s.terms.filter(t => t.tag === 'SHAXS').length >= 2, d.id);
    const seen = [];
    const callAI = async (messages, o) => {
      // the request's redaction, as the server's wrapper applies it
      seen.push(R.redact(messages[1].text, R.createMap(), { terms: s.terms }));
      return { text: o.detail.phase === 'legal_check_outline' ? '{"docType":"x","missing":[]}' : '{"risks":[]}' };
    };
    const r = await L.check(d.text, { callAI, skip: s.skip, hidden: true });
    const all = seen.join('\n');
    const lines = d.text.split('\n');
    const held = [...s.skip].map(i => lines[i].trim()).filter(Boolean);
    assert.ok(held.every(l => !all.includes(l)), `${d.id}: a withheld line was sent`);
    assert.ok(s.terms.every(t => !all.includes(t.value)), `${d.id}: a name was sent`);
    assert.ok(!/\d{9,}/u.test(all), `${d.id}: a long number was sent`);
    assert.ok(/ILOVA|ПРИЛОЖЕНИЕ/u.test(all), `${d.id}: the annex must be sent`);
    assert.deepStrictEqual(r.coverage.withheld, { lines: held.length, blocks: 1 });
    assert.strictEqual(r.coverage.read, r.coverage.parts);
  }
});

test('the reader: one mark where the lines stood (never under an id), the model told so; without skip the prompt is as measured', async () => {
  const s = P.scan(DOC);
  const users = [];
  const callAI = async (messages, o) => { users.push({ phase: o.detail.phase, text: messages[1].text }); return { text: o.detail.phase === 'legal_check_outline' ? '{"docType":"x","missing":[]}' : '{"risks":[]}' }; };
  await L.check(DOC, { callAI, skip: s.skip, hidden: true });
  const part = users.find(u => u.phase === 'legal_check').text, outline = users.find(u => u.phase === 'legal_check_outline').text;
  assert.strictEqual(part.split(L.WITHHELD_MARK).length - 1, 2, 'once in the part, once in its note');
  assert.ok(new RegExp(`\\n${L.WITHHELD_MARK.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\n`, 'u').test(part), 'the mark is a line of its own, with no id');
  assert.ok(part.includes(L.WITHHELD_NOTE) && part.includes(L.HIDDEN_NOTE));
  assert.ok(!outline.includes(L.WITHHELD_MARK) && /withheld from you for privacy/u.test(outline) && !/REKVIZITLARI/u.test(outline));
  // the example tokens of the note are not placeholders: the request's restore leaves them alone
  assert.strictEqual(R.restore(L.HIDDEN_NOTE, R.createMap()), L.HIDDEN_NOTE);
  users.length = 0;
  await L.check(DOC, { callAI });
  for (const u of users) assert.ok(!/Note:/u.test(u.text) && !u.text.includes(L.WITHHELD_MARK), 'no note and no mark when nothing is withheld');
  assert.ok(users.find(u => u.phase === 'legal_check').text.includes('20208000900123456001'));
});

test('a finding\'s occurrence is counted in the whole document - the withheld lines included', async () => {
  const lines = DOC.split('\n');
  const twin = 'Shartnoma nusxalari teng yuridik kuchga ega.';
  // the same words: in a clause, inside the withheld block, and in the annex
  lines.splice(4, 0, `4.9. ${twin}`); lines.splice(8, 0, twin); lines.push(twin);
  const text = lines.join('\n');
  const s = P.scan(text);
  assert.ok(s.skip.has(8));
  const callAI = async (messages, o) => {
    if (o.detail.phase === 'legal_check_outline') return { text: '{"docType":"x","missing":[]}' };
    const ids = [...messages[1].text.matchAll(/\[(S\d+·[0-9a-f]{4})\] ([^\n]*)/gu)].filter(m => m[2].includes(twin)).map(m => m[1]);
    return { text: JSON.stringify({ risks: ids.map(sid => ({ sid, level: 'low', clause: 'c', issue: 'i', suggestion: '', replacement: '' })) }) };
  };
  const r = await L.check(text, { callAI, skip: s.skip });
  const byExcerpt = Object.fromEntries(r.risks.map(x => [x.excerpt, x.occ]));
  // "4.9. <twin>" holds the words first (0); the annex line is the third place they stand (the withheld one is the second)
  assert.deepStrictEqual(byExcerpt, { [`4.9. ${twin}`]: 0, [twin]: 2 });
  assert.ok(r.risks.every(x => x.found));
  const plain = await L.check(text, { callAI });
  assert.deepStrictEqual(plain.risks.map(x => x.occ).sort(), [0, 1, 2]);
});

test('privacyOf: the list for the quote, the person\'s way out, and the switches', () => {
  const p = privacyOf(DOC, { hide: ['dalolatnomasi'] }, { names: [], env: {} });
  assert.ok(p.skip.size === 5 && p.terms.some(t => t.tag === 'MAXFIY'));
  assert.deepStrictEqual(p.shown.requisites, { heading: '6. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI', lines: 3, sent: false, last: 'Ijarachi: «Baraka Savdo» MChJ. H/r: 20208000900654321002.' });
  assert.deepStrictEqual(p.shown.extra, ['dalolatnomasi']);
  assert.strictEqual(p.shown.count, p.shown.items.length);
  assert.ok(p.shown.byKind.TOMON >= 1 && p.shown.byKind.SHAXS >= 1 && p.shown.byKind.MAXFIY === 1);
  assert.deepStrictEqual(Object.keys(p.stored).sort(), ['byKind', 'count', 'redaction', 'requisites', 'terms']);
  // the person sends the block after all: nothing is withheld, the names are still hidden - and the list now
  // holds the block's account numbers, which the standing rules replace
  assert.ok(!p.shown.items.some(i => i.kind === 'HISOB'));
  const all = privacyOf(DOC, { sendRequisites: true }, { env: {} });
  assert.ok(all.skip === null && all.shown.requisites.sent === true && all.terms.length > 0);
  assert.ok(all.shown.items.some(i => i.kind === 'HISOB' && i.value === '20208000900123456001'));
  // redaction off: nothing is claimed hidden, the block is still withheld
  const off = privacyOf(DOC, { hide: ['dalolatnomasi'] }, { env: { REDACT_AI: 'off' } });
  assert.ok(off.terms.length === 0 && off.shown.count === 0 && off.shown.redaction === false && off.skip.size === 5);
  assert.strictEqual(privacyOf(DOC, {}, { env: { EDITOR_PRIVACY: 'off' } }), null);
});

test('AI spelling: a withheld paragraph is not in any batch, the others keep their numbers; a paragraph is never sent cut', () => {
  const paras = ['1.1. Matn birinchi.', 'TOMONLARNING REKVIZITLARI', 'H/r: 20208000900123456001', '1-ILOVA. JADVAL'];
  const skip = P.withheld(paras.join('\n')).skip;
  assert.deepStrictEqual(batches(paras, skip).flat().map(x => x.i), [0, 3]);
  assert.deepStrictEqual(batches(paras).flat().map(x => x.i), [0, 1, 2, 3]);
  // a paragraph longer than a batch used to be sent cut at 5 000 characters: half a name at the cut is hidden by
  // no rule, and a "fix" of a cut paragraph would lose its end - it is not sent
  const long = 'so\'z '.repeat(1100);
  const b = batches(['Qisqa band.', long, 'Yana band.']);
  assert.deepStrictEqual(b.flat().map(x => x.i), [0, 2]);
  assert.ok(b.flat().every(x => x.t.length <= 5000));
});

test('the outline is shortened AFTER its names are replaced - cut first, and half a name would be sent', async () => {
  // the outline keeps the first 90 characters of a clause: here the cut falls right after the surname
  const clause = `2.1. ${'shartnoma '.repeat(7)}rahbari Karimov Anvar Tohirovich tomonidan imzolanadi.`;
  assert.strictEqual(clause.indexOf('Karimov') + 'Karimov'.length, 90);
  const text = ['IJARA SHARTNOMASI', clause, '2.2. Boshqa band.'].join('\n');
  const terms = P.partyTerms(text);
  assert.deepStrictEqual(terms, [{ tag: 'SHAXS', value: 'Karimov Anvar Tohirovich' }]);
  const run = async (withHide) => {
    const map = R.createMap();
    const seen = [];
    const callAI = async (messages, o) => { if (o.detail.phase === 'legal_check_outline') seen.push(R.redact(messages[1].text, map, { terms })); return { text: '{"docType":"x","missing":[],"risks":[]}' }; };
    await L.check(text, { callAI, hidden: true, hideText: withHide ? async t => R.redact(t, map, { terms }) : null });
    return seen.join('\n');
  };
  // cut first: the surname goes out, and no rule can hide a name it does not see whole
  assert.ok((await run(false)).includes('rahbari Karimov…'));
  const safe = await run(true);
  assert.ok(!safe.includes('Karimov') && /rahbari \[SHAXS_?…/u.test(safe), safe);
});

test('the norms request: the clause and the issue go with the names replaced before they are shortened; the corpus search gets no name', async () => {
  const norms = require('../src/editor/norms');
  const terms = [{ tag: 'TOMON', value: 'Baraka Savdo' }, { tag: 'SHAXS', value: 'Karimov Anvar Tohirovich' }];
  const map = R.createMap();
  const queries = [], sent = [];
  const result = { version: 2, risks: [
    // names an article: read from the corpus by its number
    { id: 'r1', level: 'high', clause: 'Ijara haqi', excerpt: '2.4. Ijara haqi "Baraka Savdo" MChJ roziligisiz o\'zgartiriladi.', issue: 'Bir tomonlama o\'zgartirish Baraka Savdo uchun xavfli (Fuqarolik kodeksi 544-modda).', suggestion: '', cites: true },
    // names none: looked for in the corpus by its words
    { id: 'r2', level: 'medium', clause: 'Vakolat', excerpt: '3.1. Karimov Anvar Tohirovich shartnomani imzolaydi.', issue: 'Karimov Anvar Tohirovich vakolati tasdiqlanmagan, Baraka Savdo javobgar bo\'ladi.', suggestion: '', cites: false },
  ], missing: [] };
  const law = (n, text) => ({ law_name: 'Fuqarolik kodeksi', article_numbers: [n], part_number: '1', source_type: 'law_text', source_url: 'https://lex.uz/docs/180552', chunk_text: text });
  const out = await norms.verify(result, {
    hideText: async t => R.redact(t, map, { terms }),
    articles: async () => [law('544', '544-modda. Ijara haqining miqdori tomonlarning kelishuvi bilan o\'zgartirilishi mumkin.')],
    retrieve: async (q) => { queries.push(q); return { chunks: [law('132', '132-modda. Vakolat ishonchnoma bilan tasdiqlanadi.')] }; },
    callAI: async (messages) => { sent.push(R.redact(messages[1].text, map, { terms })); return { text: JSON.stringify({ basis: [{ finding: 1, sourceId: 'S1', quote: 'tomonlarning kelishuvi bilan o\'zgartirilishi mumkin' }] }) }; },
  });
  assert.strictEqual(queries.length, 1);
  assert.ok(!/Karimov|Baraka|\[[A-Z]+_\d+\]/u.test(queries[0]) && /vakolati tasdiqlanmagan/u.test(queries[0]), queries[0]);
  assert.ok(!/Karimov|Baraka Savdo/u.test(sent[0]) && /"\[TOMON_\d+\]" MChJ roziligisiz/u.test(sent[0]) && /\[SHAXS_\d+\] vakolati/u.test(sent[0]), sent[0].slice(0, 400));
  // the article is still read from the finding's own words (nothing in them was hidden)
  assert.strictEqual(out.byId.r1.state, 'verified');
  assert.strictEqual(out.byId.r1.article, '544');
});

test('the server wires the request\'s scope into the check, its norms and AI spelling', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const server = read('src/api/server.js');
  assert.ok(/mountEditorAnalysis\([\s\S]{0,1500}scope: \(\) => usageLedger\.current\(\)/u.test(server));
  assert.ok(/mountEditorSpell\([\s\S]{0,400}scope: \(\) => usageLedger\.current\(\)/u.test(server));
  assert.ok(/hideText: text => withRedaction\.text\(text\)/u.test(server));
  const analysis = read('src/editor/analysis.js');
  assert.ok(/shared\.redactTerms = terms/u.test(analysis) && /shared\.noDeepseek = true/u.test(analysis) && /PRIVACY_UNAVAILABLE/u.test(analysis));
  // the wrapper reads the terms of the request - the plain call, the streamed one, and a text hidden before it is shortened
  const redact = read('src/privacy/redact.js');
  assert.strictEqual(redact.split('terms: sc.terms').length - 1, 3);
  // a migration with its way back
  assert.ok(/ADD COLUMN IF NOT EXISTS confidential boolean NOT NULL DEFAULT false/u.test(read('migrations/20261212_052_doc_editor_confidential.sql')));
  assert.ok(/DROP COLUMN IF EXISTS confidential/u.test(read('migrations/down/20261212_052_doc_editor_confidential.down.sql')));
});

test('page: the list stands above the price; only the person\'s words and their choice are sent; "Maxfiy hujjat" is the owner\'s', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const strip = t => t.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/^\s*\/\/.*$/gmu, '');
  const ai = strip(read('public/app/editor-ai.js'));
  // the quote and the run carry the same two things - never a list of names made in the page
  assert.ok(/function pvBody\(\) \{ return \{ hide: hideList\(\), sendRequisites: sendReq \}; \}/u.test(ai));
  assert.ok(/J\.api\(base \+ '\/quote', \{ method: 'POST', body: pvBody\(\) \}\)/u.test(ai) && /var body = pvBody\(\); body\.confirmed = true;/u.test(ai));
  assert.ok(/q\.innerHTML = pvHtml\(quote\.privacy\) \+ '<div class="ed-price">/u.test(ai), 'above the price');
  // the words are the document's, kept on the server (audit item 8): the panel reads editor.js HIDE, never this browser
  assert.ok(!/jai-ed-hide/u.test(ai) && /var hide = o\.hide \|\|/u.test(ai) && /data-a="req"/u.test(ai) && /data-a="conf"/u.test(ai) && /conf\.owner \? '' : ' disabled'/u.test(ai));
  // hidden values are shown as text the alphabet converter leaves alone, never as markup
  assert.ok(/<span class="ed-pv-i" data-noalpha>' \+ esc\(val\)/u.test(ai));
  assert.ok(/pvDone\(a\.privacy\)/u.test(ai));
  const ed = strip(read('public/app/editor.js'));
  assert.ok(/\/confidential', \{ method: 'PUT', body: \{ on: !!on \} \}/u.test(ed) && /m\.type === 'confidential'\) CONF\.apply\(m\.on === true\)/u.test(ed));
  assert.strictEqual(ed.split('conf: CONF').length - 1, 4, 'the check, the legal check, the side chat and the draft card (audit item 9)');
  // AI spelling hides the same list of the person's words
  assert.ok(/var hide = o\.hide \? o\.hide\.list\.slice\(0, 20\) : \[\];/u.test(strip(read('public/app/editor-check.js'))));
  // the side chat sends nothing of a confidential document
  const ask = strip(read('public/app/editor-ask.js'));
  assert.ok(/if \(busy \|\| confOn\(\)\) return;/u.test(ask) && /ea-conf/u.test(ask));
  const css = read('public/app/app.css');
  assert.ok(/\.ed-pv-i\{[^}]*background:var\(--accent-soft\)/u.test(css), 'light blue only');
  assert.ok(!/var\(--ink\)/u.test(css), '--ink is not defined in the app');
  // the cache is busted at least this far (a later change may bump it again)
  for (const [file, v] of [['app.css', 60], ['editor.js', 15], ['editor-ai.js', 9], ['editor-check.js', 4], ['editor-ask.js', 2]]) {
    const m = read('public/app/index.html').match(new RegExp(`/app/${file.replace('.', '\\.')}\\?v=(\\d+)"`));
    assert.ok(m && Number(m[1]) >= v, file);
  }
});

(async () => {
  console.log('doc privacy (F2c)');
  for (const t of pending) await t();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
