'use strict';

/**
 * The editor's document -> a real PDF file (A4), for "Yuklab olish -> PDF".
 *
 * Until now "PDF" was the browser's print dialog: the person had to pick
 * "Save as PDF" themselves, the result depended on the browser, and on a
 * phone it often did not work at all. This lays the document out on the
 * server with pdf-lib and the Liberation fonts (assets/fonts/liberation,
 * metric-compatible with Arial and Times New Roman, Latin and Cyrillic incl.
 * Uzbek letters), so the file is the same everywhere and its text can be
 * selected, searched and copied.
 *
 * It follows what the editor shows (public/app/app.css .ed-doc): A4 with
 * 25 mm / 20 mm margins, 12 pt Arial and line height 1.5 by default; the
 * editor's own markup (src/editor/sanitize.js): paragraphs and headings with
 * alignment, line spacing and left indent; bold, italic, underline, strike,
 * superscript / subscript, colour, highlight, font family (serif or sans) and
 * size; bullet and numbered lists (nested); block quotes; tables with borders,
 * column spans and rows that continue on the next page; rules and page breaks
 * (<hr data-page-break>); page numbers in the footer, as in the Word export.
 * Comments and the check's marks are not printed (as in the print dialog).
 * Pictures, footnotes and headers do not exist in the editor yet.
 */

const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');
const { PDFDocument, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const { cleanHtml } = require('./sanitize');

const MM = 72 / 25.4;
const PAGE = { w: 595.28, h: 841.89 };
const MARGIN = { top: 25 * MM, bottom: 25 * MM, left: 20 * MM, right: 20 * MM };
const CONTENT_W = PAGE.w - MARGIN.left - MARGIN.right;
const FOOTER_BASELINE = 12.5 * MM;
const PX = 0.75; // a CSS pixel in points
const CM = 10 * MM;
const BASE_SIZE = 12;
const BASE_LINE = 1.5;
const LINK = [0x2A / 255, 0x4F / 255, 0xC4 / 255];
const BORDER = [0x9a / 255, 0x9a / 255, 0x9a / 255];
const QUOTE_BG = [0xF4 / 255, 0xF6 / 255, 0xFC / 255];
const MARK_BG = [0xFF / 255, 0xF5 / 255, 0x9D / 255];

// the editor's sheet (public/app/app.css): margins in px, turned into points
const BLOCK_STYLE = {
  p: { top: 0, bottom: 8 * PX },
  h1: { top: 0, bottom: 12 * PX, size: 18, bold: true },
  h2: { top: 14 * PX, bottom: 8 * PX, size: 15, bold: true },
  h3: { top: 12 * PX, bottom: 6 * PX, size: 13, bold: true },
  h4: { top: 12 * PX, bottom: 8 * PX, size: 12, bold: true },
};
const LIST_INDENT = 26 * PX;
const CELL_PAD = { v: 5 * PX, h: 7 * PX };
const QUOTE_PAD = { v: 6 * PX, h: 12 * PX };
const BLOCK_MARGIN = 8 * PX; // lists, tables and quotes

/* ---------- fonts ---------- */

const FONT_DIR = path.join(__dirname, '..', '..', 'assets', 'fonts', 'liberation');
const FAMILY = { sans: 'LiberationSans', serif: 'LiberationSerif' };
const FACE = ['Regular', 'Bold', 'Italic', 'BoldItalic'];
let faces = null;

/** The eight faces, read and parsed once: { 'sans-0': { bytes, font, asc, desc, ... } }. */
function loadFaces() {
  if (faces) return faces;
  const out = {};
  for (const fam of Object.keys(FAMILY)) {
    FACE.forEach((name, k) => {
      const bytes = fs.readFileSync(path.join(FONT_DIR, `${FAMILY[fam]}-${name}.ttf`));
      const font = fontkit.create(bytes);
      const em = font.unitsPerEm;
      out[`${fam}-${k}`] = {
        bytes, font, em,
        asc: font.ascent / em,
        desc: Math.abs(font.descent) / em,
        ulPos: Math.abs(font.underlinePosition || -100) / em,
        ulThick: Math.max(0.04, (font.underlineThickness || 50) / em),
        widths: new Map(),
        glyph: new Map(),
      };
    });
  }
  faces = out;
  return out;
}

function faceKey(st) { return `${st.fam}-${(st.b ? 1 : 0) + (st.i ? 2 : 0)}`; }

/** A character the face cannot draw becomes "?" - never a blank box or a missing letter. */
function drawable(face, text) {
  let out = '';
  for (const ch of text) {
    let ok = face.glyph.get(ch);
    if (ok === undefined) { ok = face.font.hasGlyphForCodePoint(ch.codePointAt(0)); face.glyph.set(ch, ok); }
    out += ok ? ch : '?';
  }
  return out;
}

/** The width as pdf-lib draws it: the laid-out glyphs' advances (src: CustomFontEmbedder.widthOfTextAtSize). */
function widthOf(face, text, size) {
  let w = face.widths.get(text);
  if (w === undefined) {
    w = 0;
    for (const g of face.font.layout(text).glyphs) w += g.advanceWidth;
    w /= face.em;
    if (face.widths.size < 20000) face.widths.set(text, w);
  }
  return w * size;
}

/* ---------- styles ---------- */

function colorOf(v) {
  const s = String(v || '').trim();
  let m = /^#([0-9a-f]{3})$/iu.exec(s);
  if (m) return m[1].split('').map(c => parseInt(c + c, 16) / 255);
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/iu.exec(s);
  if (m) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16) / 255);
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/iu.exec(s);
  if (m) return [m[1], m[2], m[3]].map(n => Math.min(255, Number(n)) / 255);
  return null;
}
function styleProp(style, k) {
  const m = new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;]+)`, 'iu').exec(String(style || ''));
  return m ? m[1].trim() : '';
}
/** Times / Georgia / Cambria / "serif" print with the serif face; every other font with the sans one. */
function familyOf(v) {
  const f = String(v || '').toLowerCase();
  if (!f) return null;
  if (/sans/u.test(f)) return 'sans';
  return /times|serif|georgia|cambria|garamond|book antiqua|palatino/u.test(f) ? 'serif' : 'sans';
}

function inlineStyle(name, attrs, st) {
  const s = Object.assign({}, st);
  if (name === 'strong' || name === 'b') s.b = true;
  if (name === 'em' || name === 'i') s.i = true;
  if (name === 'u') s.u = true;
  if (name === 's' || name === 'strike' || name === 'del') s.s = true;
  if (name === 'sup') s.va = 'sup';
  if (name === 'sub') s.va = 'sub';
  if (name === 'a') { s.color = LINK; s.u = true; }
  if (name === 'mark') s.bg = colorOf(attrs['data-color']) || MARK_BG;
  const style = attrs.style || '';
  const color = colorOf(styleProp(style, 'color'));
  if (color) s.color = color;
  const bg = colorOf(styleProp(style, 'background-color'));
  if (bg) s.bg = bg;
  const fam = familyOf(styleProp(style, 'font-family'));
  if (fam) s.fam = fam;
  const size = /^(\d+(?:\.\d+)?)(px|pt)$/iu.exec(styleProp(style, 'font-size'));
  if (size) s.size = Math.max(4, Math.min(96, Number(size[1]) * (size[2].toLowerCase() === 'px' ? PX : 1)));
  if (/^(bold|[6-9]00)$/iu.test(styleProp(style, 'font-weight'))) s.b = true;
  if (/^italic$/iu.test(styleProp(style, 'font-style'))) s.i = true;
  return s;
}

/* ---------- inline text -> words ---------- */

const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'colgroup', 'col']);

/** Text pieces of inline nodes: { text, st } and { br: true }. */
function piecesOf($, nodes, st, out = []) {
  nodes.each((_, n) => {
    if (n.type === 'text') { out.push({ text: n.data, st }); return; }
    if (n.type !== 'tag') return;
    const name = n.name.toLowerCase();
    if (name === 'br') { out.push({ br: true, st }); return; }
    if (BLOCK_TAGS.has(name)) { piecesOf($, $(n).contents(), st, out); return; }
    piecesOf($, $(n).contents(), inlineStyle(name, n.attribs || {}, st), out);
  });
  return out;
}

/** Pieces -> a line's units: words (unbreakable, possibly in several styles), spaces and hard breaks. */
function unitsOf(pieces) {
  const units = [];
  let word = null;
  const endWord = () => { if (word) { units.push(word); word = null; } };
  for (const p of pieces) {
    if (p.br) { endWord(); units.push({ br: true, st: p.st }); continue; }
    // HTML whitespace collapses; a no-break space stays a letter of its word; invisible characters go
    const text = String(p.text).replace(/[­​-‍⁠﻿]/gu, '').replace(/[\u0000-\u0008\u000B\u000E-\u001F\u007F]/gu, '');
    for (const part of text.split(/([ \t\n\r\f]+)/u)) {
      if (!part) continue;
      if (/^[ \t\n\r\f]+$/u.test(part)) {
        endWord();
        const last = units[units.length - 1];
        if (!last || !last.space) units.push({ space: true, st: p.st });
        continue;
      }
      if (!word) word = { segs: [] };
      word.segs.push({ text: part, st: p.st });
    }
  }
  endWord();
  return units;
}

function segSize(st) { return st.va ? st.size * 0.7 : st.size; }

function measure(F, units) {
  for (const u of units) {
    if (u.br) continue;
    if (u.space) { const f = F[faceKey(u.st)]; u.w = widthOf(f, ' ', u.st.size); continue; }
    u.w = 0;
    for (const s of u.segs) {
      const f = F[faceKey(s.st)];
      s.text = drawable(f, s.text);
      s.w = widthOf(f, s.text, segSize(s.st));
      u.w += s.w;
    }
  }
}

/** A word wider than the line is cut into pieces that fit (a long number, a link). */
function splitWord(F, word, width) {
  const parts = [];
  let cur = { segs: [], w: 0 };
  for (const s of word.segs) {
    const f = F[faceKey(s.st)], size = segSize(s.st);
    let buf = '';
    for (const ch of s.text) {
      const w = widthOf(f, buf + ch, size);
      if (cur.w + w > width && (cur.segs.length || buf)) {
        if (buf) cur.segs.push({ text: buf, st: s.st, w: widthOf(f, buf, size) });
        cur.w = cur.segs.reduce((a, x) => a + x.w, 0);
        parts.push(cur); cur = { segs: [], w: 0 }; buf = ch;
      } else buf += ch;
    }
    if (buf) { const w = widthOf(f, buf, size); cur.segs.push({ text: buf, st: s.st, w }); cur.w += w; }
  }
  if (cur.segs.length) parts.push(cur);
  return parts;
}

/** Greedy line breaking: [{ units, w, hard }] - hard: ended by a <br> or the paragraph's end. */
function breakLines(F, units, width) {
  const lines = [];
  let cur = [], w = 0;
  const trim = () => { while (cur.length && cur[cur.length - 1].space) { w -= cur[cur.length - 1].w; cur.pop(); } };
  const push = hard => { trim(); lines.push({ units: cur, w, hard }); cur = []; w = 0; };
  for (const u of units) {
    if (u.br) { push(true); continue; }
    if (u.space) { if (cur.length) { cur.push(u); w += u.w; } continue; }
    if (w + u.w <= width + 0.01 || !cur.some(x => !x.space)) {
      if (u.w > width + 0.01) {
        for (const part of splitWord(F, u, width)) {
          if (cur.some(x => !x.space) && w + part.w > width + 0.01) push(false);
          cur.push(part); w += part.w;
        }
        continue;
      }
      cur.push(u); w += u.w;
      continue;
    }
    push(false);
    cur.push(u); w = u.w;
  }
  push(true);
  return lines;
}

/* ---------- drawing a line ---------- */

function toRgb(c) { return rgb(c[0], c[1], c[2]); }

/**
 * A laid-out paragraph -> line items { h, draw(ctx, x, top) }; ctx: { page, font(st) }.
 * opts: { width, align, line, base, marker, bg, keepNext }
 */
function paragraphLines(F, pieces, opts) {
  const units = unitsOf(pieces);
  measure(F, units);
  const lines = breakLines(F, units, opts.width);
  const out = [];
  lines.forEach((ln, k) => {
    let size = 0, fam = opts.base.fam;
    for (const u of ln.units) {
      const segs = u.segs || (u.space ? [] : []);
      for (const s of segs) if (s.st.size > size) { size = s.st.size; fam = s.st.fam; }
    }
    if (!size) size = opts.base.size;
    const face = F[`${fam}-0`];
    const h = size * opts.line;
    const baseline = (h - (face.asc + face.desc) * size) / 2 + face.asc * size;
    const last = k === lines.length - 1;
    const spaces = ln.units.filter(u => u.space).length;
    let extra = 0, dx = 0;
    if (opts.align === 'justify' && !ln.hard && spaces) extra = Math.max(0, (opts.width - ln.w) / spaces);
    else if (opts.align === 'center') dx = Math.max(0, (opts.width - ln.w) / 2);
    else if (opts.align === 'right') dx = Math.max(0, opts.width - ln.w);
    const marker = k === 0 ? opts.marker : null;
    out.push({
      h,
      keepNext: !!opts.keepNext && last,
      draw(ctx, x, top) {
        const page = ctx.page, y0 = PAGE.h - top - baseline;
        if (marker) {
          const mf = F[faceKey(marker.st)], mt = drawable(mf, marker.text), mw = widthOf(mf, mt, marker.st.size);
          page.drawText(mt, { x: x - mw - 5, y: y0, size: marker.st.size, font: ctx.font(marker.st), color: toRgb(marker.st.color || [0, 0, 0]) });
        }
        // runs of one style are drawn as one string, spaces included, so copied text keeps its spaces;
        // a justified line draws each space on its own, stretched
        const runs = [];
        let cx = x + dx;
        const add = (text, st, w, size) => {
          const last = runs[runs.length - 1];
          if (last && !extra && last.st === st) { last.text += text; last.w += w; }
          else runs.push({ text, st, w, size, x: cx });
          cx += w;
        };
        for (const u of ln.units) {
          if (u.space) add(' ', u.st, u.w + extra, u.st.size);
          else for (const sg of u.segs) add(sg.text, sg.st, sg.w, segSize(sg.st));
        }
        for (const r of runs) {
          const y = r.st.va === 'sup' ? y0 + r.st.size * 0.33 : r.st.va === 'sub' ? y0 - r.st.size * 0.15 : y0;
          decorate(ctx, F, r.st, r.x, r.w, y, r.size);
          page.drawText(r.text, { x: r.x, y, size: r.size, font: ctx.font(r.st), color: toRgb(r.st.color || [0, 0, 0]) });
          lines2(ctx, F, r.st, r.x, r.w, y, r.size);
        }
      },
    });
  });
  return out;
}

/** The highlight behind a piece of text (drawn before the text). */
function decorate(ctx, F, st, x, w, y, size) {
  if (!st.bg || w <= 0) return;
  const f = F[faceKey(st)];
  ctx.page.drawRectangle({ x, y: y - f.desc * size, width: w, height: (f.asc + f.desc) * size, color: toRgb(st.bg) });
}
/** Underline and strike-through (drawn after the text). */
function lines2(ctx, F, st, x, w, y, size) {
  if ((!st.u && !st.s) || w <= 0) return;
  const f = F[faceKey(st)], t = Math.max(0.5, f.ulThick * size), color = toRgb(st.color || [0, 0, 0]);
  if (st.u) ctx.page.drawLine({ start: { x, y: y - f.ulPos * size }, end: { x: x + w, y: y - f.ulPos * size }, thickness: t, color });
  if (st.s) ctx.page.drawLine({ start: { x, y: y + size * 0.3 }, end: { x: x + w, y: y + size * 0.3 }, thickness: t, color });
}

/* ---------- blocks -> a flow of items ---------- */

function alignOf(attrs, fallback) {
  const a = (styleProp(attrs.style, 'text-align') || attrs.align || '').toLowerCase();
  return ['left', 'center', 'right', 'justify'].includes(a) ? a : fallback || 'left';
}
function lineOf(attrs, fallback) {
  const v = styleProp(attrs.style, 'line-height');
  return /^(1|1\.15|1\.5|2)$/u.test(v) ? Number(v) : fallback;
}
function indentOf(attrs) {
  const m = /^(\d+(?:\.\d+)?)cm$/u.exec(styleProp(attrs.style, 'margin-left'));
  return m ? Math.min(10, Number(m[1])) * CM : 0;
}

/** A marker for a list item: "•", "◦", "▪" by depth, or "3." (also "a." / "i." for type). */
function markerText(list, n, depth) {
  if (!list.ordered) return ['•', '◦', '▪'][depth % 3];
  const t = String(list.type || '1');
  if (t === 'a' || t === 'A') { let s = '', k = n; while (k > 0) { k--; s = String.fromCharCode(97 + (k % 26)) + s; k = Math.floor(k / 26); } return (t === 'A' ? s.toUpperCase() : s) + '.'; }
  if (t === 'i' || t === 'I') {
    const R = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
    let s = '', k = n; for (const [v, r] of R) while (k >= v) { s += r; k -= v; }
    return (t === 'I' ? s.toUpperCase() : s) + '.';
  }
  return `${n}.`;
}

/**
 * Block nodes -> items: { gap }, { line }, { pagebreak }, { table }.
 * ctx: { width, dx, st, line, depth, inCell, bg, align }
 */
function layoutBlocks(F, $, nodes, ctx, items = [], firstMarker = null) {
  let inline = [];
  let marker = firstMarker;
  const flushInline = () => {
    if (!inline.length) return;
    const pieces = piecesOf($, $(inline), ctx.st);
    inline = [];
    if (!pieces.some(p => p.br || /\S/u.test(p.text)) && !marker) return; // whitespace between blocks
    pushLines(F, items, pieces, ctx, { align: ctx.align || 'left', line: ctx.line, top: 0, bottom: 0, marker });
    marker = null;
  };
  nodes.each((_, n) => {
    if (n.type === 'text') { inline.push(n); return; }
    if (n.type !== 'tag') return;
    const name = n.name.toLowerCase();
    if (!BLOCK_TAGS.has(name)) { inline.push(n); return; }
    flushInline();
    const attrs = n.attribs || {};
    const $n = $(n);
    if (BLOCK_STYLE[name]) {
      const bs = BLOCK_STYLE[name];
      // a paragraph's own font, size and colour (imported documents carry them on the paragraph)
      const st = inlineStyle(name, attrs, Object.assign({}, ctx.st, bs.size ? { size: bs.size } : {}, bs.bold ? { b: true } : {}));
      const indent = indentOf(attrs);
      const pieces = piecesOf($, $n.contents(), st);
      items.push({ gap: bs.top });
      pushLines(F, items, pieces, Object.assign({}, ctx, { st, width: ctx.width - indent, dx: ctx.dx + indent }), {
        align: alignOf(attrs, ctx.align), line: lineOf(attrs, ctx.line), marker, keepNext: name !== 'p', empty: true,
      });
      marker = null;
      items.push({ gap: bs.bottom });
      return;
    }
    if (name === 'ul' || name === 'ol') {
      const list = { ordered: name === 'ol', type: attrs.type };
      let n0 = name === 'ol' ? Math.max(1, parseInt(attrs.start, 10) || 1) : 1;
      const sub = Object.assign({}, ctx, { width: ctx.width - LIST_INDENT, dx: ctx.dx + LIST_INDENT, depth: (ctx.depth || 0) + 1 });
      $n.children('li').each((__, li) => {
        const mk = { text: markerText(list, n0++, ctx.depth || 0), st: Object.assign({}, ctx.st, { b: false, i: false, u: false, s: false, va: null, bg: null }) };
        const before = items.length;
        layoutBlocks(F, $, $(li).contents(), sub, items, mk);
        // an empty item still shows its marker
        if (items.length === before) pushLines(F, items, [], sub, { align: 'left', line: ctx.line, marker: mk, empty: true });
      });
      if (!ctx.depth) items.push({ gap: BLOCK_MARGIN });
      return;
    }
    if (name === 'li') { layoutBlocks(F, $, $n.contents(), ctx, items, marker); marker = null; return; }
    if (name === 'blockquote') {
      items.push({ gap: BLOCK_MARGIN });
      const inner = Object.assign({}, ctx, { width: ctx.width - 2 * QUOTE_PAD.h, dx: ctx.dx + QUOTE_PAD.h, bg: { dx: ctx.dx, w: ctx.width, color: QUOTE_BG } });
      const sub = [];
      layoutBlocks(F, $, $n.contents(), inner, sub);
      // the shaded box: its padding and the gaps inside it are shaded too, and never dropped at a page's top
      const fill = h => ({ line: { h, draw(c, x, top) { c.page.drawRectangle({ x, y: PAGE.h - top - h, width: ctx.width, height: h, color: toRgb(QUOTE_BG) }); } }, dx: ctx.dx });
      items.push(fill(QUOTE_PAD.v));
      let gap = 0, any = false;
      for (const it of sub) {
        if (it.gap !== undefined) { gap = Math.max(gap, it.gap); continue; }
        if (it.line && gap && any) items.push(fill(gap));
        gap = 0; any = true;
        items.push(it);
      }
      items.push(fill(QUOTE_PAD.v));
      items.push({ gap: BLOCK_MARGIN });
      return;
    }
    if (name === 'hr') {
      if (attrs['data-page-break'] !== undefined) { items.push({ pagebreak: true }); return; }
      items.push({ gap: 6 });
      items.push({ line: { h: 1, draw(c, x, top) { c.page.drawLine({ start: { x, y: PAGE.h - top - 0.5 }, end: { x: x + ctx.width, y: PAGE.h - top - 0.5 }, thickness: 0.75, color: toRgb(BORDER) }); } }, dx: ctx.dx });
      items.push({ gap: 6 });
      return;
    }
    if (name === 'table') {
      const t = tableOf(F, $, $n, ctx);
      if (!t) return;
      if (ctx.inCell) { for (const it of t.flat) items.push(it); return; }
      items.push({ gap: BLOCK_MARGIN });
      items.push({ table: t });
      items.push({ gap: BLOCK_MARGIN });
      return;
    }
    // thead / tbody / tr / td outside a table: their content as blocks
    layoutBlocks(F, $, $n.contents(), ctx, items, marker);
    marker = null;
  });
  flushInline();
  return items;
}

/** A paragraph's lines into the flow; an empty paragraph is one empty line, as the editor shows it. */
function pushLines(F, items, pieces, ctx, o) {
  if (!pieces.length && !o.empty && !o.marker) return;
  const lines = paragraphLines(F, pieces, {
    width: Math.max(20, ctx.width), align: o.align, line: o.line || BASE_LINE, base: ctx.st, marker: o.marker,
    keepNext: o.keepNext,
  });
  for (const ln of lines) {
    if (ctx.bg) {
      const draw = ln.draw, inset = ctx.dx - ctx.bg.dx, w = ctx.bg.w, color = ctx.bg.color, h = ln.h;
      ln.draw = (c, x, top) => {
        c.page.drawRectangle({ x: x - inset, y: PAGE.h - top - h, width: w, height: h, color: toRgb(color) });
        draw(c, x, top);
      };
    }
    items.push({ line: ln, dx: ctx.dx });
  }
}

/* ---------- tables ---------- */

/**
 * A table: equal columns over the width (the editor's table-layout: fixed, 100 %), column spans, and
 * row spans as merged slots (the content in the first row, no line between the rows it spans).
 */
function tableOf(F, $, $t, ctx) {
  const rows = [];
  $t.find('tr').each((_, tr) => {
    // only this table's rows, not a nested table's
    if ($(tr).closest('table')[0] !== $t[0]) return;
    const cells = [];
    $(tr).children('td, th').each((__, td) => {
      const a = td.attribs || {};
      cells.push({ node: td, head: td.name.toLowerCase() === 'th', inHead: $(tr).parent().is('thead'), span: Math.max(1, Math.min(50, parseInt(a.colspan, 10) || 1)), rows: Math.max(1, Math.min(50, parseInt(a.rowspan, 10) || 1)) });
    });
    if (cells.length) rows.push(cells);
  });
  if (!rows.length) return null;
  // place the cells on a grid
  const grid = [], placed = [];
  rows.forEach((cells, r) => {
    grid[r] = grid[r] || [];
    let c = 0;
    const row = [];
    for (const cell of cells) {
      while (grid[r][c]) c++;
      for (let rr = r; rr < Math.min(rows.length, r + cell.rows); rr++) {
        grid[rr] = grid[rr] || [];
        const lastRow = Math.min(rows.length, r + cell.rows) - 1;
        for (let cc = c; cc < c + cell.span; cc++) grid[rr][cc] = rr === r ? 'cell' : rr === lastRow ? 'merged-last' : 'merged';
      }
      row.push(Object.assign({ col: c }, cell));
      c += cell.span;
    }
    placed.push(row);
  });
  const cols = Math.max(1, ...grid.map(g => g.length));
  const colW = ctx.width / cols;
  const flat = [];
  const out = placed.map((row, r) => {
    const cells = row.map(cell => {
      const w = colW * cell.span;
      const st = cell.head ? Object.assign({}, ctx.st, { b: true }) : ctx.st;
      const inner = { width: w - 2 * CELL_PAD.h, dx: 0, st, line: ctx.line, depth: 0, inCell: true, align: cell.head ? 'center' : 'left' };
      const items = layoutBlocks(F, $, $(cell.node).contents(), inner);
      for (const it of items) if (it.line) flat.push({ line: it.line, dx: ctx.dx + (it.dx || 0) });
      // the cell's own flow: lines at offsets (gaps between them kept; a leading gap dropped)
      const lines = [];
      let y = 0, gap = 0;
      for (const it of items) {
        if (it.gap !== undefined) { gap = Math.max(gap, it.gap); continue; }
        if (!it.line) continue;
        if (lines.length) y += gap;
        gap = 0;
        lines.push({ y, h: it.line.h, dx: it.dx || 0, line: it.line });
        y += it.line.h;
      }
      const spansDown = Math.min(rows.length, r + cell.rows) - r > 1;
      return { col: cell.col, span: cell.span, x: cell.col * colW, w, lines, h: y + gap, spansDown };
    });
    // the slots that a cell above spans into: drawn without a line at their top
    const merged = [];
    (grid[r] || []).forEach((g, c) => { if (g === 'merged' || g === 'merged-last') merged.push({ x: c * colW, w: colW, last: g === 'merged-last' }); });
    return { cells, merged, head: row.every(c => c.inHead || c.head) };
  });
  // the heading rows (thead, or leading rows of th only) repeat at the top of every page the table runs onto
  let heads = 0;
  while (heads < out.length - 1 && out[heads].head) heads++;
  return { rows: out, width: ctx.width, dx: ctx.dx, flat, heads };
}

/* ---------- pages ---------- */

class Pager {
  constructor(doc, F) {
    this.doc = doc; this.F = F; this.pages = []; this.embedded = new Map();
    this.ctx = { page: null, font: st => this.embedded.get(faceKey(st)) };
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([PAGE.w, PAGE.h]);
    this.ctx.page = this.page;
    this.pages.push(this.page);
    this.y = MARGIN.top; this.top = true; this.gap = 0; this.fresh = false;
  }
  get bottom() { return PAGE.h - MARGIN.bottom; }
  room() { return this.bottom - this.y; }
  place(h, keep = 0) {
    const g = this.top ? 0 : this.gap;
    if (!this.top && this.y + g + h + keep > this.bottom + 0.01) { this.newPage(); return this.place(h); }
    this.y += g; this.gap = 0;
    const at = this.y;
    this.y += h; this.top = false;
    return at;
  }
  line(item, next) {
    const keep = item.line.keepNext && next ? next.h : 0;
    const at = this.place(item.line.h, keep > item.line.h * 6 ? 0 : keep);
    item.line.draw(this.ctx, MARGIN.left + (item.dx || 0), at);
  }
  table(t) {
    const heads = t.rows.slice(0, t.heads);
    const headH = heads.reduce((a, r) => a + r.cells.reduce((m, c) => Math.max(m, c.h), 0) + 2 * CELL_PAD.v, 0);
    const repeat = heads.length && headH < (this.bottom - MARGIN.top) / 4;
    t.rows.forEach((row, k) => {
      // a heading row is not left alone at a page's foot: it goes with the first body row
      const next = t.rows[k + 1];
      const keep = k < t.heads && next ? next.cells.reduce((m, c) => Math.max(m, Math.min(c.h, 40)), 0) + 2 * CELL_PAD.v : 0;
      this.row(t, row, keep, repeat && k >= t.heads ? heads : null);
    });
  }
  repeatHeads(t, heads) {
    if (heads) { for (const r of heads) this.row(t, r, 0, null); this.fresh = true; }
  }
  /** A row on this page; a row taller than the space left goes on, line by line, on the next pages. */
  row(t, row, keep = 0, heads = null) {
    const full = row.cells.reduce((m, c) => Math.max(m, c.h), 0) + 2 * CELL_PAD.v;
    const fullPage = this.bottom - MARGIN.top;
    if (!this.top && (this.gap ? this.y + this.gap : this.y) + full + keep > this.bottom + 0.01 && full <= fullPage) { this.newPage(); this.repeatHeads(t, heads); }
    if (!this.top) { this.y += this.gap; }
    this.gap = 0;
    const idx = row.cells.map(() => 0);
    let first = true;
    for (;;) {
      const avail = this.bottom - this.y - 2 * CELL_PAD.v;
      let used = 0;
      const ends = row.cells.map((c, k) => {
        let i = idx[k], start = i < c.lines.length ? c.lines[i].y : 0, end = i;
        while (end < c.lines.length && c.lines[end].y + c.lines[end].h - start <= avail + 0.01) end++;
        // a line taller than a whole page is placed anyway (nothing else could)
        if (end === i && i < c.lines.length && (this.top || this.fresh)) end = i + 1;
        if (end > i) used = Math.max(used, c.lines[end - 1].y + c.lines[end - 1].h - start);
        return end;
      });
      const done = row.cells.every((c, k) => ends[k] >= c.lines.length);
      if (!done && used === 0 && !this.top && !this.fresh) { this.newPage(); this.repeatHeads(t, heads); continue; }
      const h = (done ? Math.max(used, ...row.cells.map((c, k) => idx[k] >= c.lines.length ? 0 : c.h - c.lines[idx[k]].y)) : avail) + 2 * CELL_PAD.v;
      const top = this.y;
      row.cells.forEach((c, k) => {
        const start = idx[k] < c.lines.length ? c.lines[idx[k]].y : 0;
        for (let i = idx[k]; i < ends[k]; i++) {
          const l = c.lines[i];
          l.line.draw(this.ctx, MARGIN.left + t.dx + c.x + CELL_PAD.h + l.dx, top + CELL_PAD.v + (l.y - start));
        }
        this.cellBox(t, c.x, c.w, top, h, { top: true, bottom: !c.spansDown || !done });
        idx[k] = ends[k];
      });
      for (const m of row.merged) this.cellBox(t, m.x, m.w, top, h, { top: !first, bottom: m.last || !done });
      this.y = top + h; this.top = false; this.fresh = false;
      if (done) return;
      first = false;
      this.newPage();
      this.repeatHeads(t, heads);
    }
  }
  cellBox(t, x, w, top, h, o) {
    const p = this.page, x0 = MARGIN.left + t.dx + x, yb = PAGE.h - top - h, yt = PAGE.h - top, c = toRgb(BORDER), th = 0.75;
    p.drawLine({ start: { x: x0, y: yb }, end: { x: x0, y: yt }, thickness: th, color: c });
    p.drawLine({ start: { x: x0 + w, y: yb }, end: { x: x0 + w, y: yt }, thickness: th, color: c });
    if (o.bottom) p.drawLine({ start: { x: x0, y: yb }, end: { x: x0 + w, y: yb }, thickness: th, color: c });
    if (o.top) p.drawLine({ start: { x: x0, y: yt }, end: { x: x0 + w, y: yt }, thickness: th, color: c });
  }
}

/**
 * The document's HTML -> a PDF (Buffer).
 * opts: { title, lang ('uz' | 'ru' | ...), pageNumbers (true) }
 */
async function htmlToPdf(html, opts = {}) {
  const F = loadFaces();
  const clean = cleanHtml(html || '');
  const $ = cheerio.load(`<div id="__r">${clean}</div>`);
  const base = { fam: 'sans', size: BASE_SIZE, b: false, i: false };
  const items = layoutBlocks(F, $, $('#__r').contents(), { width: CONTENT_W, dx: 0, st: base, line: BASE_LINE, depth: 0 });

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const title = String(opts.title || 'Hujjat').slice(0, 200);
  doc.setTitle(title, { showInWindowTitleBar: true });
  doc.setLanguage(opts.lang === 'ru' ? 'ru' : opts.lang === 'en' ? 'en' : 'uz');
  doc.setCreator('JuristAI');
  doc.setProducer('JuristAI');

  const pager = new Pager(doc, F);
  // every face is embedded as a subset: only the letters the document uses go into the file
  const embed = async key => {
    if (!pager.embedded.has(key)) pager.embedded.set(key, await doc.embedFont(F[key].bytes, { subset: true }));
    return pager.embedded.get(key);
  };
  // the faces are known only while drawing: embed them all lazily but before any drawing (draw is sync)
  const keys = new Set(['sans-0']);
  collectFaces($, $('#__r'), base, keys);
  for (const k of keys) await embed(k);
  pager.ctx.font = st => pager.embedded.get(faceKey(st)) || pager.embedded.get(`${st.fam}-0`) || pager.embedded.get('sans-0');

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.gap !== undefined) { pager.gap = Math.max(pager.gap, it.gap); continue; }
    if (it.pagebreak) { pager.newPage(); continue; }
    if (it.table) { pager.table(it.table); continue; }
    if (it.line) {
      let next = null;
      for (let j = i + 1; j < items.length; j++) { if (items[j].line) { next = items[j].line; break; } if (items[j].table || items[j].pagebreak) break; }
      pager.line(it, next);
    }
  }

  if (opts.pageNumbers !== false) {
    const font = pager.embedded.get('sans-0'), size = 10;
    pager.pages.forEach((p, k) => {
      const t = String(k + 1), w = font.widthOfTextAtSize(t, size);
      p.drawText(t, { x: (PAGE.w - w) / 2, y: FOOTER_BASELINE, size, font, color: rgb(0.25, 0.25, 0.25) });
    });
  }
  return Buffer.from(await doc.save());
}

/** The faces the document's text uses, read from its markup (bold / italic / font family). */
function collectFaces($, $root, base, keys) {
  const walk = (nodes, st) => {
    nodes.each((_, n) => {
      if (n.type === 'text') { if (/\S/u.test(n.data)) keys.add(faceKey(st)); return; }
      if (n.type !== 'tag') return;
      const name = n.name.toLowerCase();
      let s = st;
      if (BLOCK_STYLE[name] && BLOCK_STYLE[name].bold) s = Object.assign({}, s, { b: true });
      if (BLOCK_STYLE[name]) s = inlineStyle(name, n.attribs || {}, s);
      if (name === 'th') s = Object.assign({}, s, { b: true });
      if (!BLOCK_TAGS.has(name)) s = inlineStyle(name, n.attribs || {}, s);
      keys.add(`${s.fam}-0`);
      walk($(n).contents(), s);
    });
  };
  walk($root.contents(), base);
}

const PDF_MIME = 'application/pdf';

module.exports = { htmlToPdf, PDF_MIME, _test: { unitsOf, breakLines, loadFaces, familyOf, markerText } };
