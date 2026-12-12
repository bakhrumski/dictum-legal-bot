'use strict';

/**
 * F2a on real Postgres (src/editor/norms.js behind the route of src/editor/analysis.js; the model is a stub, the
 * corpus lookup and the citator are the real ones): the article a finding names is read from legal_chunks by its
 * act and number, its status from act_citator (in force, the article's last change, a copy of ours older than
 * that change); the norms are stored once in the analysis's sealed row - a second request, another member or a
 * reload reads them and no model call is made again; a viewer may not start it, a stranger finds nothing, a
 * result stored before F2b has nothing to verify, a failed run stores nothing.
 * Needs TEST_DATABASE_URL (throwaway) with the migrations applied.
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/jai PGSSL=disable node tests/editor-norms.db.test.js
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
if (!process.env.TEST_DATABASE_URL) {
  console.log('editor norms (db): skipped, TEST_DATABASE_URL not set');
  process.exit(0);
}
if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) {
  console.error('refusing to run against what looks like production');
  process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DATA_KEYS = JSON.stringify({ nm: crypto.randomBytes(32).toString('base64') });
const privacy = require('../src/privacy/crypto');
privacy.reload();
const express = require('express');
const { pool } = require('../src/database/db');
const { createEditorStore } = require('../src/editor/store');
const { mountEditorAnalysis } = require('../src/editor/analysis');
const norms = require('../src/editor/norms');
const { articleNumberSearch } = require('../src/rag/legal-corpus');
const { citatorFor } = require('../src/citator/answer');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const rnd = () => Math.floor(Math.random() * 1e9);
const user = async () => (await pool.query(`INSERT INTO admins (username, password, full_name, role) VALUES ($1, 'x', 'Sinov Yurist', 'user') RETURNING id`, [`nm_${Date.now()}_${rnd()}`])).rows[0].id;

// article numbers and a lex.uz id no real act has, so only these rows answer
const LEX = 990000000 + (rnd() % 9000000), URL = `https://lex.uz/docs/-${LEX}`;
const A1 = String(9000 + (rnd() % 400)), A2 = String(Number(A1) + 1);
const T1 = `${A1}-modda. Ijara haqi. Ijara haqining miqdori taraflarning kelishuviga muvofiq, lekin yiliga ko'pi bilan bir marta o'zgartirilishi mumkin.`;
const T2 = `${A2}-modda. Mulk ijarasi shartnomasi. Ijaraga beruvchi ijaraga oluvchiga mol-mulkni vaqtincha foydalanish uchun topshirish majburiyatini oladi.`;
const RESULT = {
  version: 2, mode: 'lines', docType: 'Ijara', summary: '', score: null, compliance: [], strengths: [], more: 0,
  coverage: { parts: 1, read: 1, unread: [], repaired: 0, retried: 0, refusedIds: 0, missing: 'read' },
  risks: [
    { id: 'r1', level: 'high', clause: 'Ijara haqi', excerpt: '2.4. Ijaraga beruvchi ijara haqini istalgan vaqtda bir tomonlama o\'zgartirishga haqli.', occ: 0, found: true, issue: `Fuqarolik kodeksining ${A1}-moddasiga zid.`, suggestion: '', replacement: '', part: 1, cites: true },
    { id: 'r2', level: 'medium', clause: 'Predmet', excerpt: '1.1. Ijaraga beruvchi joyni beradi.', occ: 0, found: true, issue: `Fuqarolik kodeksining ${A2}-moddasi talabi buzilgan.`, suggestion: '', replacement: '', part: 1, cites: true },
    { id: 'r3', level: 'low', clause: 'Uslub', excerpt: '4.1. Ikki nusxada.', occ: 0, found: true, issue: 'Uslubiy.', suggestion: '', replacement: '', part: 1, cites: false },
  ],
  missing: [], counts: { risks: 3, found: 3, proposals: 0 },
};

(async () => {
  console.log('editor norms (db)');
  // the corpus table is made by its own module; the two rows of this test
  await articleNumberSearch(['0'], { lawHint: 'yo\'q' });
  await pool.query(`INSERT INTO legal_chunks (law_name, doc_id, source_url, category, chunk_text, article_numbers, last_checked_at) VALUES
    ($1, $2, $3, 'fuqarolik', $4, $5, '2026-10-01'), ($1, $2, $3, 'fuqarolik', $6, $7, '2026-10-01')`,
    ["O'zbekiston Respublikasining Fuqarolik kodeksi (sinov)", `test-${LEX}`, URL, T1, [A1], T2, [A2]]);
  await pool.query(`INSERT INTO act_citator (lex_id, title, in_force, last_change, units, checked_at) VALUES ($1, $2, true, '2026-03-26', $3, '2026-12-10')`,
    [LEX, "O'zbekiston Respublikasining Fuqarolik kodeksi", JSON.stringify({ [A1]: { kind: 'modda', date: '2026-11-20', by: "O'RQ-1200", count: 1 } })]);

  const store = createEditorStore({ db: pool });
  const a = await user(), b = await user(), v = await user();
  const docId = (await store.create(a, { title: 'Ijara', html: '<p>2.4. Ijaraga beruvchi ijara haqini istalgan vaqtda bir tomonlama o\'zgartirishga haqli.</p>', source: 'draft' })).id;
  await pool.query(`INSERT INTO doc_editor_members (document_id, admin_id, role) VALUES ($1, $2, 'viewer')`, [docId, v]);

  let aiCalls = 0, answer = user => ({ basis: [{ finding: 1, sourceId: /\[(S\d+)\]/u.exec(user)[1], quote: "lekin yiliga ko'pi bilan bir marta o'zgartirilishi mumkin" }] });
  const callAI = async (messages) => { aiCalls += 1; await new Promise(r => setTimeout(r, 60)); const r = answer(messages[1].text); return { text: typeof r === 'string' ? r : JSON.stringify(r) }; };
  let stored = RESULT;
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.session = { adminId: Number(req.get('x-user')) || null, fullName: 'Sinov Yurist' }; next(); });
  const pass = (req, res, next) => next();
  mountEditorAnalysis(app, { pool, requireAuth: (req, res, next) => (req.session.adminId ? next() : res.status(401).end()), requireSameOrigin: pass, requireServiceConfirm: pass,
    tariffModule: { quoteDocument: async () => ({ units: 1 }), meterDocument: async () => ({ allowed: true, size: { units: 1 } }), refundUsage: () => ({}) },
    check: async () => JSON.parse(JSON.stringify(stored)),
    // the real reader of norms: the corpus by act and number, the citator's rows; only the model is a stub
    norms: (result, o) => norms.verify(result, { ...o, callAI, articles: articleNumberSearch, citator: args => citatorFor(pool, args) }) });
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api/editor/docs/${docId}/analysis`;
  const call = async (method, url, who, body) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'x-user': String(who) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const run = async () => (await call('POST', base, a, { confirmed: true })).data.id;
  let id;

  await test('the named article is read from the corpus and quoted; its status, change and our stale copy come from the citator', async () => {
    id = await run();
    const r = await call('POST', `${base}/${id}/norms`, a);
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.deepStrictEqual([r.data.norms.state, r.data.norms.checked, r.data.norms.verified, r.data.norms.unverified, r.data.norms.left], ['done', 2, 1, 1, 0]);
    const n1 = r.data.risks.find(x => x.id === 'r1').norm, n2 = r.data.risks.find(x => x.id === 'r2').norm;
    assert.deepStrictEqual([n1.state, n1.article, n1.url, n1.via, n1.differs], ['verified', A1, URL, 'named', false]);
    assert.strictEqual(n1.quote, "lekin yiliga ko'pi bilan bir marta o'zgartirilishi mumkin");
    assert.deepStrictEqual([n1.status, n1.lastChange, n1.checkedAt, n1.changed, n1.changedBy, n1.stale, n1.copyDate], ['in_force', '2026-03-26', '2026-12-10', '2026-11-20', "O'RQ-1200", true, '2026-10-01']);
    assert.deepStrictEqual(n2, { state: 'unverified', why: 'not_supported' });
    assert.ok(!r.data.risks.some(x => x.id === 'r3'), 'a finding that names no article has no norm');
    assert.strictEqual(aiCalls, 1);
  });

  await test('stored once, sealed: a second request, the latest analysis and another reader get it with no new model call', async () => {
    const raw = (await pool.query('SELECT result FROM doc_editor_analyses WHERE id = $1', [id])).rows[0].result;
    assert.ok(raw.startsWith('enc:nm:') && !raw.includes('yiliga'), 'sealed at rest');
    const again = await call('POST', `${base}/${id}/norms`, a);
    assert.strictEqual(again.status, 200); assert.strictEqual(again.data.risks.length, 2); assert.strictEqual(aiCalls, 1);
    const g = await call('GET', base, v);
    assert.strictEqual(g.data.risks[0].norm.state, 'verified'); assert.strictEqual(g.data.norms.verified, 1);
    assert.ok(g.data.norms.at && !('byId' in g.data.norms));
  });

  await test('two requests at once make one run', async () => {
    const id2 = await run(); const before = aiCalls;
    const [x, y] = await Promise.all([call('POST', `${base}/${id2}/norms`, a), call('POST', `${base}/${id2}/norms`, a)]);
    assert.deepStrictEqual([x.status, y.status], [200, 200]); assert.strictEqual(aiCalls, before + 1);
    assert.deepStrictEqual(x.data.risks, y.data.risks);
  });

  await test('a viewer may read but not start it; a stranger and an unknown analysis are not found', async () => {
    const id3 = await run(); const before = aiCalls;
    assert.strictEqual((await call('POST', `${base}/${id3}/norms`, v)).status, 403);
    assert.strictEqual((await call('POST', `${base}/${id3}/norms`, b)).status, 404);
    assert.strictEqual((await call('POST', `${base}/${crypto.randomUUID()}/norms`, a)).status, 404);
    assert.strictEqual((await call('POST', `${base}/nope/norms`, a)).status, 404);
    assert.strictEqual(aiCalls, before);
  });

  await test('a failed run stores nothing (the page may ask again); a result of the older shape has nothing to verify', async () => {
    const id4 = await run(); const before = aiCalls;
    const good = answer; answer = () => 'JSON emas';
    const bad = await call('POST', `${base}/${id4}/norms`, a);
    assert.strictEqual(bad.status, 502); assert.strictEqual(bad.data.error, 'NORMS_FAILED');
    assert.ok(!('norms' in (await call('GET', base, a)).data), 'nothing was written');
    answer = good;
    const retry = await call('POST', `${base}/${id4}/norms`, a);
    assert.strictEqual(retry.status, 200); assert.strictEqual(retry.data.norms.verified, 1); assert.strictEqual(aiCalls, before + 2);
    stored = { ...RESULT, version: undefined, mode: undefined };
    const id5 = await run(); const b5 = aiCalls;
    assert.deepStrictEqual((await call('POST', `${base}/${id5}/norms`, a)).data, { norms: null, risks: [], missing: [] });
    stored = RESULT; process.env.EDITOR_NORMS = 'off';
    const id6 = await run();
    assert.deepStrictEqual((await call('POST', `${base}/${id6}/norms`, a)).data, { norms: null, risks: [], missing: [] });
    delete process.env.EDITOR_NORMS;
    assert.strictEqual(aiCalls, b5);
  });

  await test('an act lex.uz shows as no longer in force is said so; one with no row is "unchecked", never "in force"', async () => {
    await pool.query(`UPDATE act_citator SET in_force = false, status_label = 'O''z kuchini yo''qotgan' WHERE lex_id = $1`, [LEX]);
    const id7 = await run();
    const n = (await call('POST', `${base}/${id7}/norms`, a)).data.risks.find(x => x.id === 'r1').norm;
    assert.deepStrictEqual([n.state, n.status, n.statusLabel], ['verified', 'not_in_force', "O'z kuchini yo'qotgan"]);
    await pool.query('DELETE FROM act_citator WHERE lex_id = $1', [LEX]);
    const id8 = await run();
    const m = (await call('POST', `${base}/${id8}/norms`, a)).data.risks.find(x => x.id === 'r1').norm;
    assert.deepStrictEqual([m.state, m.status], ['verified', 'unchecked']);
  });

  await pool.query('DELETE FROM legal_chunks WHERE doc_id = $1', [`test-${LEX}`]);
  await pool.query('DELETE FROM act_citator WHERE lex_id = $1', [LEX]);
  await pool.query('DELETE FROM doc_editor_documents WHERE owner_id = ANY($1)', [[a, b, v]]).catch(() => {});
  await pool.query('DELETE FROM admins WHERE id = ANY($1)', [[a, b, v]]);
  server.close();
  await pool.end();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
