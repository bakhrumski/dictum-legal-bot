/* S4 page view (the owner 2026-12-22: "Word fayli kabi sahifalarni ajratib turuvchi joy yo'q. A4 formatda 4ta
   tarafdan matngacha joy bo'lishi kerak"): separate A4 sheets with margins on all sides. The space between sheets
   is a decoration in the text; where it goes is planned from measured blocks (public/app/editor-pages.js). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (...p) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const P = require('../public/app/editor-pages.js');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n      ' + e.message); } }

const G = P.GEOM; // H 1123, T 94, B 94, G 20 -> sheet 1 text 94..1029, sheet 2 text 1237..2172
const Z1 = G.H + G.G + G.T, BAND = G.B + G.G + G.T;

/* a fake page: boxes and lines by position, in px from the sheet's top, as if measured without sheets */
function M(boxes, lines) {
  const m = {
    box: n => boxes[n.pos] || null,
    lines: n => lines[n.pos] || [],
    bottom: n => {
      if (n.k !== 'seq' && n.k !== 'row') { const b = m.box(n); return b ? b.bottom : null; }
      let best = null; for (let i = n.kids.length - 1; i >= 0; i--) { const v = m.bottom(n.kids[i]); if (v != null && (best == null || v > best)) best = v; if (n.k === 'seq' && best != null) break; }
      return best;
    },
  };
  return m;
}
const t = (pos, anchor, h) => ({ k: 't', pos, anchor: anchor == null ? pos : anchor, h: !!h });
const seq = (kids, pos = -1) => ({ k: 'seq', pos, anchor: pos < 0 ? 0 : pos, kids });
function lineSet(top, n, startPos, step = 10, lh = 24) { const out = []; for (let i = 0; i < n; i++) out.push({ top: top + i * lh, bottom: top + (i + 1) * lh, pos: i === 0 ? -1 : startPos + i * step }); return out; }

test('a short document: one sheet, no space added', () => {
  const r = P.plan(seq([t(0), t(20)]), G, M({ 0: { top: 94, bottom: 118 }, 20: { top: 126, bottom: 150 } }, {}));
  assert.deepStrictEqual(r.gaps, []); assert.strictEqual(r.pages, 1);
});

test('a paragraph that crosses the bottom margin is split at the crossing line, which starts sheet 2', () => {
  const ls = lineSet(900, 8, 100); // lines 900..1092; the 6th (1020..1044) crosses 1029
  const r = P.plan(seq([t(99)]), G, M({ 99: { top: 900, bottom: 1092 } }, { 99: ls }));
  assert.strictEqual(r.gaps.length, 1);
  assert.deepStrictEqual(r.gaps[0], { pos: 150, kind: 'line', h: Z1 - 1020, band: BAND, bottom: G.B, gap: G.G });
  assert.strictEqual(r.pages, 2);
});

test('when the first line crosses, the space goes before the whole block', () => {
  const r = P.plan(seq([t(0), t(40)]), G, M({ 0: { top: 94, bottom: 1000 }, 40: { top: 1010, bottom: 1058 } }, { 40: lineSet(1010, 2, 41) }));
  assert.strictEqual(r.gaps.length, 1);
  assert.strictEqual(r.gaps[0].pos, 40); assert.strictEqual(r.gaps[0].kind, 'block'); assert.strictEqual(r.gaps[0].h, Z1 - 1010);
});

test('a list item moved to the next sheet takes its number with it (space before the item, not inside it)', () => {
  const tree = seq([t(0), { k: 'seq', pos: 40, anchor: 40, kids: [{ k: 'seq', pos: 41, anchor: 40, kids: [t(42, 40)] }] }]);
  const r = P.plan(tree, G, M({ 0: { top: 94, bottom: 1000 }, 42: { top: 1010, bottom: 1034 } }, { 42: lineSet(1010, 1, 43) }));
  assert.strictEqual(r.gaps[0].pos, 40);
});

test('a heading at the foot of a sheet moves with the paragraph after it', () => {
  const tree = seq([t(0), t(30, 30, true), t(50)]);
  const r = P.plan(tree, G, M({ 0: { top: 94, bottom: 960 }, 30: { top: 975, bottom: 1003 }, 50: { top: 1011, bottom: 1059 } }, { 50: lineSet(1011, 2, 51) }));
  assert.strictEqual(r.gaps.length, 1);
  assert.strictEqual(r.gaps[0].pos, 30, 'space before the heading'); assert.strictEqual(r.gaps[0].h, Z1 - 975);
});

test('later sheets count the space already added above them', () => {
  // block A ends sheet 1 (moved by 217), block B sits naturally at 1900..2100 -> 2117..2317, crossing 2172
  const r = P.plan(seq([t(0), t(10), t(60)]), G, M(
    { 0: { top: 94, bottom: 1000 }, 10: { top: 1020, bottom: 1044 }, 60: { top: 1900, bottom: 2100 } },
    { 10: lineSet(1020, 1, 11), 60: lineSet(1900, 8, 61, 10, 25) }));
  assert.strictEqual(r.gaps.length, 2);
  const S = Z1 - 1020, z2 = 2 * (G.H + G.G) + G.T; // line i of B: 1900 + 25i + S; crosses 2172 at i = 2
  assert.strictEqual(r.gaps[1].pos, 61 + 2 * 10); assert.strictEqual(r.gaps[1].h, Math.round(z2 - (1950 + S)));
  assert.strictEqual(r.pages, 3);
});

test('a two-column table (Uzbek | Russian): each cell is split at its own crossing line; the row grows by the taller', () => {
  const cell = (pos, p) => ({ k: 'seq', pos, anchor: pos, kids: [t(p)] });
  const row = { k: 'row', pos: 2, anchor: 2, kids: [cell(3, 4), cell(200, 201)] };
  const tree = seq([{ k: 'seq', pos: 1, anchor: 1, kids: [row] }]);
  const r = P.plan(tree, G, M({ 4: { top: 900, bottom: 1092 }, 201: { top: 900, bottom: 1116 } }, { 4: lineSet(900, 8, 5), 201: lineSet(900, 9, 202) }));
  assert.deepStrictEqual(r.gaps.map(x => [x.pos, x.kind]), [[5 + 50, 'line'], [202 + 50, 'line']]);
  assert.strictEqual(r.pages, 2);
});

test('a page break starts the next sheet', () => {
  const r = P.plan(seq([t(0), { k: 'br', pos: 10, end: 11, anchor: 10 }, t(11)]), G,
    M({ 0: { top: 94, bottom: 200 }, 10: { top: 214, bottom: 215 }, 11: { top: 215, bottom: 239 } }, {}));
  assert.deepStrictEqual(r.gaps, [{ pos: 11, kind: 'block', h: Z1 - 215, band: BAND, bottom: G.B, gap: G.G }]);
  assert.strictEqual(r.pages, 2);
});

test('a line whose place in the text is unknown is left where it is (never a wrong split)', () => {
  const ls = lineSet(900, 8, 100); ls[5].pos = -1;
  const r = P.plan(seq([t(99)]), G, M({ 99: { top: 900, bottom: 1092 } }, { 99: ls }));
  assert.strictEqual(r.gaps.length, 1, 'the next line is moved instead');
  assert.strictEqual(r.gaps[0].pos, 160);
});

test('build: list items and quotes put their space before the list; a table cell keeps its own', () => {
  const node = (name, kids, o = {}) => ({ type: { name }, isTextblock: !!o.text, isLeaf: !!o.leaf, isAtom: !!o.leaf,
    nodeSize: o.size || (kids ? kids.reduce((a, k) => a + k.nodeSize, 2) : 2),
    forEach(fn) { let off = 0; (kids || []).forEach((k, i) => { fn(k, off, i); off += k.nodeSize; }); } });
  const p = (n = 5) => node('paragraph', null, { text: true, size: n });
  const doc = node('doc', [p(), node('bulletList', [node('listItem', [p(), p()])]), node('table', [node('tableRow', [node('tableCell', [p()]), node('tableCell', [p()])])]), node('pageBreak', null, { leaf: true, size: 1 })]);
  const tr = P.build(doc);
  const list = tr.kids[1], li = list.kids[0];
  assert.strictEqual(li.kids[0].anchor, list.pos, 'first paragraph of the first item -> before the list');
  assert.strictEqual(li.kids[1].anchor, li.kids[1].pos);
  const rowN = tr.kids[2].kids[0];
  assert.strictEqual(rowN.k, 'row');
  assert.strictEqual(rowN.kids[0].kids[0].anchor, rowN.kids[0].kids[0].pos, 'inside a cell, before the paragraph');
  assert.strictEqual(tr.kids[3].k, 'br'); assert.strictEqual(tr.kids[3].end, tr.kids[3].pos + 1);
});

const ed = read('public', 'app', 'editor.js'), css = read('public', 'app', 'app.css'), html = read('public', 'app', 'index.html');
const entry = read('public', 'vendor', 'editor', 'entry.js'), bundle = read('public', 'vendor', 'editor', 'editor-3.31.4.js');

test('the bundle (b=6) draws the space as decorations only, never in the saved text', () => {
  assert.ok(/build: 6/.test(entry) && /build:6/.test(bundle));
  assert.ok(entry.includes("const pagesKey = new PluginKey('jaiPages')") && bundle.includes('jaiPages') && bundle.includes('setPageGaps'));
  assert.ok(entry.includes("setPageGaps: list => ({ tr, dispatch }) => { if (dispatch) tr.setMeta(pagesKey,") && entry.includes(".setMeta('addToHistory', false)"));
  assert.ok(ed.includes("editor-3.31.4.js?b=6"));
});

test('the page wires it in: loaded before the editor, zoom and restore re-measure, leaving stops it, counter uses sheets', () => {
  assert.ok(html.indexOf('/app/editor-pages.js?v=') > -1 && html.indexOf('/app/editor-pages.js?v=') < html.indexOf('/app/editor.js?v='));
  assert.ok(ed.includes('pager = G.JEDPAGES.attach(ed, paper,'));
  assert.ok(ed.includes('if (pager) pager.refresh(); }') && ed.includes("counts(); if (pager) pager.refresh();"));
  assert.ok(ed.includes('if (pager) pager.stop();'));
  assert.ok(ed.includes('n = pager.pageAt('));
});

test('narrow screens and print keep the old look; measuring hides the space for a moment', () => {
  const src = read('public', 'app', 'editor-pages.js');
  assert.ok(src.includes("matchMedia('(max-width: 820px)')"));
  assert.ok(css.includes('.ed-pg-measure .ed-pgap{display:none!important}'));
  assert.ok(/@media print\{\.ed-pgap\{display:none!important\}/.test(css));
  assert.ok(css.includes('.ed-pgap.ln{display:inline-block;width:100%'));
  assert.ok(src.includes('dead = true; try { off(); }'), 'any error: back to one long sheet');
});

test('lines are read character by character, so a paragraph off screen is split too (no hit test)', () => {
  const src = read('public', 'app', 'editor-pages.js');
  assert.ok(!src.includes('posAtCoords'), 'posAtCoords only sees what is on screen');
  assert.ok(src.includes('view.posAtDOM(l.node, l.off)') && src.includes('rg.setStart(t, i); rg.setEnd(t, i + 1);'));
  assert.ok(src.includes("closest('.ProseMirror-widget')"), 'a preview\'s new words are skipped');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
