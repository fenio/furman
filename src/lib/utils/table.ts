import type { SortDirection, TablePreview } from '#lib/types/index.js';

type Row = TablePreview['rows'][number];

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Rows containing `filter`, sorted by `column` (file order when null); empty cells go last. */
export function arrangeRows(rows: Row[], filter: string, column: number | null, direction: SortDirection): Row[] {
  const query = filter.toLowerCase();
  const found = query ? rows.filter((row) => row.some((cell) => cell?.toLowerCase().includes(query))) : rows;
  if (column === null) return found;

  // Surrounding spaces are common in CSV and should not make a cell count as text.
  const value = (row: Row) => row[column]?.trim() ?? '';
  const numeric = found.every((row) => value(row) === '' || Number.isFinite(Number(value(row))));
  const sign = direction === 'asc' ? 1 : -1;
  return [...found].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (!x || !y) return Number(!x) - Number(!y);
    // The collator separates integers too large for exact numbers.
    return sign * ((numeric && Number(x) - Number(y)) || collator.compare(x, y));
  });
}
