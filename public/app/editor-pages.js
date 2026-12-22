/* S4 page view (docs/design/dashboard-soddalashtirish): the document shown as separate A4 sheets, as in Word.
 * Each sheet keeps its margins on all four sides; text that would run into a margin starts the next sheet.
 * Nothing here changes the document: the space between sheets is a decoration (bundle b>=6, setPageGaps),
 * never saved, shared with co-editors, printed or sent to Word. Narrow screens keep the single long sheet.
 *
 * How: the sheets' space is hidden for a moment, every block is measured where it naturally sits, and
 * plan() walks the document top to bottom keeping the space added so far (S). A table row's cells are
 * walked side by side from the same S; the row grows by its tallest cell. A paragraph that crosses a sheet's
 * edge is split at the line that crosses it; a heading at the foot of a sheet moves with the paragraph after it. */
(function (root) {
  'use strict';

  // A4 at 96 dpi; margins as the sheet's padding (2.5 cm top and bottom), and the gap between sheets
  var GEOM = { H: 1123, T: 94, B: 94, G: 20 };

  /** tree: { k: 'seq' | 'row' | 't' | 'u' | 'br', pos, anchor, kids, h (heading) };
   *  M: { box(n) -> { top, bottom } | null, lines(n) -> [{ top, bottom, pos }], bottom(n) -> natural content bottom } */
  function plan(tree, g, M) {
    g = g || GEOM;
    var P = g.H + g.G, ZH = g.H - g.T - g.B, BAND = g.B + g.G + g.T, gaps = [];
    function zone(p) { var o = p * P; return { top: o + g.T, bot: o + g.H - g.B }; }
    function pageOf(y) { return Math.max(0, Math.floor(y / P)); }
    // where a piece now at [top, bottom] should start so that it sits inside one sheet's text area
    function fit(top, bottom) {
      var p = pageOf(top), z = zone(p), h = bottom - top;
      if (top < z.top - 0.5) return z.top; // in the sheet's top margin
      if (bottom <= z.bot + 0.5 || (h > ZH && top <= z.top + 0.5)) return top; // fits, or taller than a sheet and already at its top
      return zone(p + 1).top;
    }
    function gap(pos, kind, from, to) {
      var h = Math.round(to - from), crossing = pageOf(to) > pageOf(from) || from > zone(pageOf(from)).bot;
      var x = { pos: pos, kind: kind, h: h, band: crossing ? BAND : 0 };
      if (crossing) { x.bottom = g.B; x.gap = g.G; }
      gaps.push(x); return h;
    }
    function piece(n, S, top, bottom) { // a block that stays whole (picture, line, short heading)
      var t = top + S, nt = fit(t, bottom + S);
      if (nt > t + 0.5) { n._lead = gaps.length; S += gap(n.anchor, 'block', t, nt); }
      return S;
    }
    function text(n, S) {
      var b = M.box(n); if (!b) return S;
      var t = b.top + S, bo = b.bottom + S, z = zone(pageOf(t));
      if (t >= z.top - 0.5 && bo <= z.bot + 0.5) return S; // the whole block is on one sheet
      var ls = M.lines(n) || [];
      if (!ls.length) return piece(n, S, b.top, b.bottom);
      for (var i = 0; i < ls.length; i++) {
        var l = ls[i], lt = l.top + S, nt = fit(lt, l.bottom + S);
        if (nt <= lt + 0.5) continue;
        if (i === 0) { n._lead = gaps.length; S += gap(n.anchor, 'block', lt, nt); }
        else if (l.pos > n.pos + 1) S += gap(l.pos, 'line', lt, nt);
        // a line whose place in the text is not known stays where it is
      }
      return S;
    }
    function brk(n, S) { // a page break: what follows starts the next sheet
      var b = M.box(n); if (!b) return S;
      var y = b.bottom + S, nt = zone(pageOf(y) + 1).top;
      return S + gap(n.end, 'block', y, nt);
    }
    function row(n, S) {
      var nat = -Infinity, pag = -Infinity;
      n.kids.forEach(function (c) {
        var s2 = walk(c, S), nb = M.bottom(c);
        if (nb == null) return;
        if (nb > nat) nat = nb;
        if (nb + s2 > pag) pag = nb + s2;
      });
      return nat === -Infinity ? S : Math.max(S, pag - nat);
    }
    function seq(n, S) {
      var ks = n.kids || [];
      for (var i = 0; i < ks.length; i++) {
        var c = ks[i], g0 = gaps.length, S0 = S, pr = ks[i - 1];
        c._lead = -1; c._g0 = g0; c._S0 = S0;
        S = walk(c, S);
        // a heading never stays alone at the foot of a sheet: it starts the next one with its paragraph
        if (pr && pr.k === 't' && pr.h && c._lead === g0 && pr._g0 === g0) {
          var hb = M.box(pr);
          if (hb) {
            var ht = hb.top + pr._S0, p = pageOf(ht), nt = zone(p + 1).top;
            if (ht > zone(p).top + 1 && nt - ht < ZH) {
              gaps.length = g0; pr._lead = gaps.length;
              S = pr._S0 + gap(pr.anchor, 'block', ht, nt);
              c._lead = -1; c._S0 = S; S = walk(c, S);
            }
          }
        }
      }
      return S;
    }
    function walk(n, S) {
      switch (n.k) {
        case 't': return text(n, S);
        case 'u': { var b = M.box(n); return b ? piece(n, S, b.top, b.bottom) : S; }
        case 'br': return brk(n, S);
        case 'row': return row(n, S);
        default: return seq(n, S);
      }
    }
    var S = walk(tree, 0), end = M.bottom(tree);
    var pages = end == null ? 1 : pageOf(Math.max(0, end + S - 1)) + 1;
    return { gaps: gaps, pages: Math.max(1, pages) };
  }

  /** the document as the walk needs it; anchor = where space before the block goes (a list's first item:
   *  before the whole list, so its number moves with it) */
  function build(doc) {
    var INHERIT = /^(listItem|taskItem|bulletList|orderedList|taskList|blockquote)$/;
    function mk(node, pos, anchor) {
      var name = node.type.name;
      if (node.isTextblock) return { k: 't', pos: pos, anchor: anchor, h: name === 'heading' };
      if (name === 'pageBreak') return { k: 'br', pos: pos, end: pos + node.nodeSize, anchor: anchor };
      if (node.isLeaf || node.isAtom) return { k: 'u', pos: pos, anchor: anchor };
      var kids = [], inherit = INHERIT.test(name);
      node.forEach(function (ch, off, i) { var p = pos + 1 + off; kids.push(mk(ch, p, i === 0 && inherit ? anchor : p)); });
      return { k: name === 'tableRow' ? 'row' : 'seq', pos: pos, anchor: anchor, kids: kids };
    }
    var kids = [];
    doc.forEach(function (ch, off) { kids.push(mk(ch, off, off)); });
    return { k: 'seq', pos: -1, anchor: 0, kids: kids };
  }

  /** measures the page as it is now, in px of the 100 % sheet, from the sheet's top */
  function measurer(view, top0, z) {
    var cache = {};
    function el(n) { var d = view.nodeDOM(n.pos); return d && d.nodeType === 1 ? d : null; }
    function box(n) {
      if (n.pos < 0) return null;
      if (cache[n.pos]) return cache[n.pos];
      var d = el(n); if (!d) return null;
      var r = d.getBoundingClientRect();
      return (cache[n.pos] = { top: (r.top - top0) / z, bottom: (r.bottom - top0) / z });
    }
    function bottom(n) {
      if (n.k !== 'seq' && n.k !== 'row') { var b = box(n); return b ? b.bottom : null; }
      var ks = n.kids || [], best = null;
      for (var i = ks.length - 1; i >= 0; i--) { var v = bottom(ks[i]); if (v != null && (best == null || v > best)) best = v; if (n.k === 'seq' && best != null) break; }
      return best;
    }
    // the lines of a paragraph, read character by character: a page that is not on screen measures the same,
    // and each line's place in the text comes from its first character (no hit test, which only sees the screen)
    function lines(n) {
      var d = el(n); if (!d || !document.createTreeWalker) return [];
      var tw = document.createTreeWalker(d, 4 /* text */), rg = document.createRange(), out = [], cur = null, t;
      while ((t = tw.nextNode())) {
        var pe = t.parentElement;
        if (pe && pe.closest && pe.closest('.ProseMirror-widget')) continue; // a preview's new words are not the text
        for (var i = 0; i < t.length; i++) {
          rg.setStart(t, i); rg.setEnd(t, i + 1);
          var r = rg.getBoundingClientRect();
          if (!r || !r.height) continue;
          if (cur && r.top + r.height / 2 < cur.bottom) { if (r.bottom > cur.bottom) cur.bottom = r.bottom; if (r.top < cur.top) cur.top = r.top; continue; }
          cur = { top: r.top, bottom: r.bottom, node: t, off: i }; out.push(cur);
        }
      }
      var end = n.pos + view.state.doc.nodeAt(n.pos).nodeSize - 1;
      return out.map(function (l, i) {
        var pos = -1;
        if (i > 0) { try { pos = view.posAtDOM(l.node, l.off); } catch (e) { pos = -1; } if (!(pos > n.pos + 1 && pos < end)) pos = -1; }
        return { top: (l.top - top0) / z, bottom: (l.bottom - top0) / z, pos: pos };
      });
    }
    return { box: box, lines: lines, bottom: bottom };
  }

  function same(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i].pos !== b[i].pos || a[i].h !== b[i].h || a[i].kind !== b[i].kind || a[i].band !== b[i].band) return false;
    return true;
  }

  /** o: { scroller, zoom() -> percent, onPages(n) } */
  function attach(ed, paper, o) {
    var docEl = ed.view.dom, timer = 0, on = false, dead = false, cur = [], pages = 1, lastW = 0;
    function narrow() { return !!(root.matchMedia && root.matchMedia('(max-width: 820px)').matches); }
    function usable() { return !dead && !ed.isDestroyed && typeof ed.commands.setPageGaps === 'function' && !narrow(); }
    function off() {
      paper.classList.remove('ed-paged', 'ed-pg-measure'); paper.style.minHeight = ''; docEl.style.minHeight = '';
      if ((on || cur.length) && !ed.isDestroyed && typeof ed.commands.setPageGaps === 'function') ed.commands.setPageGaps([]);
      on = false; cur = []; if (o.onPages) o.onPages(0);
    }
    function run() {
      timer = 0;
      if (ed.isDestroyed) return;
      if (!usable()) { if (on) off(); return; }
      if (ed.view.composing) { later(400); return; }
      var sc = o.scroller, st = sc ? sc.scrollTop : 0, z = (o.zoom ? o.zoom() : 100) / 100 || 1;
      try {
        paper.classList.add('ed-paged', 'ed-pg-measure');
        var pr = paper.getBoundingClientRect();
        var r = plan(build(ed.state.doc), GEOM, measurer(ed.view, pr.top, z));
        paper.classList.remove('ed-pg-measure');
        if (!same(r.gaps, cur)) { cur = r.gaps; ed.commands.setPageGaps(r.gaps); }
        pages = r.pages;
        var h = pages * GEOM.H + (pages - 1) * GEOM.G;
        paper.style.minHeight = h + 'px'; docEl.style.minHeight = h + 'px';
        if (sc && sc.scrollTop !== st) sc.scrollTop = st;
        on = true; if (o.onPages) o.onPages(pages);
      } catch (e) {
        // anything unexpected: back to the single long sheet for this document, never a broken page
        dead = true; try { off(); } catch (e2) { /* nothing more to undo */ }
        if (root.console) root.console.warn('page view off:', e && e.message);
      }
    }
    function later(ms) { if (timer) clearTimeout(timer); timer = setTimeout(run, ms == null ? 150 : ms); }
    ed.on('update', function () { later(); });
    ed.on('transaction', function (x) { if (x.transaction && x.transaction.getMeta('jaiLayout')) later(); });
    var ro = root.ResizeObserver ? new root.ResizeObserver(function () { var w = paper.clientWidth; if (w !== lastW) { lastW = w; later(); } }) : null;
    if (ro) ro.observe(paper);
    root.addEventListener('resize', function () { later(); });
    paper.addEventListener('load', function () { later(); }, true); // pictures change heights once they arrive
    if (root.document && root.document.fonts && root.document.fonts.ready) root.document.fonts.ready.then(function () { later(); });
    later(0);
    return {
      refresh: function () { later(0); },
      pages: function () { return on ? pages : 0; },
      /** which sheet a point of the scroller (px of the 100 % sheet) is on, counted from 1 */
      pageAt: function (y) { return Math.max(1, Math.min(pages, Math.floor(y / (GEOM.H + GEOM.G)) + 1)); },
      stop: function () { dead = true; if (timer) clearTimeout(timer); if (ro) ro.disconnect(); off(); },
    };
  }

  var api = { GEOM: GEOM, plan: plan, build: build, attach: attach };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root && root.document) root.JEDPAGES = api;
})(typeof window !== 'undefined' ? window : this);
