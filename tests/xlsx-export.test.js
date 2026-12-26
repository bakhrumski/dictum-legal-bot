'use strict';

/**
 * Our own .xlsx writer and reader (src/exports/xlsx.js; audit: package majors,
 * replaces the `xlsx` package). The writer gives text or plain numbers, never
 * formulas; the reader gets them back. No network.
 *
 *   node tests/xlsx-export.test.js
 */

const assert = require('assert');
const JSZip = require('jszip');
const { writeXlsx, readXlsx, objectRows, colName, sheetName } = require('../src/exports/xlsx');

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n    ${e.stack}`); failed++; }
}

(async () => {
  await test('column names: A, Z, AA, AZ, BA, ZZ, AAA', () => {
    assert.deepStrictEqual([0, 25, 26, 51, 52, 701, 702].map(colName), ['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
  });

  await test('sheet names: forbidden characters go, 31 characters at most, repeats get a number', () => {
    const used = new Set();
    assert.strictEqual(sheetName('a/b:c?', used), 'a b c');
    assert.strictEqual(sheetName('A B C', used), 'A B C (2)');
    assert.strictEqual(sheetName('x'.repeat(40), used).length, 31);
    assert.strictEqual(sheetName('', used), 'Sheet');
  });

  await test('out and back: text, numbers, empty cells, Cyrillic and emoji, line breaks, two sheets', async () => {
    const buf = await writeXlsx([
      { name: 'Bir', rows: [['ID', 'Matn', 'Son'], ['1', "Shartnoma 'Alfa' <&> \"Beta\"", 42], ['2', 'Ҳуқуқ 📄\nikkinchi qator', null]], widths: [6, 40, 8], filter: true },
      { name: 'Ikki', rows: [['yolg\'iz']] },
    ]);
    const wb = await readXlsx(buf);
    assert.deepStrictEqual(wb.names, ['Bir', 'Ikki']);
    assert.deepStrictEqual(wb.sheets.Bir, [['ID', 'Matn', 'Son'], ['1', "Shartnoma 'Alfa' <&> \"Beta\"", '42'], ['2', 'Ҳуқуқ 📄\nikkinchi qator', '']]);
    assert.deepStrictEqual(wb.sheets.Ikki, [["yolg'iz"]]);
  });

  await test('a value starting with "=" is written as text, never a formula', async () => {
    const buf = await writeXlsx([{ name: 'S', rows: [['=HYPERLINK("http://x")', '+1', '-2', '@SUM(A1)']] }]);
    const sheet = await (await JSZip.loadAsync(buf)).file('xl/worksheets/sheet1.xml').async('string');
    assert.ok(!/<f[ >]/u.test(sheet), 'no <f> element');
    assert.strictEqual((sheet.match(/t="inlineStr"/gu) || []).length, 4);
    assert.deepStrictEqual((await readXlsx(buf)).sheets.S[0], ['=HYPERLINK("http://x")', '+1', '-2', '@SUM(A1)']);
  });

  await test('characters XML cannot hold are dropped; a cell keeps at most 32767 characters', async () => {
    const buf = await writeXlsx([{ name: 'S', rows: [['a\u0000b\u0007c\uD800d', 'x'.repeat(40000)]] }]);
    const r = (await readXlsx(buf)).sheets.S[0];
    assert.strictEqual(r[0], 'abcd');
    assert.strictEqual(r[1].length, 32767);
  });

  await test('widths and the header filter are in the file, with the hidden name Excel needs', async () => {
    const buf = await writeXlsx([{ name: "Ish'lar", rows: [['a', 'b', 'c'], ['1', '2', '3']], widths: [30, 5], filter: true }]);
    const zip = await JSZip.loadAsync(buf);
    const sheet = await zip.file('xl/worksheets/sheet1.xml').async('string');
    assert.ok(sheet.includes('<col min="1" max="1" width="30" customWidth="1"/>'));
    assert.ok(sheet.includes('<autoFilter ref="A1:C2"/>'));
    const book = await zip.file('xl/workbook.xml').async('string');
    assert.ok(book.includes(`<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Ish''lar'!$A$1:$C$2</definedName>`));
  });

  await test('objectRows: a header from the keys, then the values', () => {
    assert.deepStrictEqual(objectRows([{ ID: 1, Ism: 'A' }, { ID: 2, Ism: 'B' }]), [['ID', 'Ism'], [1, 'A'], [2, 'B']]);
    assert.deepStrictEqual(objectRows([]), [[]]);
  });

  await test('the reader takes shared strings with rich text, and leaves phonetic runs out', async () => {
    const zip = new JSZip();
    zip.file('xl/workbook.xml', '<workbook xmlns:r="r"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>');
    zip.file('xl/_rels/workbook.xml.rels', '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>');
    zip.file('xl/sharedStrings.xml', '<sst><si><t>bir</t></si><si><r><t>ik</t></r><r><t xml:space="preserve">ki </t></r><rPh><t>X</t></rPh></si></sst>');
    zip.file('xl/worksheets/sheet1.xml', '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="3"><c r="B3"><f>1+1</f><v>2</v></c></row></sheetData></worksheet>');
    const wb = await readXlsx(await zip.generateAsync({ type: 'nodebuffer' }));
    assert.deepStrictEqual(wb.sheets.S, [['bir', '', 'ikki '], ['', '', ''], ['', '2', '']]);
  });

  await test('no sheets is an error, and a file that is not a workbook is refused', async () => {
    await assert.rejects(() => writeXlsx([]), /no sheets/u);
    const zip = new JSZip(); zip.file('a.txt', 'x');
    await assert.rejects(async () => readXlsx(await zip.generateAsync({ type: 'nodebuffer' })), /not a workbook/u);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
})();
