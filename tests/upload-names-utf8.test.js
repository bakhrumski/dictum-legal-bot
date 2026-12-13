'use strict';

/**
 * File names of uploads (src/utils/upload-multer.js): a Cyrillic or Uzbek
 * name sent by a browser reaches the route as the person wrote it, not as
 * latin1 garbage ("Ð¨Ð°Ñ...").
 *
 *   node tests/upload-names-utf8.test.js
 */

const assert = require('assert');
const http = require('http');
const express = require('express');
const multer = require('../src/utils/upload-multer');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

function post(port, path, parts) {
  const boundary = '----jai' + Date.now();
  const chunks = [];
  for (const p of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${p.field}"; filename="`));
    chunks.push(Buffer.from(p.name, 'utf8')); // what a browser sends
    chunks.push(Buffer.from(`"\r\nContent-Type: text/plain\r\n\r\n`));
    chunks.push(Buffer.from(p.body || 'x'));
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(chunks);
  return new Promise((ok, fail) => {
    const req = http.request({ port, path, method: 'POST', headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length } }, res => {
      let d = ''; res.on('data', c => { d += c; }); res.on('end', () => ok(JSON.parse(d)));
    });
    req.on('error', fail); req.end(body);
  });
}

(async () => {
  const app = express();
  const up = multer({ storage: multer.memoryStorage() });
  app.post('/one', up.single('file'), (req, res) => res.json({ name: req.file.originalname }));
  app.post('/many', up.array('files', 5), (req, res) => res.json({ names: req.files.map(f => f.originalname) }));
  app.post('/fields', up.fields([{ name: 'a' }, { name: 'b' }]), (req, res) => res.json({ a: req.files.a[0].originalname, b: req.files.b[0].originalname }));
  const server = app.listen(0);
  const port = server.address().port;

  await test('single: a Cyrillic name arrives as written', async () => {
    assert.strictEqual((await post(port, '/one', [{ field: 'file', name: 'Шартнома CORE AI_v2.docx' }])).name, 'Шартнома CORE AI_v2.docx');
  });
  await test("single: Uzbek Latin with o' and g' (and an oʻ) arrives as written", async () => {
    assert.strictEqual((await post(port, '/one', [{ field: 'file', name: "Oʻzbekiston buyruq g'alaba.pdf" }])).name, "Oʻzbekiston buyruq g'alaba.pdf");
  });
  await test('array and fields: every file is fixed', async () => {
    assert.deepStrictEqual((await post(port, '/many', [{ field: 'files', name: 'Договор.docx' }, { field: 'files', name: 'plain.txt' }])).names, ['Договор.docx', 'plain.txt']);
    assert.deepStrictEqual(await post(port, '/fields', [{ field: 'a', name: 'Акт.pdf' }, { field: 'b', name: 'Ариза.docx' }]), { a: 'Акт.pdf', b: 'Ариза.docx' });
  });
  server.close();

  await test('utf8Name: ASCII, real Unicode and real latin1 names are left alone', () => {
    assert.strictEqual(multer.utf8Name('report.pdf'), 'report.pdf');
    assert.strictEqual(multer.utf8Name('Договор.docx'), 'Договор.docx'); // already decoded: never decoded twice
    assert.strictEqual(multer.utf8Name('café.pdf'), 'café.pdf'); // latin1 that is not valid UTF-8
    assert.strictEqual(multer.utf8Name(Buffer.from('Ҳужжат.docx', 'utf8').toString('latin1')), 'Ҳужжат.docx');
    assert.strictEqual(multer.utf8Name(undefined), '');
  });
  await test('the statics of multer stay available', () => {
    assert.strictEqual(typeof multer.memoryStorage, 'function');
    assert.strictEqual(typeof multer.diskStorage, 'function');
    assert.strictEqual(typeof multer.MulterError, 'function');
  });
  await test('every upload route uses the UTF-8 multer, not multer itself', () => {
    const fs = require('fs'), path = require('path');
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
    const raw = walk(path.join(__dirname, '..', 'src')).filter(f => f.endsWith('.js') && !f.endsWith('upload-multer.js'))
      .filter(f => /require\(['"]multer['"]\)/u.test(fs.readFileSync(f, 'utf8')));
    assert.deepStrictEqual(raw, []);
  });

  console.log(`\nPassed: ${passed}, failed: ${failed}`);
  process.exit(failed ? 1 : 0);
})();
