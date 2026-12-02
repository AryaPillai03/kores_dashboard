import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as XLSX from 'xlsx';
import { parseExcelWorkbook } from '../src/utils/excelParser.js';

test('BL release date does not replace the bill of lading number', () => {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Container No', 'BL NO & date', 'BL Released date', 'Carrier', 'ETD', 'Actual Sailing date'],
    ['BMOU1678606', 'KLPNSAZLO0334', 46276, 'RCL Line', 46270, 46271],
    ['CAIU2618197', 'HLCU1234567', 46167, 'Hapag Line', 46160, 46161],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'SAN LUIS POTOSI MX');

  const result = parseExcelWorkbook(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }));
  const first = result.shipments.find(shipment => shipment.containerNumber === 'BMOU1678606');
  assert.ok(first);
  assert.equal(first.billOfLading, 'KLPNSAZLO0334');
  assert.equal(first.billOfLadingReleaseDate.toISOString().slice(0, 10), '2026-09-10');
});
