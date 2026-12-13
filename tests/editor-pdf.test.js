'use strict';

/**
 * M2: the editor's "Yuklab olish -> PDF" is a real file made on the server (src/editor/pdf.js),
 * not the browser's print dialog. Who gains: a lawyer on a phone or any browser gets the same
 * A4 file with selectable Uzbek (Latin and Cyrillic) and Russian text, tables and page numbers.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const { PDFDocument } = require('pdf-lib');
const { htmlToPdf, PDF_MIME, _test } = require('../src/editor/pdf');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (error) {
    console.error(`  ✗ ${name}\n      ${error.stack || error.message}`);
    failed++;
  }
}
const textOf = async buf => (await pdfParse(buf)).text.replace(/\s+/gu, ' ');

(async () => {
  console.log('\neditor — real PDF export\n');

  await test('a PDF with title, A4 pages and the document text, Uzbek letters included', async () => {
    const html = '<h1 style="text-align: center">IJARA SHARTNOMASI № 12</h1><p>Oʻzbekiston Respublikasi «Fuqarolik kodeksi». Ўзбекистон Қонуни ғ ҳ ў қ. Мулкдор обязуется.</p>';
    const buf = await htmlToPdf(html, { title: 'Ijara shartnomasi', lang: 'uz' });
    assert.strictEqual(buf.slice(0, 5).toString(), '%PDF-');
    const doc = await PDFDocument.load(buf);
    assert.strictEqual(doc.getTitle(), 'Ijara shartnomasi');
    const page = doc.getPage(0).getSize();
    assert.ok(Math.abs(page.width - 595.28) < 0.5 && Math.abs(page.height - 841.89) < 0.5, 'A4');
    const t = await textOf(buf);
    // the PDF reader folds "№" into "No"
    for (const w of ['IJARA SHARTNOMASI', ' 12', 'Oʻzbekiston', '«Fuqarolik kodeksi»', 'Ўзбекистон', 'ғ ҳ ў қ', 'Мулкдор']) assert.ok(t.includes(w), `missing: ${w}`);
  });

  await test('page breaks, long text and page numbers', async () => {
    const para = '<p style="text-align: justify">' + 'Ijarachi ijara haqini har oyning 10-sanasigacha toʻlaydi. '.repeat(12) + '</p>';
    const html = '<p>Birinchi sahifa</p><hr data-page-break><p>Ikkinchi sahifa</p>' + para.repeat(12);
    const buf = await htmlToPdf(html, { title: 'T' });
    const doc = await PDFDocument.load(buf);
    assert.ok(doc.getPageCount() >= 3, `pages: ${doc.getPageCount()}`);
    const pages = [];
    await pdfParse(buf, { pagerender: async p => { const c = await p.getTextContent(); const s = c.items.map(i => i.str).join(' '); pages.push(s); return s; } });
    assert.ok(pages[0].includes('Birinchi sahifa') && !pages[0].includes('Ikkinchi'), 'the break starts a new page');
    assert.ok(pages[1].startsWith('Ikkinchi sahifa'), 'page 2 opens with the text after the break');
    pages.forEach((p, k) => assert.ok(new RegExp(`(^|\\s)${k + 1}\\s*$`, 'u').test(p.trim()), `page number ${k + 1}`));
  });

  await test('tables keep every cell, and a long table repeats its heading row', async () => {
    const rows = Array.from({ length: 60 }, (_, i) => `<tr><td><p>${i + 1}</p></td><td><p>Mahsulot ${i + 1}</p></td></tr>`).join('');
    const html = `<table><thead><tr><th>Raqam</th><th>Nomi</th></tr></thead><tbody>${rows}<tr><td colspan="2"><p>Jami</p></td></tr></tbody></table>`;
    const buf = await htmlToPdf(html, {});
    const t = await textOf(buf);
    for (const w of ['Mahsulot 1 ', 'Mahsulot 60', 'Jami']) assert.ok(t.includes(w), `missing: ${w}`);
    const doc = await PDFDocument.load(buf);
    assert.ok(doc.getPageCount() >= 2);
    assert.ok((t.match(/Raqam/gu) || []).length >= doc.getPageCount(), 'heading on every page');
  });

  await test('lists, quotes, styles and serif text do not lose words', async () => {
    const html = '<ul><li><p>Birinchi</p></li><li><p>Ikkinchi</p><ul><li><p>Ichki</p></li></ul></li></ul><ol start="3"><li><p>Uchinchi</p></li></ol>'
      + '<blockquote><p>Iqtibos matni</p></blockquote><p><strong>Qalin</strong> <em>qiya</em> <u>chizilgan</u> <s>oʻchirilgan</s> x<sup>2</sup> <a href="https://lex.uz">lex.uz</a> <span style="font-family: Times New Roman; color: #c00000">Times</span></p>';
    const t = await textOf(await htmlToPdf(html, {}));
    assert.ok(/•\s?Birinchi/u.test(t) && /3\.\s?Uchinchi/u.test(t), 'list markers');
    for (const w of ['Ikkinchi', 'Ichki', 'Iqtibos matni', 'Qalin qiya chizilgan oʻchirilgan', 'lex.uz', 'Times']) assert.ok(t.includes(w), `missing: ${w}`);
  });

  await test('an empty document, scripts and characters without a glyph are safe', async () => {
    const empty = await htmlToPdf('', {});
    assert.strictEqual((await PDFDocument.load(empty)).getPageCount(), 1);
    const t = await textOf(await htmlToPdf('<script>alert(1)</script><img src=x onerror=alert(1)><p>Narx 100 🙂</p>', {}));
    assert.ok(!/alert/u.test(t), 'no script text');
    assert.ok(t.includes('Narx 100 ?'), 'a missing glyph is shown as ?');
  });

  await test('a word longer than the line is cut, not lost', async () => {
    const long = 'a'.repeat(400);
    const t = (await textOf(await htmlToPdf(`<p>${long}</p>`, {}))).replace(/\s/gu, '');
    assert.ok(t.includes(long));
  });

  await test('a table row taller than a page continues on the next page', async () => {
    const tall = '<p>' + 'Uzun katak matni. '.repeat(400) + '</p>';
    const buf = await htmlToPdf(`<table><tr><td><p>A</p></td><td>${tall}</td></tr></table><p>Oxiri</p>`, {});
    const doc = await PDFDocument.load(buf);
    assert.ok(doc.getPageCount() >= 3, `pages: ${doc.getPageCount()}`);
    const t = await textOf(buf);
    assert.strictEqual((t.match(/matni\./gu) || []).length, 400, 'every line of the tall cell is printed');
    assert.ok(t.includes('Oxiri'));
  });

  await test('markers and font families', async () => {
    assert.strictEqual(_test.markerText({ ordered: true }, 4, 0), '4.');
    assert.strictEqual(_test.markerText({ ordered: true, type: 'a' }, 28, 0), 'ab.');
    assert.strictEqual(_test.markerText({ ordered: true, type: 'I' }, 14, 0), 'XIV.');
    assert.strictEqual(_test.markerText({ ordered: false }, 1, 1), '◦');
    assert.strictEqual(_test.familyOf("'Times New Roman', serif"), 'serif');
    assert.strictEqual(_test.familyOf('Arial, sans-serif'), 'sans');
    assert.strictEqual(PDF_MIME, 'application/pdf');
  });

  await test('the route and the editor button are wired', async () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'editor', 'routes.js'), 'utf8');
    assert.ok(/app\.get\('\/api\/editor\/docs\/:id\/export\.pdf', requireAuth/u.test(routes));
    const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor.js'), 'utf8');
    assert.ok(page.includes("'/export.pdf'"), 'the PDF item downloads the file');
    assert.ok(/G\.print\(\)/u.test(page), 'the print dialog stays as the fallback');
    const lic = path.join(__dirname, '..', 'assets', 'fonts', 'liberation', 'LICENSE.txt');
    assert.ok(/SIL OPEN FONT LICENSE/iu.test(fs.readFileSync(lic, 'utf8')), 'font licence ships with the fonts');
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
