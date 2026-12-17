'use strict';

/**
 * Audit 2026-12-14, item 9: the editor's "AI, write the draft" request (POST /api/draft/ai-generate) sends the
 * parties' names as tags and gets the draft back with the names in their places; a "Maxfiy hujjat" request is not
 * sent to DeepSeek, as the editor's other AI services; the switch is on the draft card too (an empty document has
 * no check panel yet). Who gains: a lawyer who drafts a contract for a client - the client's name, the other
 * party's name and the director's name stay on juristAI.
 *
 *   node tests/draft-privacy.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { draftPrivacy, generateDraftHtml } = require('../src/drafting/routes');
const { createWrapper } = require('../src/privacy/redact');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.error(`  ✗ ${name}\n      ${e.stack || e.message}`); failed++; }
}

const REQUEST = 'Ijara shartnomasi. Ijaraga beruvchi — Karimov Aziz Botirovich, ijarachi — Saidova D. "Baraka Savdo" MChJ direktori Valiyev Anvar nomidan kafil. Oyiga 5 mln so‘m.';

(async () => {
  console.log('draft request: names stay here, "Maxfiy hujjat" keeps it off DeepSeek (audit item 9)');

  await test('the model gets tags in place of the parties, the draft comes back with the names', async () => {
    const store = { service: 'web', kind: 'POST /api/draft/ai-generate', shared: {}, userIdOf: () => null };
    const wrap = createWrapper({ current: () => store, env: {} });
    assert.strictEqual(draftPrivacy({}, REQUEST, () => store), true);
    let seen = '';
    const callAI = (messages, options) => wrap(messages, options, async (msgs) => {
      seen = msgs.map(m => m.text).join('\n');
      const user = msgs[msgs.length - 1].text;
      const tags = user.match(/\[(?:TOMON|SHAXS)_\d+\]/gu) || [];
      return { text: `<p>${tags.join(', ')}</p>`, provider: 'stub' };
    });
    const out = await generateDraftHtml({ docType: 'Ijara shartnomasi', details: REQUEST, callAI });
    for (const name of ['Karimov Aziz Botirovich', 'Saidova D.', 'Baraka Savdo', 'Valiyev Anvar']) {
      assert.ok(!seen.includes(name), `the model saw ${name}`);
      assert.ok(out.html.includes(name), `the draft lacks ${name}: ${out.html}`);
    }
    assert.ok(/\[SHAXS_\d+\]/u.test(seen) && /\[TOMON_\d+\]/u.test(seen));
    assert.notStrictEqual(store.shared.noDeepseek, true, 'an ordinary document keeps the person\'s own provider choice');
  });

  await test('the person\'s own words to hide go too, as on the check panel', async () => {
    const store = { shared: {} };
    assert.strictEqual(draftPrivacy({ hide: ['Chilonzor', 'x', 42] }, 'Shartnoma. Manzil: Chilonzor tumani.', () => store), true);
    assert.deepStrictEqual(store.shared.redactTerms.filter(t => t.tag === 'MAXFIY').map(t => t.value), ['Chilonzor', '42']);
  });

  await test('"Maxfiy hujjat": the request is kept off DeepSeek; only true counts', async () => {
    const st = { shared: {} };
    assert.strictEqual(draftPrivacy({ confidential: true }, 'Ariza.', () => st), true);
    assert.strictEqual(st.shared.noDeepseek, true);
    const st2 = { shared: {} };
    draftPrivacy({ confidential: 'true' }, 'Ariza.', () => st2);
    assert.strictEqual(st2.shared.noDeepseek, undefined);
  });

  await test('nothing to hide and no switch: the scope is not touched; something to apply and no scope: nothing is sent', async () => {
    let asked = false;
    assert.strictEqual(draftPrivacy({}, 'Oddiy ariza.', () => { asked = true; return null; }), true);
    assert.strictEqual(asked, false);
    assert.strictEqual(draftPrivacy({ confidential: true }, 'Ariza.', () => null), false);
    assert.strictEqual(draftPrivacy({}, REQUEST, () => ({})), false);
  });

  await test('the route applies it before the model and refuses with the unit returned when it cannot', async () => {
    const src = read('src', 'drafting', 'routes.js');
    const route = src.slice(src.indexOf("app.post('/api/draft/ai-generate'"), src.indexOf('USER-OWNED TEMPLATES'));
    const at = route.indexOf('draftPrivacy(req.body');
    assert.ok(at > 0 && at < route.indexOf('generateDraftHtml('), 'privacy before the call');
    assert.ok(/PRIVACY_UNAVAILABLE[^\n]*quotaRefunded: true/.test(route));
  });

  await test('the editor sends the document\'s switch and its hide list; the switch is on the draft card for the owner', async () => {
    const draft = read('public', 'app', 'editor-draft.js');
    const ed = read('public', 'app', 'editor.js');
    assert.ok(/J\.editorDraft\(v, ed, \{ canWrite: canWrite, conf: CONF,/.test(ed));
    assert.ok(ed.includes('hide: function () { return HIDE.list.slice(0, 20); },'), 'the same list the check panel keeps (audit item 8)');
    assert.ok(draft.includes('if (o.conf && o.conf.on) body.confidential = true;'));
    assert.ok(draft.includes("hide: o.hide ? o.hide() : []"));
    assert.ok(draft.includes('<div class="ed-draft-pv muted"></div>') && draft.includes('function drawPv()'));
    assert.ok(/data-a="conf"' \+ \(c\.on \? ' checked' : ''\) \+ \(c\.owner && !busy \? '' : ' disabled'\)/.test(draft), 'only the owner turns it, not while writing');
    assert.ok(draft.includes('o.conf.subs.push('), 'the line follows the switch from the check panel');
  });

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
})();
