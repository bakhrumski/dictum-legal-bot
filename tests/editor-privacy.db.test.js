'use strict';

/**
 * F2c on real Postgres (docs/design/fokus-2-mahsulot.md §6 items 1-4): the editor's check, its norms and AI
 * spelling behind the REAL request scope (usage-ledger) and the REAL redaction wrapper; the provider is a stub
 * that records exactly what reached it and whether the request may use DeepSeek.
 *   - the quote lists what will be hidden, before anything is sent;
 *   - the requisites block, the parties' names and the person's own words never reach the provider, and what
 *     comes back carries the names as the document writes them;
 *   - the person may send the requisites block after all: its account and tax numbers are still hidden;
 *   - the norms request hides the same names;
 *   - "Maxfiy hujjat": only the owner switches it; while on, the check, the norms and spelling are not for DeepSeek.
 * Needs TEST_DATABASE_URL (throwaway) with the migrations applied (052).
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/jai PGSSL=disable node tests/editor-privacy.db.test.js
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
if (!process.env.TEST_DATABASE_URL) {
  console.log('editor privacy (db): skipped, TEST_DATABASE_URL not set');
  process.exit(0);
}
if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) {
  console.error('refusing to run against what looks like production');
  process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DATA_KEYS = JSON.stringify({ pv: crypto.randomBytes(32).toString('base64') });
delete process.env.REDACT_AI; delete process.env.EDITOR_PRIVACY;
const privacy = require('../src/privacy/crypto');
privacy.reload();
const express = require('express');
const { pool } = require('../src/database/db');
const usageLedger = require('../src/ai/usage-ledger');
const redaction = require('../src/privacy/redact');
const providerChoice = require('../src/privacy/provider-choice');
const { createEditorStore } = require('../src/editor/store');
const { mountEditorRoutes } = require('../src/editor/routes');
const { mountEditorAnalysis } = require('../src/editor/analysis');
const { mountEditorSpell } = require('../src/editor/spell');
const legalCheck = require('../src/editor/legal-check');
const norms = require('../src/editor/norms');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const rnd = () => Math.floor(Math.random() * 1e9);
const user = async () => (await pool.query(`INSERT INTO admins (username, password, full_name, role) VALUES ($1, 'x', 'Sinov Yurist', 'user') RETURNING id`, [`pv_${Date.now()}_${rnd()}`])).rows[0].id;

const CLAUSE = '2.4. Ijaraga beruvchi ijara haqini istalgan vaqtda bir tomonlama o\'zgartirishga haqli, bu haqda "Baraka Tekstil" MChJga yozma xabar beradi.';
const HTML = [
  '<h1>IJARA SHARTNOMASI</h1>',
  '<p>"Nur Savdo" MChJ, keyingi o\'rinlarda «Ijaraga beruvchi» deb ataladi, direktor A. B. Valiyev nomidan, bir tomondan, va "Baraka Tekstil" MChJ, keyingi o\'rinlarda «Ijarachi» deb ataladi, rahbari Karimov Anvar Tohirovich tomonidan, ikkinchi tomondan, Zangori Ekran loyihasi bo\'yicha ushbu shartnomani tuzdilar.</p>',
  `<p>${CLAUSE}</p>`,
  '<p>3.1. Kafolat puli qaytarilmaydi. Aloqa uchun: +998 90 123 45 67.</p>',
  '<h2>4. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI</h2>',
  '<p>Ijaraga beruvchi: "Nur Savdo" MChJ. Manzil: Toshkent shahri, Bog\'ishamol ko\'chasi, 12. H/r: 20208000900123456001, STIR 301234567.</p>',
  '<p>Direktor: __________ A. B. Valiyev</p>',
].join('');
const NAMES = ['Nur Savdo', 'Baraka Tekstil', 'Valiyev', 'Karimov', 'Tohirovich'];
const REQUISITES = ['20208000900123456001', '301234567', 'Bog\'ishamol', '__________', 'BANK REKVIZITLARI'];

(async () => {
  console.log('editor privacy (db)');
  const store = createEditorStore({ db: pool });
  const a = await user(), b = await user(), m = await user();
  const docId = (await store.create(a, { title: 'Ijara', html: HTML, source: 'draft' })).id;
  await pool.query(`INSERT INTO doc_editor_members (document_id, admin_id, role) VALUES ($1, $2, 'editor')`, [docId, m]);

  // the provider: records what reached it (after the request's redaction) and whether DeepSeek may be used
  const seen = [];
  const withRedaction = redaction.createWrapper({ current: () => usageLedger.current(), loadName: async () => 'Sinov Yurist' });
  const tokenOf = (text, after) => { const x = new RegExp(`${after}(\\[(?:TOMON|SHAXS|MAXFIY)_\\d+\\])`, 'u').exec(text); return x ? x[1] : null; };
  const provider = async (msgs) => {
    const sys = msgs[0].text, text = msgs[1].text;
    seen.push({ sys, text, deepseek: await providerChoice.deepseekAllowed(usageLedger.current()) });
    if (sys === legalCheck.OUTLINE_SYSTEM) return { text: JSON.stringify({ docType: 'Ijara shartnomasi', missing: [] }) };
    if (sys === legalCheck.SYSTEM) {
      const line = /\[(S\d+·[0-9a-f]{4})\] 2\.4\. [^\n]*/u.exec(text);
      // the name is hidden inside its quotes: the model writes the token where the name stood
      const tok = tokenOf(line[0], 'bu haqda "');
      return { text: JSON.stringify({ risks: [{ sid: line[1], level: 'high', clause: 'Ijara haqi', issue: `Bir tomonlama o'zgartirish "${tok}" MChJ uchun xavfli (FK 544-modda).`, suggestion: 'Faqat yozma kelishuv bilan.', replacement: `2.4. Ijara haqi faqat yozma kelishuv bilan o'zgartiriladi, bu haqda "${tok}" MChJga xabar beriladi.` }] }) };
    }
    if (sys === norms.SYSTEM) return { text: JSON.stringify({ basis: [{ finding: 1, sourceId: 'S1', quote: 'ijara haqining miqdori tomonlarning kelishuvi bilan' }] }) };
    // spelling: one fix, the names kept as they came
    const paras = JSON.parse(text);
    return { text: JSON.stringify(paras.filter(p => /qaytarilmaydi/u.test(p.t)).map(p => ({ i: p.i, t: p.t.replace('qaytarilmaydi', 'qaytarilmaydi,') }))) };
  };
  const callAI = (messages, options) => withRedaction(messages, options, provider);

  const tariffModule = {
    quoteDocument: async () => ({ units: 1, fits: true, remainingAfter: 7 }),
    meterDocument: async () => ({ allowed: true, size: { units: 1 } }),
    meterJob: async () => ({ allowed: true }),
    refundUsage: () => ({ quotaRefunded: true }),
    ledger: { balance: async () => ({ services: { chat: { remaining: 50 } } }) },
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.session = { adminId: Number(req.get('x-user')) || null, fullName: 'Sinov Yurist', role: 'user' }; next(); });
  app.use('/api/', usageLedger.expressScope('web'));
  const pass = (req, res, next) => next();
  const requireAuth = (req, res, next) => (req.session.adminId ? next() : res.status(401).end());
  mountEditorRoutes(app, { pool, requireAuth, requireSameOrigin: pass, extractFileText: async () => ({}) });
  mountEditorAnalysis(app, { pool, requireAuth, requireSameOrigin: pass, requireServiceConfirm: pass, tariffModule,
    scope: () => usageLedger.current(), loadName: async () => 'Sinov Yurist', hideText: text => withRedaction.text(text),
    check: (text, o) => legalCheck.check(text, { ...o, callAI }),
    norms: (result, o) => norms.verify(result, { ...o, callAI,
      articles: async () => [{ law_name: 'Fuqarolik kodeksi', article_numbers: ['544'], part_number: '1', source_type: 'law_text', source_url: 'https://lex.uz/docs/180552',
        chunk_text: '544-modda. Ijara haqi. Agar shartnomada boshqacha tartib nazarda tutilmagan bo\'lsa, ijara haqining miqdori tomonlarning kelishuvi bilan o\'zgartirilishi mumkin.' }] }) });
  mountEditorSpell(app, { pool, requireAuth, requireSameOrigin: pass, requireServiceConfirm: pass, tariffModule, callCheapAI: callAI, scope: () => usageLedger.current() });
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const doc = `http://127.0.0.1:${server.address().port}/api/editor/docs/${docId}`;
  const call = async (method, url, who, body) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'x-user': String(who) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const sent = () => seen.map(x => x.text).join('\n');
  let analysisId;

  await test('the quote lists what will be hidden and what is not sent - no call, nothing stored', async () => {
    const r = await call('POST', `${doc}/analysis/quote`, a, { hide: ['Zangori Ekran'] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    const p = r.data.privacy;
    assert.strictEqual(r.data.units, 1);
    assert.strictEqual(r.data.confidential, false);
    const values = p.items.map(i => `${i.kind}:${i.value}`);
    for (const v of ['TOMON:Nur Savdo', 'TOMON:Baraka Tekstil', 'SHAXS:A. B. Valiyev', 'SHAXS:Karimov Anvar Tohirovich', 'MAXFIY:Zangori Ekran']) assert.ok(values.includes(v), `${v} | ${values.join(' ; ')}`);
    assert.ok(p.items.some(i => i.kind === 'TELEFON'), 'the standing rules are in the list too');
    assert.strictEqual(p.count, p.items.length);
    // the account number stands only in the withheld block: it is not "replaced", it is not sent
    assert.ok(!p.items.some(i => /20208000900/u.test(i.value)));
    assert.deepStrictEqual(p.requisites, { heading: '4. TOMONLARNING MANZILLARI VA BANK REKVIZITLARI', lines: 2, sent: false, last: 'Direktor: __________ A. B. Valiyev' });
    assert.deepStrictEqual(p.extra, ['Zangori Ekran']);
    assert.strictEqual(seen.length, 0);
    assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM doc_editor_analyses WHERE document_id = $1', [docId])).rows[0].n, 0);
  });

  await test('the check: no name, no requisites line and none of the person\'s words reach the provider; the answer carries the names as written', async () => {
    const r = await call('POST', `${doc}/analysis`, a, { confirmed: true, hide: ['Zangori Ekran'] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    analysisId = r.data.id;
    const all = sent();
    for (const x of NAMES.concat(REQUISITES, ['Zangori Ekran', '+998 90 123 45 67', 'Sinov Yurist'])) assert.ok(!all.includes(x), `sent: ${x}`);
    assert.ok(/"\[TOMON_\d+\]" MChJ, keyingi o'rinlarda «Ijaraga beruvchi»/u.test(all) && /direktor \[SHAXS_\d+\] nomidan/u.test(all) && /\[MAXFIY_1\] loyihasi/u.test(all) && /\[TELEFON_1\]/u.test(all));
    assert.ok(all.includes(legalCheck.WITHHELD_MARK) && all.includes(legalCheck.HIDDEN_NOTE));
    // the roles stay: the check reads who owes what by them
    assert.ok(all.includes('«Ijarachi»') && all.includes('Ijaraga beruvchi ijara haqini'));
    const risk = r.data.risks[0];
    assert.strictEqual(risk.excerpt, CLAUSE);
    assert.strictEqual(risk.issue, 'Bir tomonlama o\'zgartirish "Baraka Tekstil" MChJ uchun xavfli (FK 544-modda).');
    assert.strictEqual(risk.replacement, '2.4. Ijara haqi faqat yozma kelishuv bilan o\'zgartiriladi, bu haqda "Baraka Tekstil" MChJga xabar beriladi.');
    assert.ok(risk.found && risk.occ === 0);
    assert.deepStrictEqual(r.data.coverage.withheld, { lines: 3, blocks: 1 });
    assert.strictEqual(r.data.privacy.requisites.sent, false);
    assert.ok(r.data.privacy.count >= 6 && r.data.privacy.byKind.TOMON >= 2 && r.data.privacy.byKind.MAXFIY === 1 && r.data.privacy.confidential === false);
    // a reply carries the counts of what was hidden, never the words (they are kept, sealed, for the norms request)
    assert.ok(!('terms' in r.data.privacy) && !JSON.stringify(r.data.privacy).includes('Zangori'));
    const got = await call('GET', `${doc}/analysis`, m);
    assert.ok(got.data.privacy && !('terms' in got.data.privacy) && !JSON.stringify(got.data.privacy).includes('Zangori'));
    assert.ok(seen.every(x => x.deepseek === true), 'an ordinary document goes the ordinary way');
    const raw = (await pool.query('SELECT result FROM doc_editor_analyses WHERE id = $1', [analysisId])).rows[0].result;
    assert.ok(raw.startsWith('enc:pv:') && !raw.includes('Baraka'), 'what was hidden is stored sealed');
  });

  await test('the norms request hides the same names in the clause and the finding it sends', async () => {
    seen.length = 0;
    const r = await call('POST', `${doc}/analysis/${analysisId}/norms`, a);
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.strictEqual(seen.length, 1);
    assert.ok(/Clause of the contract: 2\.4\./u.test(seen[0].text) && /bu haqda "\[TOMON_\d+\]" MChJga yozma xabar/u.test(seen[0].text) && /"\[TOMON_\d+\]" MChJ uchun xavfli/u.test(seen[0].text));
    for (const x of NAMES) assert.ok(!seen[0].text.includes(x), `sent: ${x}`);
    assert.strictEqual(r.data.risks[0].norm.state, 'verified');
    assert.strictEqual(r.data.risks[0].norm.quote, 'ijara haqining miqdori tomonlarning kelishuvi bilan');
  });

  await test('the person sends the requisites block after all: its account and tax numbers are still hidden, the names too', async () => {
    seen.length = 0;
    const q = await call('POST', `${doc}/analysis/quote`, a, { sendRequisites: true });
    assert.strictEqual(q.data.privacy.requisites.sent, true);
    assert.ok(q.data.privacy.items.some(i => i.kind === 'HISOB') && q.data.privacy.items.some(i => i.kind === 'STIR'));
    const r = await call('POST', `${doc}/analysis`, a, { confirmed: true, sendRequisites: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    const all = sent();
    assert.ok(all.includes('BANK REKVIZITLARI') && /H\/r: \[HISOB_1\], STIR \[STIR_1\]/u.test(all) && !all.includes(legalCheck.WITHHELD_MARK));
    for (const x of NAMES.concat(['20208000900123456001', '301234567'])) assert.ok(!all.includes(x), `sent: ${x}`);
    assert.ok(!('withheld' in r.data.coverage));
  });

  await test('AI spelling: the requisites paragraphs are not sent, the names go as tokens and the fix comes back with them as written', async () => {
    seen.length = 0;
    const r = await call('POST', `${doc}/spell`, a, { confirmed: true, hide: ['Zangori Ekran'] });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    const all = sent();
    for (const x of NAMES.concat(REQUISITES, ['Zangori Ekran'])) assert.ok(!all.includes(x), `sent: ${x}`);
    assert.ok(/\[TOMON_\d+\]/u.test(all) && /\[MAXFIY_1\] loyihasi/u.test(all));
    assert.deepStrictEqual([r.data.withheld, r.data.tooLong], [3, 0]);
    assert.strictEqual(r.data.paragraphs.length, 1);
    assert.strictEqual(r.data.paragraphs[0].text, '3.1. Kafolat puli qaytarilmaydi. Aloqa uchun: +998 90 123 45 67.');
    assert.strictEqual(r.data.paragraphs[0].fixed, '3.1. Kafolat puli qaytarilmaydi,. Aloqa uchun: +998 90 123 45 67.');
  });

  await test('"Maxfiy hujjat": only the owner switches it; a member cannot, a stranger does not learn the document exists', async () => {
    assert.strictEqual((await call('GET', doc, a)).data.confidential, false);
    assert.strictEqual((await call('PUT', `${doc}/confidential`, m, { on: true })).status, 403);
    assert.strictEqual((await call('PUT', `${doc}/confidential`, b, { on: true })).status, 404);
    assert.strictEqual((await call('PUT', `${doc}/confidential`, a, { on: 'yes' })).status, 400);
    const before = (await call('GET', doc, a)).data;
    const r = await call('PUT', `${doc}/confidential`, a, { on: true });
    assert.deepStrictEqual([r.status, r.data.confidential], [200, true]);
    const after = (await call('GET', doc, m)).data;
    assert.strictEqual(after.confidential, true);
    assert.strictEqual(after.revision, before.revision, 'the text and its revision are untouched');
  });

  await test('while it is on, the check, its norms and spelling are not for DeepSeek - whoever runs them; off again, they are', async () => {
    seen.length = 0;
    const q = await call('POST', `${doc}/analysis/quote`, m, {});
    assert.strictEqual(q.data.confidential, true);
    const r = await call('POST', `${doc}/analysis`, m, { confirmed: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.strictEqual(r.data.privacy.confidential, true);
    await call('POST', `${doc}/analysis/${r.data.id}/norms`, m);
    await call('POST', `${doc}/spell`, m, { confirmed: true });
    assert.ok(seen.length >= 4, `calls: ${seen.length}`);
    assert.ok(seen.every(x => x.deepseek === false), 'no call of a confidential document may go to DeepSeek');
    assert.ok(seen.some(x => x.sys === norms.SYSTEM) && seen.some(x => x.sys === legalCheck.SYSTEM));
    await call('PUT', `${doc}/confidential`, a, { on: false });
    seen.length = 0;
    await call('POST', `${doc}/analysis`, a, { confirmed: true });
    assert.ok(seen.length >= 2 && seen.every(x => x.deepseek === true));
  });

  await test('EDITOR_PRIVACY=off: as before F2c - the quote has no list and the block is sent (identifiers still hidden by the standing rules)', async () => {
    process.env.EDITOR_PRIVACY = 'off';
    try {
      seen.length = 0;
      const q = await call('POST', `${doc}/analysis/quote`, a, {});
      assert.strictEqual(q.data.privacy, null);
      const r = await call('POST', `${doc}/analysis`, a, { confirmed: true });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      assert.ok(sent().includes('"Nur Savdo" MChJ') && sent().includes('BANK REKVIZITLARI') && !sent().includes('20208000900123456001'));
      assert.ok(seen.every(x => !x.text.includes('Note:')), 'the prompt is the measured one');
      assert.ok(!('privacy' in r.data));
    } finally { delete process.env.EDITOR_PRIVACY; }
  });

  await test('PDF download: built in the worker thread; a second build by the same person at the same time waits its turn (BUSY)', async () => {
    const get = () => fetch(`${doc}/export.pdf`, { headers: { 'x-user': String(a) } });
    const r = await get();
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.headers.get('content-type'), 'application/pdf');
    assert.strictEqual(Buffer.from(await r.arrayBuffer()).slice(0, 5).toString(), '%PDF-');
    const both = await Promise.all([get(), get(), get()]);
    const st = both.map(x => x.status);
    assert.ok(st.includes(200) && st.every(x => x === 200 || x === 503), String(st));
    for (const x of both) if (x.status === 503) assert.strictEqual((await x.json()).error, 'BUSY');
    assert.strictEqual((await get()).status, 200, 'free again afterwards');
  });

  await pool.query('DELETE FROM doc_editor_documents WHERE id = $1', [docId]);
  await pool.query('DELETE FROM admins WHERE id = ANY($1)', [[a, b, m]]);
  server.close();
  await pool.end();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
