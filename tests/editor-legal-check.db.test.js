'use strict';

/**
 * F2b on real Postgres (src/editor/analysis.js with src/editor/legal-check.js behind it; the model is a stub):
 * a reading is stored sealed and returned with its units; a partial reading is named, stored with 0 units and
 * its reservation released; no part read is 502 and nothing is stored; "Noto'g'ri" reads the finding from the
 * stored result by its id and writes answer_feedback (source editor, sealed) - another account's document is
 * not found, an unknown item is not found, the daily limit holds.
 * Needs TEST_DATABASE_URL (throwaway) with the migrations applied.
 *
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5432/jai PGSSL=disable node tests/editor-legal-check.db.test.js
 */

const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
if (!process.env.TEST_DATABASE_URL) {
  console.log('editor legal check (db): skipped, TEST_DATABASE_URL not set');
  process.exit(0);
}
if (/supabase\.co|render\.com|pooler\./i.test(process.env.TEST_DATABASE_URL)) {
  console.error('refusing to run against what looks like production');
  process.exit(1);
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.DATA_KEYS = JSON.stringify({ lc: crypto.randomBytes(32).toString('base64') });
process.env.ANSWER_RATING_MAX = '3';
const privacy = require('../src/privacy/crypto');
privacy.reload();
const express = require('express');
const { pool } = require('../src/database/db');
const { createEditorStore } = require('../src/editor/store');
const { mountEditorAnalysis } = require('../src/editor/analysis');
const legalCheck = require('../src/editor/legal-check');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}
const rnd = () => Math.floor(Math.random() * 1e9);
const user = async () => (await pool.query(`INSERT INTO admins (username, password, full_name, role) VALUES ($1, 'x', 'Sinov Yurist', 'user') RETURNING id`, [`lc_${Date.now()}_${rnd()}`])).rows[0].id;

const HTML = '<h1>IJARA SHARTNOMASI</h1><p>1.1. Ijaraga beruvchi joyni Ijarachiga beradi.</p><p>2.4. Ijaraga beruvchi ijara haqini istalgan vaqtda bir tomonlama o\'zgartirishga haqli.</p><p>3.1. Kafolat puli qaytarilmaydi.</p>';

(async () => {
  console.log('editor legal check (db)');
  await pool.query(`CREATE TABLE IF NOT EXISTS answer_feedback (id SERIAL PRIMARY KEY, request_id INTEGER, analysis_id INTEGER, source VARCHAR(20), selected_text TEXT NOT NULL, error_type VARCHAR(20) NOT NULL, suggestion TEXT, question TEXT, answer_text TEXT, submitted_by INTEGER, submitter_name TEXT, status VARCHAR(20) NOT NULL DEFAULT 'new', reviewed_by INTEGER, reviewed_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW())`);
  const store = createEditorStore({ db: pool });
  const a = await user(), b = await user();
  const docId = (await store.create(a, { title: 'Ijara', html: HTML, source: 'draft' })).id;

  // the model: what it answers is set per test; the reader in front of it is the real one
  let model = () => ({ risks: [] });
  const callAI = async (messages) => {
    if (messages[0].text === legalCheck.OUTLINE_SYSTEM) return { text: JSON.stringify({ docType: 'Ijara shartnomasi', missing: [{ clause: 'Fors-major', importance: 'high', description: 'Yengib bo\'lmas kuch holatlari tartibi yo\'q.', text: 'Tomonlar fors-major holatlarida javobgarlikdan ozod etiladi.' }] }) };
    const ids = [...messages[1].text.matchAll(/\[(S\d+·[0-9a-f]{4})\]/gu)].map(m => m[1]);
    const r = model(ids, messages[1].text);
    if (r === null) throw new Error('provider down');
    return { text: typeof r === 'string' ? r : JSON.stringify(r) };
  };
  const refunds = [];
  const tariffModule = {
    quoteDocument: async () => ({ units: 2, fits: true, remainingAfter: 6 }),
    meterDocument: async (req, res) => { res.locals.metered = true; return { allowed: true, size: { units: 2 } }; },
    refundUsage: (res, reason) => { refunds.push(reason); return { quotaRefunded: true, refundNotice: 'Limit qaytarildi.' }; },
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.session = { adminId: Number(req.get('x-user')) || null, fullName: 'Sinov Yurist' }; next(); });
  const pass = (req, res, next) => next();
  mountEditorAnalysis(app, { pool, requireAuth: (req, res, next) => (req.session.adminId ? next() : res.status(401).end()), requireSameOrigin: pass, requireServiceConfirm: pass, tariffModule,
    check: (text, o) => legalCheck.check(text, { ...o, callAI }) });
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/api/editor/docs/${docId}/analysis`;
  const call = async (method, url, who, body) => {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'x-user': String(who) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const line = n => ids => ({ risks: [{ sid: ids[n], level: 'high', clause: 'Narx', issue: 'Bir tomonlama o\'zgartirish Ijarachi uchun xavfli.', suggestion: 'Faqat yozma kelishuv bilan.', replacement: '2.4. Ijara haqi faqat tomonlarning yozma kelishuvi bilan o\'zgartiriladi.' }] });
  let analysisId;

  await test('a reading: the finding stands on the document\'s own line, stored sealed, the units as metered', async () => {
    model = line(2);
    const r = await call('POST', base, a, { confirmed: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    assert.deepStrictEqual([r.data.units, r.data.partial, r.data.version, r.data.mode, r.data.byMe], [2, false, 2, 'lines', true]);
    assert.strictEqual(r.data.risks.length, 1);
    assert.strictEqual(r.data.risks[0].excerpt, '2.4. Ijaraga beruvchi ijara haqini istalgan vaqtda bir tomonlama o\'zgartirishga haqli.');
    assert.ok(r.data.risks[0].found && r.data.risks[0].replacement.startsWith('2.4. '));
    assert.strictEqual(r.data.missing[0].clause, 'Fors-major');
    assert.ok(!('quotaRefunded' in r.data) && refunds.length === 0);
    analysisId = r.data.id;
    const raw = (await pool.query('SELECT result, units FROM doc_editor_analyses WHERE id = $1', [analysisId])).rows[0];
    assert.ok(raw.result.startsWith('enc:lc:') && !raw.result.includes('bir tomonlama'), 'sealed at rest');
    assert.strictEqual(raw.units, 2);
    const g = await call('GET', base, a);
    assert.strictEqual(g.data.id, analysisId); assert.strictEqual(g.data.risks[0].id, 'r1');
    assert.strictEqual((await call('GET', base, b)).status, 404, 'another account: not found');
  });

  await test('a partial reading (a part unread after its second try) is named, stored with 0 units and released', async () => {
    // three parts: the body, the annex's first 8 000 characters and its rest; the second is never answered
    const long = HTML + '<h2>ILOVA</h2>' + Array.from({ length: 120 }, (_, i) => `<p>${i + 1}. Jihoz nomi va uning holati to'g'risidagi satr, inventar raqami ZB-${1000 + i}, xona ${100 + i}.</p>`).join('');
    const id2 = (await store.create(a, { title: 'Uzun', html: long, source: 'draft' })).id;
    model = (ids, user) => (/^Part 2 of/u.test(user) ? null : line(2)(ids));
    const r = await call('POST', `http://127.0.0.1:${server.address().port}/api/editor/docs/${id2}/analysis`, a, { confirmed: true });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data).slice(0, 300));
    assert.strictEqual(r.data.partial, true); assert.strictEqual(r.data.units, 0); assert.strictEqual(r.data.quotaRefunded, true);
    assert.deepStrictEqual(refunds, ['editor_partial_read']);
    assert.deepStrictEqual([r.data.coverage.parts, r.data.coverage.read, r.data.coverage.unread.length, r.data.coverage.retried], [3, 2, 1, 1]);
    assert.deepStrictEqual([r.data.coverage.unread[0].part, r.data.coverage.unread[0].why, r.data.coverage.unread[0].label], [2, 'failed', 'ILOVA']);
    assert.strictEqual(r.data.risks.length, 2, 'what was read is shown');
    assert.strictEqual((await pool.query('SELECT units FROM doc_editor_analyses WHERE id = $1', [r.data.id])).rows[0].units, 0);
  });

  await test('no part read: 502, nothing stored (the units go back by the status)', async () => {
    const before = (await pool.query('SELECT count(*)::int AS n FROM doc_editor_analyses WHERE document_id = $1', [docId])).rows[0].n;
    model = () => null;
    const r = await call('POST', base, a, { confirmed: true });
    assert.strictEqual(r.status, 502); assert.strictEqual(r.data.error, 'ANALYSIS_UNREADABLE');
    assert.strictEqual((await pool.query('SELECT count(*)::int AS n FROM doc_editor_analyses WHERE document_id = $1', [docId])).rows[0].n, before);
  });

  await test('"Noto\'g\'ri": the stored finding by its id -> answer_feedback, source editor, sealed; the page\'s own words are ignored', async () => {
    const r = await call('POST', `${base}/${analysisId}/flag`, a, { item: 'r1', comment: 'Bu band aslida qonuniy.', question: 'SOXTA', answer: 'SOXTA' });
    assert.strictEqual(r.status, 201, JSON.stringify(r.data));
    const row = (await pool.query('SELECT * FROM answer_feedback WHERE submitted_by = $1 ORDER BY id DESC LIMIT 1', [a])).rows[0];
    assert.deepStrictEqual([row.source, row.error_type, row.submitter_name], ['editor', 'wrong', 'Sinov Yurist']);
    assert.ok(row.answer_text.startsWith('enc:lc:') && row.question.startsWith('enc:lc:'));
    assert.strictEqual(privacy.open(row.question, `answer_feedback.question:${a}`), '2.4. Ijaraga beruvchi ijara haqini istalgan vaqtda bir tomonlama o\'zgartirishga haqli.');
    const answer = privacy.open(row.answer_text, `answer_feedback.answer_text:${a}`);
    assert.ok(/Topilma \(high\): Narx/u.test(answer) && /Taklif: 2\.4\. Ijara haqi faqat/u.test(answer) && !/SOXTA/u.test(answer));
    assert.strictEqual(privacy.open(row.selected_text, `answer_feedback.selected_text:${a}`), 'Bu band aslida qonuniy.');
    // a missing clause can be flagged too
    assert.strictEqual((await call('POST', `${base}/${analysisId}/flag`, a, { item: 'm1' })).status, 201);
  });

  await test('a stranger, an unknown item or another document\'s analysis is not found; the daily limit holds', async () => {
    assert.strictEqual((await call('POST', `${base}/${analysisId}/flag`, b, { item: 'r1' })).status, 404);
    assert.strictEqual((await call('POST', `${base}/${analysisId}/flag`, a, { item: 'r99' })).status, 404);
    assert.strictEqual((await call('POST', `${base}/${crypto.randomUUID()}/flag`, a, { item: 'r1' })).status, 404);
    assert.strictEqual((await call('POST', `${base}/not-an-id/flag`, a, { item: 'r1' })).status, 404);
    assert.strictEqual((await call('POST', `${base}/${analysisId}/flag`, a, { item: 'r1' })).status, 201, 'the third of the day');
    const r = await call('POST', `${base}/${analysisId}/flag`, a, { item: 'r1' });
    assert.strictEqual(r.status, 429); assert.strictEqual(r.data.error, 'too_many');
  });

  await pool.query('DELETE FROM answer_feedback WHERE submitted_by = ANY($1)', [[a, b]]);
  await pool.query('DELETE FROM doc_editor_documents WHERE owner_id = ANY($1)', [[a, b]]).catch(() => {});
  await pool.query('DELETE FROM admins WHERE id = ANY($1)', [[a, b]]);
  server.close();
  await pool.end();
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
