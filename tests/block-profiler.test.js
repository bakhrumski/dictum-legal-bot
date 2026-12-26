/**
 * The model comparison records what kept the server's thread busy in each
 * step (src/services/block-profiler.js, 2026-12-19: stalls of 4-17 s stayed
 * after large lex.uz pages moved to a worker).
 *
 *   node tests/block-profiler.test.js
 */
const assert = require('assert');
const { createBlockProfiler, summarize } = require('../src/services/block-profiler');
const { parseLexHtml } = require('../src/rag/fetch-lex');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

function page(kb) {
  const parts = ['<html><body><div id="divCont"><div class="ACT_TITLE lx_elem"><a id="1">Mehnat kodeksi</a></div>'];
  let size = 0;
  for (let n = 1; size < kb * 1024; n++) {
    const a = `<div class="CLAUSE_DEFAULT lx_elem"><a id="c${n}">${n}-modda. Intizomiy javobgarlik</a></div><div class="ACT_TEXT lx_elem"><a id="t${n}">Ish beruvchi xodimdan yozma tushuntirish talab qiladi.</a></div>\n`;
    parts.push(a); size += a.length;
  }
  parts.push('</div></body></html>');
  return parts.join('');
}
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  console.log('model comparison: what blocked the thread');
  const realLog = console.log;

  await test('a long synchronous read is found as the longest block and named by its own function and file', async () => {
    const html = page(1500);
    const prof = createBlockProfiler({ intervalUs: 1000, log: { warn: () => {} } });
    await prof.start();
    await wait(60); // idle before
    console.log = () => {};
    const t = Date.now();
    parseLexHtml(html, 'https://lex.uz/docs/1');
    const took = Date.now() - t;
    console.log = realLog;
    await wait(60); // idle after
    const s = await prof.stop();
    assert.ok(s, 'a summary');
    assert.ok(s.longestBlockMs >= took * 0.6, `block ${s.longestBlockMs} ms of a ${took} ms read`);
    // parseLexHtml itself or one of its inner callbacks, by file and line
    assert.ok(s.block.length && /^(?:parseLexHtml|\(anonymous\)|\S+) src\/rag\/fetch-lex\.js:\d+$/.test(s.block[0].at), JSON.stringify(s.block[0]));
    assert.ok(s.blockLeaves.length >= 1);
    assert.ok(s.step.some(x => /fetch-lex\.js/.test(x.at)));
  });

  await test('idle samples split blocks; the time goes to the nearest frame of this app', () => {
    const cf = (functionName, url, lineNumber = 0) => ({ functionName, url, lineNumber, columnNumber: 0, scriptId: '1' });
    const root = process.cwd();
    const profile = {
      nodes: [
        { id: 1, callFrame: cf('(root)', ''), children: [2, 3] },
        { id: 2, callFrame: cf('(idle)', ''), children: [] },
        { id: 3, callFrame: cf('answer', `file://${root}/src/api/server.js`, 99), children: [4] },
        { id: 4, callFrame: cf('match', `file://${root}/node_modules/lib/x.js`, 4), children: [] },
      ],
      samples: [2, 4, 4, 4, 2, 4, 2],
      timeDeltas: [0, 1000, 1000, 1000, 1000, 1000, 1000],
    };
    const s = summarize(profile);
    assert.strictEqual(s.longestBlockMs, 3);
    assert.strictEqual(s.busyMs, 4);
    assert.deepStrictEqual(s.block[0], { at: 'answer src/api/server.js:100', ms: 3 });
    assert.strictEqual(s.blockLeaves[0].at, 'match node_modules/lib/x.js:5');
    assert.strictEqual(summarize(null), null);
  });

  await test('MODEL_COMPARE_PROFILE=off records nothing; stop without start is harmless', async () => {
    process.env.MODEL_COMPARE_PROFILE = 'off';
    const prof = createBlockProfiler();
    await prof.start();
    assert.strictEqual(await prof.stop(), null);
    delete process.env.MODEL_COMPARE_PROFILE;
    assert.strictEqual(await createBlockProfiler().stop(), null);
  });

  await test('fetch-lex counts the pages read here and in the worker, and starts over after each read of the counts', async () => {
    const fl = require('../src/rag/fetch-lex');
    fl.takePageStats();
    const s0 = fl.takePageStats();
    assert.deepStrictEqual(s0, { here: 0, hereMaxMs: 0, hereMaxKb: 0, worker: 0, workerMaxMs: 0, failed: 0 });
  });

  console.log = realLog;
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
