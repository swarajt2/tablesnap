import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import Core from './extension/lib/core.js';

// 1. Span expansion (colspan + rowspan)
const raw = [
  [{ text: 'Region', colspan: 1, rowspan: 2 }, { text: 'Q1 Sales', colspan: 2, rowspan: 1 }],
  [{ text: 'Revenue' }, { text: 'Growth' }],
  [{ text: 'APAC' }, { text: '$1,240.50' }, { text: '12.5%' }],
  [{ text: '' }, { text: '   ' }, { text: '' }],
  [{ text: 'EMEA' }, { text: '€980' }, { text: '-3%' }],
];

const expanded = Core.expandSpanGrid(raw, { normalizeNumbers: true, dropEmptyRows: true });
assert.equal(expanded.length, 4);
assert.deepEqual(expanded[0], ['Region', 'Q1 Sales', 'Q1 Sales']);
assert.deepEqual(expanded[1], ['Region', 'Revenue', 'Growth']);
assert.deepEqual(expanded[2], ['APAC', '1240.5', '0.125']);
assert.deepEqual(expanded[3], ['EMEA', '980', '-0.03']);

// 2. Column filtering
const filtered = Core.filterColumns(expanded, [0, 2]);
assert.deepEqual(filtered[2], ['APAC', '0.125']);

// 3. Free vs Pro row capping
const bigRows = [['ID', 'Val'], ...Array.from({ length: 80 }, (_, i) => [String(i + 1), String(i * 10)])];
const freeCap = Core.applyRowLimit(bigRows, false);
assert.equal(freeCap.truncated, true);
assert.equal(freeCap.rows.length, 51); // header + 50
const proCap = Core.applyRowLimit(bigRows, true);
assert.equal(proCap.truncated, false);
assert.equal(proCap.rows.length, 81);

// 4. CSV, TSV, Markdown, JSON formatting
const csv = Core.toCSV([['Name', 'Note'], ['Acme, Inc.', 'Said "hi"\nnow']], true);
assert.ok(csv.startsWith('\uFEFF'));
assert.ok(csv.includes('"Acme, Inc.","Said ""hi""\nnow"'));

const tsv = Core.toTSV([['A', 'B'], ['1\t2', '3\n4']]);
assert.equal(tsv, 'A\tB\n1 2\t3 4');

const md = Core.toMarkdown([['Col|1', 'Col2'], ['x', 'y|z']]);
assert.ok(md.includes('| Col\\|1 | Col2 |'));
assert.ok(md.includes('| x | y\\|z |'));

const json = JSON.parse(Core.toJSON([['Name', 'Name', ''], ['Alice', 'Bob', '42']]));
assert.deepEqual(json, [{ Name: 'Alice', Name_2: 'Bob', col_3: '42' }]);

// 5. Real OpenXML .xlsx verification via Python zipfile + ElementTree
const xlsxBytes = Core.toXLSX([
  { name: 'Sales / Q1*', rows: [['Region', 'Revenue', 'Growth'], ['APAC', '1240.5', '0.125'], ['EMEA', '980', '-0.03']] },
  { name: 'Summary', rows: [['Metric', 'Value'], ['Total', '2220.5']] },
]);
const tmpXlsx = '/tmp/tablesnap-test.xlsx';
fs.writeFileSync(tmpXlsx, xlsxBytes);

const pyCheck = execFileSync('python3', ['-c', `
import zipfile, xml.etree.ElementTree as ET
with zipfile.ZipFile('${tmpXlsx}', 'r') as z:
    assert z.testzip() is None, 'CRC check failed'
    names = set(z.namelist())
    for req in ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']:
        assert req in names, f'Missing {req}'
    for n in names:
        ET.fromstring(z.read(n))
    s1 = z.read('xl/worksheets/sheet1.xml').decode()
    assert '<v>1240.5</v>' in s1, 'Numeric cell missing'
    assert 's="1"' in s1, 'Header bold style missing'
print('XLSX_OK')
`], { encoding: 'utf8' });
assert.equal(pyCheck.trim(), 'XLSX_OK');
fs.unlinkSync(tmpXlsx);

console.log('ALL TABLESNAP TESTS PASSED');
