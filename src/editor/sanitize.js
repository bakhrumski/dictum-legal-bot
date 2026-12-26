'use strict';

/**
 * The document editor's HTML (D1, docs/design/hujjat-muharriri.md): only what
 * the editor itself writes is kept - paragraphs, headings, lists, tables,
 * quotes, rules, line breaks, bold / italic / underline / strike / sup / sub,
 * links (http, https, mailto), and inline colour, background, font family,
 * font size and alignment, and (U5a) a paragraph's line spacing (1, 1.15, 1.5,
 * 2) and left indent (1.25 cm steps, <= 10 cm) and a page break
 * (<hr data-page-break>). Everything else (scripts, event attributes, images,
 * iframes, unknown styles) is dropped, its text kept. Used on every save,
 * import and export, so a stored document never holds markup the editor did
 * not make.
 */

const cheerio = require('cheerio');

const BLOCK = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'hr', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'colgroup', 'col']);
const INLINE = new Set(['strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del', 'sup', 'sub', 'span', 'mark', 'a', 'br']);
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'head', 'title', 'meta', 'link', 'img', 'video', 'audio', 'canvas', 'form', 'input', 'button', 'select', 'textarea']);
const RENAME = { b: 'strong', i: 'em', strike: 's', del: 's', h5: 'h4', h6: 'h4', div: 'p', section: 'p', article: 'p' };

// U5a: the tags the editor writes line spacing and indent on
const LINE_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4']);
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/iu;
// a font list: each name bare or wholly in quotes (a stray quote drops it; cheerio 1.x gives decoded attributes)
const FONT_NAME = String.raw`\s*(?:[\p{L}\p{N} -]+|'[\p{L}\p{N} -]+'|"[\p{L}\p{N} -]+")\s*`;
const FONT = new RegExp(`^(?=.{1,80}$)${FONT_NAME}(?:,${FONT_NAME})*$`, 'u');
const SIZE = /^\d{1,2}(\.\d)?(px|pt)$/u;

/** The inline style the editor writes, kept property by property; anything else dropped. */
function cleanStyle(style, tag) {
  const out = [];
  for (const part of String(style || '').split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    const v = part.slice(i + 1).trim().replace(/\s*!important$/u, '');
    if ((k === 'color' || k === 'background-color') && COLOR.test(v)) out.push(`${k}: ${v}`);
    // attribute values are written as they are (decodeEntities off), so no double quote may reach one
    else if (k === 'font-family' && FONT.test(v)) out.push(`${k}: ${v.replace(/"/gu, "'")}`);
    else if (k === 'font-size' && SIZE.test(v)) out.push(`${k}: ${v}`);
    else if (k === 'text-align' && /^(left|center|right|justify)$/u.test(v) && BLOCK.has(tag)) out.push(`${k}: ${v}`);
    else if (k === 'line-height' && LINE_TAGS.has(tag) && /^(1|1\.15|1\.5|2)$/u.test(v)) out.push(`${k}: ${v}`);
    else if (k === 'margin-left' && LINE_TAGS.has(tag) && /^(\d(\.\d{1,2})?|10)cm$/u.test(v) && parseFloat(v) <= 10) out.push(`${k}: ${v}`);
  }
  return out.join('; ');
}

const CONTENT_TYPES = new Set(['text', 'tag', 'script', 'style']);

function stripNonContent(node) {
  if (!node || !Array.isArray(node.children)) return;
  node.children = node.children.filter((c) => CONTENT_TYPES.has(c.type));
  node.children.forEach((c, i, all) => {
    c.prev = all[i - 1] || null;
    c.next = all[i + 1] || null;
    stripNonContent(c);
  });
}

function cleanHtml(html, { maxChars = 2000000 } = {}) {
  const src = String(html || '').slice(0, maxChars);
  // decodeEntities off: letters stay letters (not &#x...;) and escaped text stays escaped - never turned into markup
  const $ = cheerio.load(`<div id="__r">${src}</div>`, { decodeEntities: false });
  const root = $('#__r');
  // A comment, <!...>, <?...?> or CDATA is kept raw by the parser and written back as is; a browser reads
  // some of them differently (`<!-->` closes at once), so `<!--><img onerror=...>-->` would come back as live
  // markup. A document never needs them: they go before the tags are checked.
  stripNonContent(root[0]);
  root.find('*').each((_, el) => {
    // a <script> / <style> is its own node type in the parser, not 'tag'
    if (el.type !== 'tag' && el.type !== 'script' && el.type !== 'style') return;
    let name = el.name.toLowerCase();
    if (DROP.has(name)) { $(el).remove(); return; }
    if (RENAME[name]) { el.name = RENAME[name]; name = el.name; }
    if (!BLOCK.has(name) && !INLINE.has(name)) { $(el).replaceWith($(el).contents()); return; }
    const keep = {};
    const style = cleanStyle(el.attribs && el.attribs.style, name);
    if (style) keep.style = style;
    if (name === 'a') {
      const href = String((el.attribs && el.attribs.href) || '').trim();
      if (/^(https?:\/\/|mailto:)[^\s"'<>`]+$/iu.test(href)) { keep.href = href; keep.rel = 'noopener noreferrer'; keep.target = '_blank'; }
    }
    if ((name === 'td' || name === 'th') && el.attribs) {
      for (const a of ['colspan', 'rowspan']) if (/^\d{1,2}$/u.test(String(el.attribs[a] || ''))) keep[a] = el.attribs[a];
    }
    if (name === 'mark' && el.attribs && COLOR.test(String(el.attribs['data-color'] || ''))) keep['data-color'] = el.attribs['data-color'];
    // a comment's anchor (D2, src/editor/comments.js): the comment's id only
    if (name === 'span' && el.attribs && /^[0-9a-f-]{36}$/iu.test(String(el.attribs['data-comment'] || ''))) keep['data-comment'] = el.attribs['data-comment'];
    if (name === 'hr' && el.attribs && el.attribs['data-page-break'] != null) keep['data-page-break'] = '1';
    if (name === 'ol' && el.attribs && /^\d{1,4}$/u.test(String(el.attribs.start || ''))) keep.start = el.attribs.start;
    el.attribs = keep;
  });
  return root.html() || '';
}

/** Plain text of a document's HTML (its size, checks and AI input). */
function textOf(html) {
  const $ = cheerio.load(`<div id="__r">${String(html || '')}</div>`);
  $('#__r').find('p, h1, h2, h3, h4, li, tr, blockquote, br').each((_, el) => { $(el).append('\n'); });
  return $('#__r').text().replace(/ /gu, ' ').replace(/[ \t]+\n/gu, '\n').replace(/\n{3,}/gu, '\n\n').trim();
}

const esc = s => String(s).replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');

// One table row of our DOCX reader (src/ocr/docx-text.js):
//   ⟦Jadval 2 · sarlavha⟧ № ¦ Ish ¦ Muddat            (header rows joined by ⟨/⟩)
//   ⟦Jadval 2 · bo'lim⟧ Sotuv jarayoni                  (a section across the table)
//   ⟦Jadval 2 · 4-qator · Sotuv⟧ ⟨№⟩ 5 ¦ ⟨Ish⟩ … ¦ ⟨Muddat⟩ ⟨↑ mart⟩
const TABLE_LINE = /^⟦Jadval (\d+) · ([^⟧\n]*)⟧ ?(.*)$/u;
const EMPTY_CELL = /^⟨(bo'sh|bo‘sh)⟩$/u;

/** A cell's value without the reader's label, merge and empty marks. */
function cellValue(raw) {
  let v = String(raw || '').trim().replace(/^⟨[^⟩\n]*⟩ ?/u, '');
  if (EMPTY_CELL.test(v)) return '';
  const merged = /^⟨↑ ?([^⟩\n]*)⟩$/u.exec(v);
  if (merged) v = merged[1];
  return v.replace(/[⟦⟧⟨⟩]/gu, '').trim();
}

/** The table rows of one ⟦Jadval N⟧ run -> a <table> (header cells as <th>). */
function tableHtml(rows) {
  const parsed = rows.map(({ kind, rest }) => {
    if (/^sarlavha$/u.test(kind)) return rest.split(' ⟨/⟩ ').map(r => ({ head: true, cells: r.split(' ¦ ').map(cellValue) }));
    if (/^bo['‘]lim$/u.test(kind)) return [{ section: cellValue(rest) }];
    const cells = rest.replace(/ ?⟨qator bo['‘]sh⟩$/u, '').split(' ¦ ').map(cellValue);
    return [{ cells }];
  }).flat();
  const cols = Math.max(1, ...parsed.map(r => (r.cells ? r.cells.length : 1)));
  const trs = parsed.map(r => {
    if (r.section != null) return `<tr><td colspan="${Math.min(cols, 99)}"><strong>${esc(r.section)}</strong></td></tr>`;
    const tag = r.head ? 'th' : 'td';
    const cells = r.cells.concat(Array(cols - r.cells.length).fill(''));
    return `<tr>${cells.map(c => `<${tag}>${c ? esc(c) : ''}</${tag}>`).join('')}</tr>`;
  });
  return `<table><tbody>${trs.join('')}</tbody></table>`;
}

// a line that starts a clause of its own: "1.", "2.3.", "1)", "а)", "a)", "-", "•", "§ 4", "5-modda"
const NEW_CLAUSE = /^(\d{1,3}(\.\d{1,3})*[.)]\s|[\p{Ll}]\)\s|[-–—•▪·]\s|§\s?\d|\d{1,3}-(modda|band|bob|bo['‘]lim)\b|(\d{1,3}-)?(MODDA|BOB)\b|Статья\s\d|Глава\s\d)/u;
// a heading in capitals ("IJARA SHARTNOMASI", "ДОГОВОР АРЕНДЫ"): at least two capital letters, no small ones
const CAPS_LINE = t => /\p{Lu}.*\p{Lu}/u.test(t) && !/\p{Ll}/u.test(t) && t.length <= 160;

/**
 * Plain text (a library document, a text PDF) -> paragraphs; page marks of
 * our readers removed, and the tables of our DOCX reader turned back into
 * tables (they used to show as "Jadval 1 · sarlavha № ¦ ..." text). A
 * numbered clause, a dash item or a heading in capitals starts its own
 * paragraph instead of joining the one above with a line break.
 */
function textToHtml(text) {
  const lines = String(text || '').replace(/\r\n?/gu, '\n')
    .replace(/^\s*=== PAGE \d+ ===\s*$/gmu, '')
    .replace(/\[Sahifa \d+\]/gu, '')
    .split('\n');
  const out = []; let para = []; let table = null;
  const flush = () => { if (para.length) { out.push(`<p>${para.map(esc).join('<br>')}</p>`); para = []; } };
  const endTable = () => { if (table) { out.push(tableHtml(table.rows)); table = null; } };
  for (const l of lines) {
    const row = TABLE_LINE.exec(l.trim());
    if (row) {
      flush();
      if (table && table.n !== row[1]) endTable();
      if (!table) table = { n: row[1], rows: [] };
      table.rows.push({ kind: row[2].replace(/ · .*$/u, '').trim(), rest: row[3] || '' });
      continue;
    }
    endTable();
    const t = l.replace(/⟦[^⟧\n]*⟧ ?/gu, '').replace(/[⟦⟧⟨⟩]/gu, '').trim();
    if (!t) { flush(); continue; }
    if (NEW_CLAUSE.test(t) || CAPS_LINE(t)) flush();
    para.push(t);
    if (/[.;:!?»"]$/u.test(t) || CAPS_LINE(t)) flush();
  }
  flush(); endTable();
  return out.join('') || '<p></p>';
}

module.exports = { cleanHtml, cleanStyle, textOf, textToHtml };
