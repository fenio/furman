import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeRows } from '../src/lib/utils/table.ts';

const column = (values) => values.map((value) => [value]);
const sorted = (values, direction = 'asc') => arrangeRows(column(values), '', 0, direction).map((row) => row[0]);

test('numbers sort by value, with empty cells last in both directions', () => {
  assert.deepEqual(sorted(['10', null, '-2', ' 9', '', '1.5']), ['-2', '1.5', ' 9', '10', null, '']);
  assert.deepEqual(sorted(['10', null, '-2', '9'], 'desc'), ['10', '9', '-2', null]);
  assert.deepEqual(sorted(['9007199254740993', '9007199254740992']), ['9007199254740992', '9007199254740993']);
});

test('mixed columns sort as text', () => {
  assert.deepEqual(sorted(['file10', 'File2', '7']), ['7', 'File2', 'file10']);
});

test('filtering ignores case, skips missing cells and leaves the original rows alone', () => {
  const rows = [['b', 'Two'], ['a'], ['c', null]];
  assert.deepEqual(arrangeRows(rows, 'TWO', null, 'asc'), [['b', 'Two']]);
  assert.deepEqual(arrangeRows(rows, '', 0, 'asc').map((row) => row[0]), ['a', 'b', 'c']);
  assert.deepEqual(rows.map((row) => row[0]), ['b', 'a', 'c']);
});
