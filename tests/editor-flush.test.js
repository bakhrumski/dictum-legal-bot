'use strict';

/**
 * Audit #20: a paid check started while an autosave is under way used to run
 * on the text before it - flush() returned at once when a save was in flight,
 * and what was typed meanwhile was not saved. The editor's own save / flush
 * code (public/app/editor.js) is run here with a fake network.
 *
 *   node tests/editor-flush.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'app', 'editor.js'), 'utf8');
const from = src.indexOf('    function schedule()');
const to = src.indexOf('    var beforeUnload');
assert.ok(from > 0 && to > from, 'the save code is where it was');
const code = src.slice(from, to);

function harness() {
  const puts = [];
  const sandbox = {
    setTimeout: (fn, ms) => ({ fn, ms }), clearTimeout: () => {},
    J: { api: (url, o) => new Promise((ok) => puts.push({ body: o.body, ok })), toast() {}, errMsg() { return ''; }, viewEditor() {} },
    $: () => ({ hidden: true, innerHTML: '' }), esc: (x) => x, s: (x) => x,
    ed: { html: '<p>a</p>', getHTML() { return this.html; } },
    titleIn: { value: 'T' }, id: 'd1', live: false, rev: 1, dirty: false, saving: false, stopped: false, timer: null, titleDirty: false,
    st: {}, statuses: [],
  };
  vm.createContext(sandbox);
  vm.runInContext(`function status(k) { statuses.push(k); }\n${code}\nthis.api = { save: save, flush: flush, set: function (k, v) { eval(k + ' = v'); }, get: function (k) { return eval(k); } };`, sandbox);
  return { puts, api: sandbox.api, ed: sandbox.ed };
}
const tick = () => new Promise((r) => setImmediate(r));

(async () => {
  console.log('editor flush (audit #20)');

  await test('a check pressed during an autosave waits for it, then saves what was typed meanwhile', async () => {
    const { puts, api, ed } = harness();
    api.set('dirty', true);
    const auto = api.save();               // the autosave: in flight with "a"
    await tick();
    assert.strictEqual(puts.length, 1);
    assert.strictEqual(puts[0].body.html, '<p>a</p>');
    ed.html = '<p>ab</p>'; api.set('dirty', true); // typed during the save
    let flushed = false;
    const f = api.flush().then(() => { flushed = true; });
    await tick();
    assert.strictEqual(puts.length, 1, 'no second save before the first answers (revision order)');
    assert.strictEqual(flushed, false, 'the check does not start yet');
    puts[0].ok({ ok: true, data: { revision: 2 } });
    await auto; await tick(); await tick();
    assert.strictEqual(puts.length, 2, 'what was typed meanwhile is saved');
    assert.strictEqual(puts[1].body.html, '<p>ab</p>');
    assert.strictEqual(puts[1].body.revision, 2, 'on the revision the first save returned');
    assert.strictEqual(flushed, false);
    puts[1].ok({ ok: true, data: { revision: 3 } });
    await f;
    assert.strictEqual(flushed, true);
    assert.strictEqual(api.get('dirty'), false);
  });

  await test('nothing to save: flush resolves at once and sends nothing', async () => {
    const { puts, api } = harness();
    await api.flush();
    assert.strictEqual(puts.length, 0);
  });

  await test('two saves asked at once share one request', async () => {
    const { puts, api } = harness();
    api.set('dirty', true);
    const a = api.save(), b = api.save();
    assert.strictEqual(a, b);
    await tick();
    assert.strictEqual(puts.length, 1);
    puts[0].ok({ ok: true, data: { revision: 2 } });
    await a;
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})();
