/**
 * cheerio 1.x (audit, package upgrade): a text node's data is decoded text even
 * with decodeEntities off, so code that puts it back as markup must escape it.
 * Escaped text in a document stays text and never turns into tags.
 */
const assert = require('assert');
const { applyCommentRanges } = require('../src/editor/import');
const { layoutCaptions } = require('../src/drafting/doc-layout');
const { cleanHtml } = require('../src/editor/sanitize');
const { sanitizeDocHtml } = require('../src/rag/safe-html');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}
const ID = '11111111-2222-3333-4444-555555555555';
const S = '\u2063JAICS:7\u2063', E = '\u2063JAICE:7\u2063';

(async () => {
  console.log('cheerio escape');
  await test('Word comment ranges: escaped text in the range stays text, the quote is the plain text', async () => {
    const c = { id: ID, wid: '7' };
    const out = applyCommentRanges(`<p>a ${S}&lt;img src=x onerror=alert(1)&gt; &amp; b${E} c</p>`, [c]);
    assert.ok(!/<img/i.test(out), out);
    assert.ok(out.includes(`<span data-comment="${ID}">&lt;img src=x onerror=alert(1)&gt; &amp; b</span>`), out);
    assert.strictEqual(c.quote, '<img src=x onerror=alert(1)> & b');
  });
  await test('Word comment ranges: text with no range is unchanged', async () => {
    assert.strictEqual(applyCommentRanges('<p>x &lt;b&gt; &amp; y</p>', []), '<p>x &lt;b&gt; &amp; y</p>');
  });
  await test('signature layout: a loose text line and a caption keep their escaping', async () => {
    const out = layoutCaptions('&lt;b&gt;bold&lt;/b&gt; &amp; co<p>Direktor:</p><p>(imzo)</p><p>A. Karimov</p>');
    assert.ok(!/<b>/i.test(out), out);
    assert.ok(out.startsWith('&lt;b&gt;bold&lt;/b&gt; &amp; co'), out);
  });
  await test('editor cleaner and document sanitizer: escaped markup stays escaped', async () => {
    const html = '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; Ўзбек</p>';
    for (const out of [cleanHtml(html), sanitizeDocHtml(html)]) {
      assert.ok(!/<script/i.test(out), out);
      assert.ok(out.includes('&lt;script&gt;') && out.includes('Ўзбек'), out);
    }
  });
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
