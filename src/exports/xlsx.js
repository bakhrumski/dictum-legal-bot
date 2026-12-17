'use strict';
/**
 * A small .xlsx writer and reader on JSZip (audit: package majors, replaces
 * the `xlsx` package, whose npm releases stopped at a version with open
 * advisories).
 *
 * writeXlsx: every cell is text (an inline string) or a plain number, never a
 * formula, so a value like "=HYPERLINK(...)" stays words. Column widths and an
 * optional filter on the header row.
 *
 * readXlsx: the cells of each sheet as rows of strings (a formula gives its
 * cached result, never the formula). Used by the eval sheet script and tests.
 */
const JSZip = require('jszip');

const MAX_CELL = 32767; // Excel's own limit on a cell's text
// characters XML 1.0 cannot hold, and lone surrogates
const BAD_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/gu;
const xml = s => String(s).replace(BAD_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 -> A, 25 -> Z, 26 -> AA */
function colName(i) {
  let s = '';
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** A sheet name Excel accepts: no []:*?/\ , at most 31 characters, unique. */
function sheetName(name, used) {
  let base = String(name == null ? '' : name).replace(BAD_XML, '').replace(/[[\]:*?/\\]/gu, ' ').replace(/^'+|'+$/gu, '').trim().slice(0, 31) || 'Sheet';
  let out = base, k = 2;
  while (used.has(out.toLowerCase())) { const tail = ` (${k++})`; out = base.slice(0, 31 - tail.length) + tail; }
  used.add(out.toLowerCase());
  return out;
}

function cellXml(ref, v) {
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`;
  const s = String(v == null ? '' : v).slice(0, MAX_CELL);
  if (!s) return '';
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(s)}</t></is></c>`;
}

function sheetXml({ rows = [], widths = [], filter = false }) {
  const width = rows.reduce((m, r) => Math.max(m, (r || []).length), 0);
  const cols = widths.length
    ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(1, Math.min(255, Number(w) || 10))}" customWidth="1"/>`).join('')}</cols>`
    : '';
  const data = rows.map((r, i) => `<row r="${i + 1}">${(r || []).map((v, j) => cellXml(colName(j) + (i + 1), v)).join('')}</row>`).join('');
  const ref = width ? `A1:${colName(width - 1)}${Math.max(1, rows.length)}` : 'A1';
  const auto = filter && rows.length > 1 && width ? `<autoFilter ref="${ref}"/>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="${ref}"/>${cols}<sheetData>${data}</sheetData>${auto}</worksheet>`;
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

/**
 * sheets: [{ name, rows: [[cell, ...], ...], widths?: [chars, ...], filter?: bool }]
 * -> Promise<Buffer> of an .xlsx file.
 */
async function writeXlsx(sheets) {
  const list = (Array.isArray(sheets) ? sheets : []).filter(Boolean);
  if (!list.length) throw new Error('xlsx: no sheets');
  const used = new Set();
  const names = list.map(s => sheetName(s.name, used));
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  // a filter needs its hidden defined name for Excel to keep it
  const defined = list.map((s, i) => ({ s, i })).filter(({ s }) => s.filter && (s.rows || []).length > 1 && (s.rows[0] || []).length)
    .map(({ s, i }) => {
      const width = s.rows.reduce((m, r) => Math.max(m, (r || []).length), 0);
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(names[i]).replace(/'/g, "''")}'!$A$1:$${colName(width - 1)}$${s.rows.length}</definedName>`;
    });
  zip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
    + names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets>'
    + (defined.length ? `<definedNames>${defined.join('')}</definedNames>` : '') + '</workbook>');
  zip.file('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  zip.file('xl/styles.xml', STYLES);
  list.forEach((s, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

/** rows of objects -> header row from the first object's keys, then the values (json_to_sheet's shape) */
function objectRows(objects) {
  const list = Array.isArray(objects) ? objects : [];
  const keys = list.length ? Object.keys(list[0]) : [];
  return [keys, ...list.map(o => keys.map(k => o[k]))];
}

// ---- reading ----

const unxml = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/giu, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n <= 0x10FFFF ? String.fromCodePoint(n) : ''; }
  return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()];
});
// the text of an <si> or <is>: its <t> pieces, rich-text runs included, phonetic runs left out
const textOf = x => unxml((String(x).replace(/<rPh\b[\s\S]*?<\/rPh>/gu, '').match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>|<t(?:\s[^>]*)?\/>/gu) || [])
  .map(t => (t.endsWith('/>') ? '' : t.replace(/^<t(?:\s[^>]*)?>/u, '').replace(/<\/t>$/u, ''))).join(''));
const attrOf = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`, 'u').exec(tag); return m ? unxml(m[1]) : null; };

/**
 * buf: an .xlsx file's bytes. -> { names: [...], sheets: { name: [[string, ...], ...] } }
 * Each row is as wide as the sheet's widest row (missing cells ''); empty rows at the end are dropped.
 */
async function readXlsx(buf, { maxCells = 500000 } = {}) {
  const zip = await JSZip.loadAsync(buf);
  const read = async p => { const f = zip.file(p); return f ? f.async('string') : null; };
  const wbXml = await read('xl/workbook.xml');
  if (!wbXml) throw new Error('xlsx: not a workbook');
  const rels = (await read('xl/_rels/workbook.xml.rels')) || '';
  const target = {};
  for (const r of rels.match(/<Relationship\b[^>]*>/gu) || []) {
    const id = attrOf(r, 'Id'), t = attrOf(r, 'Target');
    if (id && t) target[id] = t.startsWith('/') ? t.slice(1) : `xl/${t}`.replace(/\/\.\//gu, '/');
  }
  const shared = ((await read('xl/sharedStrings.xml')) || '').match(/<si\b[\s\S]*?<\/si>|<si\s*\/>/gu) || [];
  const strings = shared.map(textOf);
  const out = { names: [], sheets: {} };
  let cells = 0;
  for (const s of wbXml.match(/<sheet\b[^>]*>/gu) || []) {
    const name = attrOf(s, 'name');
    const path = target[attrOf(s, 'r:id')];
    const x = path ? await read(path) : null;
    if (name == null || x == null) continue;
    const rows = [];
    let width = 0;
    for (const row of x.match(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/gu) || []) {
      const rn = parseInt(attrOf(row.slice(0, row.indexOf('>') + 1), 'r'), 10) || rows.length + 1;
      const vals = [];
      let next = 0;
      for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/gu) || []) {
        if (++cells > maxCells) throw new Error('xlsx: too many cells');
        const head = c.slice(0, c.indexOf('>') + 1);
        const ref = attrOf(head, 'r');
        const col = ref ? colIndex(ref.replace(/\d+$/u, '')) : next;
        next = col + 1;
        const t = attrOf(head, 't');
        const v = (/<v>([\s\S]*?)<\/v>/u.exec(c) || [])[1];
        let text = '';
        if (t === 'inlineStr') text = textOf((/<is>[\s\S]*?<\/is>/u.exec(c) || [''])[0]);
        else if (t === 's') text = v == null ? '' : (strings[parseInt(v, 10)] || '');
        else if (t === 'b') text = v === '1' ? 'TRUE' : (v == null ? '' : 'FALSE');
        else text = v == null ? '' : unxml(v);
        if (col >= 0 && col < 16384) vals[col] = text;
      }
      rows[rn - 1] = vals;
      width = Math.max(width, vals.length);
    }
    const full = [];
    for (let i = 0; i < rows.length; i++) full.push(Array.from({ length: width }, (_, j) => (rows[i] && rows[i][j] != null ? rows[i][j] : '')));
    while (full.length && full[full.length - 1].every(v => v === '')) full.pop();
    out.names.push(name);
    out.sheets[name] = full;
  }
  return out;
}

module.exports = { writeXlsx, readXlsx, objectRows, colName, sheetName };
