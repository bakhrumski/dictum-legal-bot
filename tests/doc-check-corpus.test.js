'use strict';

/**
 * The free rule check on a set of sample documents of many kinds (tests/fixtures/doc-check-corpus.js; the owner
 * 2026-12-22: the check must be right for any document, not only the one he tried). Each document gives exactly the
 * findings it expects: a correct one none, one with a planted mistake that mistake. Spacing findings are left out
 * (they are never a matter of judgement).
 *
 *   node tests/doc-check-corpus.test.js
 */

const assert = require('assert');
const D = require('../public/js/doc-check.js');
const CORPUS = require('./fixtures/doc-check-corpus.js');

let passed = 0, failed = 0, falseFindings = 0, missed = 0;
for (const d of CORPUS) {
  const got = D.run(d.blocks, d.info).filter(x => x.kind !== 'double_space' && x.kind !== 'space_punct');
  const want = d.expect.map(e => `${e[0]}:${e[1]}`).sort();
  const have = got.map(x => `${x.kind}:${x.block}`).sort();
  falseFindings += have.filter(h => !want.includes(h)).length;
  missed += want.filter(w => !have.includes(w)).length;
  try {
    assert.deepStrictEqual(have, want);
    passed++; console.log('  ✓', d.name);
  } catch (e) {
    failed++; console.log('  ✗', d.name, '\n    expected', want.join(', ') || 'none', '- got', got.map(x => `${x.kind}:${x.block} «${x.found}»`).join(', ') || 'none');
  }
}
console.log(`\n${CORPUS.length} documents: ${falseFindings} false findings, ${missed} missed`);
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
