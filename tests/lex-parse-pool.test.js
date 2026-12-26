/**
 * Large lex.uz pages are read in a worker thread (src/rag/lex-parse-pool.js,
 * 2026-12-19): reading a 2-4 MB code page in the server's own thread blocked
 * it past Render's 5 s health check and the site restarted.
 *
 *   node tests/lex-parse-pool.test.js
 */
const assert = require('assert');
const path = require('path');
const { createPool, useWorker } = require('../src/rag/lex-parse-pool');
const { parseLexHtml } = require('../src/rag/fetch-lex');
const { parseChanges } = require('../src/citator/changes');
const store = require('../src/citator/store');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

// a lex.uz code page of about `kb` KB with the real page's structure
function codePage(kb) {
  const parts = [`<html><body><div class="header"><span>Hujjat</span></div><div id="divCont">
<div class="ACT_TITLE lx_elem"><div class="lx_elem2"></div><a id="1">Oʻzbekiston Respublikasining Mehnat kodeksi</a></div>
<div class="PUBLICATION_ORIGIN">(Qonunchilik maʼlumotlari milliy bazasi, 29.10.2022-y., 02/22/798/0972-son; 15.10.2026-y., 03/26/1180/0901-son)</div>\n`];
  let size = parts[0].length;
  for (let n = 1; size < kb * 1024; n++) {
    const a = `<div class="TEXT_HEADER_DEFAULT lx_elem"><div class="lx_elem2"><span>t</span></div><a id="h${n}">${n}-bob. Umumiy qoidalar</a></div>
<div class="CLAUSE_DEFAULT lx_elem"><div class="lx_elem2"><span>t</span></div><a id="c${n}"><span class="clausePrfx">${n}-modda.</span> <span class="clauseSuff">Intizomiy javobgarlik</span></a></div>
<div class="ACT_TEXT lx_elem"><div class="lx_elem2"><span>t</span></div><a id="t${n}">Ish beruvchi xodimga nisbatan intizomiy jazo qoʻllashdan oldin undan yozma tushuntirish talab qiladi.</a></div>
<div class="CHANGES_ORIGINS lx_no_select"><div>(${n}-modda OʻRQ-1180-sonli Qonuni tahririda — Qonunchilik maʼlumotlari milliy bazasi, 15.10.2026-y., 03/26/1180/0901-son)</div></div>\n`;
    parts.push(a); size += a.length;
  }
  parts.push('</div></body></html>');
  return parts.join('');
}

const quiet = { warn: () => {} };
const fixture = name => path.join(__dirname, 'fixtures', 'lex-parse', name);

(async () => {
  console.log('lex.uz: large pages read off the main thread');
  const big = codePage(600);
  const url = 'https://lex.uz/docs/6257288';
  const realLog = console.log;
  console.log = (...a) => { if (!String(a[0]).startsWith('[FETCH-LEX]')) realLog(...a); };

  await test('the worker reads a page exactly as this thread does, change notes included', async () => {
    const pool = createPool({ log: quiet, maxRssMb: () => 0 });
    try {
      const out = await pool.parse(big, url, { changes: true });
      assert.deepStrictEqual(out.parsed, parseLexHtml(big, url));
      assert.deepStrictEqual(out.changes, parseChanges(big));
      assert.ok(out.parsed.body.length > 10000);
    } finally { await pool.close(); }
  });

  await test('the server keeps answering while a large page is read', async () => {
    const page = codePage(2500);
    const pool = createPool({ log: quiet, maxRssMb: () => 0 });
    try {
      await pool.parse(codePage(250), url); // the worker is started and warm
      let last = Date.now(), worst = 0;
      const t = setInterval(() => { const now = Date.now(); worst = Math.max(worst, now - last); last = now; }, 5);
      const started = Date.now();
      await pool.parse(page, url);
      const took = Date.now() - started;
      clearInterval(t);
      // the read takes hundreds of ms; this thread never stops for more than a fraction of it
      assert.ok(worst < Math.max(150, took / 3), `longest stall ${worst} ms of a ${took} ms read`);
    } finally { await pool.close(); }
  });

  await test('pages wait their turn and all come back, in any number', async () => {
    const pool = createPool({ log: quiet, maxRssMb: () => 0 });
    try {
      const pages = [codePage(220), codePage(300), codePage(260)];
      const out = await Promise.all(pages.map((p, i) => pool.parse(p, `${url}?${i}`)));
      out.forEach((o, i) => assert.deepStrictEqual(o.parsed, parseLexHtml(pages[i], `${url}?${i}`)));
    } finally { await pool.close(); }
  });

  await test('a page still being read after the time limit fails; the next page starts a new worker', async () => {
    let n = 0;
    const pool = createPool({ log: quiet, maxRssMb: () => 0, timeout: () => 200, file: fixture('silent-worker.js') });
    await assert.rejects(pool.parse(big, url), e => e.code === 'LEX_PARSE_TIMEOUT');
    await pool.close();
    const good = createPool({ log: quiet, maxRssMb: () => 0 });
    try { n = (await good.parse(big, url)).parsed.body.length; } finally { await good.close(); }
    assert.ok(n > 0);
  });

  await test('the pages queued behind a stuck page still get their own time', async () => {
    const pool = createPool({ log: quiet, maxRssMb: () => 0, timeout: () => 150, file: fixture('silent-worker.js') });
    const started = Date.now();
    const results = await Promise.allSettled([pool.parse(big, url), pool.parse(big, url)]);
    await pool.close();
    assert.ok(results.every(r => r.status === 'rejected' && r.reason.code === 'LEX_PARSE_TIMEOUT'));
    assert.ok(Date.now() - started >= 280, 'the second page was timed from when it was sent, not from when it was queued');
  });

  await test('a worker that leaves fails its page instead of hanging', async () => {
    const pool = createPool({ log: quiet, maxRssMb: () => 0, file: fixture('exit-worker.js') });
    await assert.rejects(pool.parse(big, url), e => e.code === 'LEX_PARSE_FAILED');
    await pool.close();
  });

  await test('a page whose request was cancelled while waiting is not read', async () => {
    const pool = createPool({ log: quiet, maxRssMb: () => 0, timeout: () => 300, file: fixture('silent-worker.js') });
    const first = pool.parse(big, url).catch(e => e);
    const ctl = new AbortController();
    const second = pool.parse(big, url, { signal: ctl.signal });
    assert.strictEqual(pool.waiting, 2);
    ctl.abort();
    await assert.rejects(second, e => e.name === 'AbortError');
    assert.strictEqual(pool.waiting, 1);
    const pre = new AbortController(); pre.abort();
    await assert.rejects(pool.parse(big, url, { signal: pre.signal }), e => e.name === 'AbortError');
    await first;
    await pool.close();
  });

  await test('the link anchors of a cited act are built in the worker exactly as here (article, part, band)', async () => {
    const { buildAnchorIndexFromHtml } = require('../src/rag/lex-anchor-resolver');
    const rows = ['<div class="ACT_TITLE"><a id="6000000">Mehnat kodeksi</a></div><div id="divCont">'];
    for (let n = 1; n <= 400; n++) {
      rows.push(`<div class="lx_elem CLAUSE_DEFAULT"><a id="${7000000 + n * 10}">${n}-modda. Ish haqi</a></div>`,
        `<div class="lx_elem ACT_TEXT"><a id="${7000000 + n * 10 + 1}">Birinchi qism.</a></div>`,
        `<div class="lx_elem ACT_TEXT"><a id="${7000000 + n * 10 + 2}">Ikkinchi qism.</a></div>`,
        `<div class="ACT_TEXT lx_elem"><div id="-${8000000 + n}">${n}. Band matni.</div></div>`);
    }
    rows.push('</div>');
    const html = rows.join('\n');
    const here = buildAnchorIndexFromHtml(html, url);
    assert.ok(Object.keys(here).length > 800 && here['253'] === '7002530' && here['253:2'] === '7002532' && here['band:7'] === '-8000007');
    const pool = createPool({ log: quiet, maxRssMb: () => 0 });
    try {
      const got = await pool.anchors(html, url);
      assert.strictEqual(Object.getPrototypeOf(got), null, 'the same kind of object as the resolver builds');
      assert.deepStrictEqual({ ...got }, { ...here });
    } finally { await pool.close(); }
    const src = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'rag', 'lex-anchor-resolver.js'), 'utf8');
    assert.ok(/pool\.useWorker\(html\)\) return pool\.lexParsePool\(\)\.anchors\(html, url/.test(src));
    assert.ok(/httpGet\(url, 5, controller\.signal, maxBytes\)/.test(src), 'the anchor page is bounded like any act page');
  });

  await test('memory: above LEX_PARSE_MAX_RSS_MB the idle worker is ended first; a page is not read only if that is not enough', async () => {
    let rss = 200;
    const warned = [];
    const pool = createPool({ log: { warn: (m) => warned.push(m) }, maxRssMb: () => 280, rssMb: () => rss });
    try {
      assert.ok((await pool.parse(big, url)).parsed.body.length > 0);
      rss = 400; // the server itself is above the limit
      await assert.rejects(pool.parse(big, url), e => e.code === 'LEX_PARSE_MEMORY');
      assert.ok(warned.some(w => /not read, memory 400 MB > 280 MB/.test(w)));
      // the worker's own heap was the excess: ending it brings the server back under the limit
      rss = 400;
      const p = pool.parse(big, url);
      setTimeout(() => { rss = 220; }, 50);
      assert.ok((await p).parsed.body.length > 0);
    } finally { await pool.close(); }
    process.env.LEX_PARSE_MAX_RSS_MB = 'off';
    const off = createPool({ log: quiet, rssMb: () => 5000 });
    try { assert.ok((await off.parse(big, url)).parsed); } finally { await off.close(); delete process.env.LEX_PARSE_MAX_RSS_MB; }
  });

  await test('only pages of LEX_PARSE_WORKER_MIN_KB (200) or more go to the worker; LEX_PARSE_WORKER=off keeps all here', () => {
    assert.strictEqual(useWorker('x'.repeat(150 * 1024)), false);
    assert.strictEqual(useWorker('x'.repeat(210 * 1024)), true);
    process.env.LEX_PARSE_WORKER_MIN_KB = '100';
    assert.strictEqual(useWorker('x'.repeat(150 * 1024)), true);
    delete process.env.LEX_PARSE_WORKER_MIN_KB;
    process.env.LEX_PARSE_WORKER = 'off';
    assert.strictEqual(useWorker('x'.repeat(5000 * 1024)), false);
    delete process.env.LEX_PARSE_WORKER;
  });

  await test('the citator uses the change notes read in the worker and reads the page itself otherwise', () => {
    const parsed = parseLexHtml(big, url);
    const own = store.rowOf(url, big, parsed);
    const pre = store.rowOf(url, big, parsed, { changes: parseChanges(big) });
    assert.deepStrictEqual(pre, own);
    const fake = { lastChange: '2030-01-01', published: null, changes: 1, units: {}, unreadNotes: 0 };
    assert.strictEqual(store.rowOf(url, big, parsed, { changes: fake }).last_change, '2030-01-01');
  });

  await test('fetch-lex reads a large page in the worker and hands the observer its change notes', () => {
    const src = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'rag', 'fetch-lex.js'), 'utf8');
    assert.ok(/const \{ parsed, changes \} = await readPage\(html, url, signal\)/.test(src));
    assert.ok(/await readPage\(currentHtml, currentUrl, signal\)/.test(src));
    assert.ok(!/=\s*parseLexHtml\(html, url\);\s*\n\s*observePage/.test(src), 'no large page is read in this thread any more');
  });

  console.log = realLog;
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
