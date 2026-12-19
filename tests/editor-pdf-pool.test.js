/**
 * PDF builds run in a worker thread (src/editor/pdf-pool.js, 2026-12-14 audit item 10):
 * the server keeps answering other requests while a long document is laid out.
 *
 *   node tests/editor-pdf-pool.test.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const { createPool } = require('../src/editor/pdf-pool');
const { htmlToPdf } = require('../src/editor/pdf');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

// a long contract: about 60 pages of numbered clauses with a table
function longDoc() {
  const parts = ['<h1>OLDI-SOTDI SHARTNOMASI</h1>'];
  for (let i = 1; i <= 600; i++) parts.push(`<p><strong>${i}.</strong> Sotuvchi tovarni o'z vaqtida, sifatli va to'liq hajmda topshirish majburiyatini oladi; Покупатель принимает товар и оплачивает его в срок, указанный в настоящем договоре.</p>`);
  parts.push('<table><tr><td>Tomon</td><td>Rekvizitlar</td></tr><tr><td>Sotuvchi</td><td>—</td></tr></table>');
  return parts.join('');
}

/** The longest stall of this thread's event loop while fn runs, in ms. */
async function maxStall(fn) {
  let last = Date.now(), worst = 0;
  const t = setInterval(() => { const now = Date.now(); worst = Math.max(worst, now - last); last = now; }, 5);
  try { await fn(); } finally { clearInterval(t); }
  return worst;
}

(async () => {
  console.log('document editor: PDF builds off the main thread');
  const html = longDoc();

  await test('a long document comes out as the same PDF as before (pages, text drawn)', async () => {
    const pool = createPool();
    try {
      const a = await pool.build(html, { title: 'Shartnoma', pageNumbers: true, lang: 'uz' });
      const b = await htmlToPdf(html, { title: 'Shartnoma', pageNumbers: true, lang: 'uz' });
      assert.ok(Buffer.isBuffer(a) && a.slice(0, 5).toString() === '%PDF-', 'a PDF file');
      const [pa, pb] = [await PDFDocument.load(a), await PDFDocument.load(b)];
      assert.ok(pa.getPageCount() > 5, `long: ${pa.getPageCount()} pages`);
      assert.strictEqual(pa.getPageCount(), pb.getPageCount());
      assert.strictEqual(pa.getTitle(), 'Shartnoma');
    } finally { await pool.close(); }
  });

  await test('while it is laid out, this thread keeps answering (no stall of a second)', async () => {
    const pool = createPool();
    try {
      await pool.build('<p>a</p>'); // the worker is up
      const inThread = await maxStall(() => htmlToPdf(html, { pageNumbers: true }));
      const inWorker = await maxStall(() => pool.build(html, { pageNumbers: true }));
      console.log(`      longest stall: ${inThread} ms in this thread, ${inWorker} ms with the worker`);
      assert.ok(inThread > 150, 'the old way does stall (the test document is long enough)');
      assert.ok(inWorker < 100, `the worker keeps the loop free (${inWorker} ms)`);
    } finally { await pool.close(); }
  });

  await test('builds queued together all come back, each with its own document', async () => {
    const pool = createPool();
    try {
      const outs = await Promise.all(['Bir', 'Ikki', 'Uch'].map(t => pool.build(`<p>${t}</p>`, { title: t })));
      const titles = await Promise.all(outs.map(async b => (await PDFDocument.load(b)).getTitle()));
      assert.deepStrictEqual(titles, ['Bir', 'Ikki', 'Uch']);
      assert.strictEqual(pool.size, 0);
    } finally { await pool.close(); }
  });

  await test('a stuck build ends with PDF_TIMEOUT and the next build gets a new worker', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfpool-'));
    const hang = path.join(dir, 'hang.js');
    fs.writeFileSync(hang, "require('worker_threads').parentPort.on('message', () => { for (;;) {} });");
    const stuck = createPool({ timeoutMs: 300, file: hang });
    await assert.rejects(stuck.build('<p>a</p>'), e => e.code === 'PDF_TIMEOUT');
    assert.strictEqual(stuck.size, 0);
    await stuck.close();
    const pool = createPool({ timeoutMs: 300, file: hang });
    await assert.rejects(pool.build('<p>a</p>'), e => e.code === 'PDF_TIMEOUT');
    await assert.rejects(pool.build('<p>b</p>'), e => e.code === 'PDF_TIMEOUT', 'a fresh worker is started (and also times out here)');
    await pool.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await test('a worker that crashes fails its build with PDF_FAILED, not a hang', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdfpool-'));
    const crash = path.join(dir, 'crash.js');
    fs.writeFileSync(crash, "require('worker_threads').parentPort.on('message', () => process.exit(3));");
    const pool = createPool({ timeoutMs: 5000, file: crash });
    await assert.rejects(pool.build('<p>a</p>'), e => e.code === 'PDF_FAILED');
    await pool.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
