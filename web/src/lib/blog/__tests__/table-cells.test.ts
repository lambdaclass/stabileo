import { describe, expect, it } from 'vitest';
import { isTextColumn } from '../table-cells';
import { cypecadAlternativePage } from '../pages/cypecad-alternative';

const rows = [
  ['Slabs', '504 m² × 0.15 m × 25 kN/m³', '1,890.00'],
  ['Total', '', '5,474.41'],
  ['Stairs', 'Reactions of the flights on the beams', '135.61'],
];

describe('alignment of a table header', () => {
  it('follows a column of sentences, blanks aside', () => {
    expect(isTextColumn(rows, 1)).toBe(true);
  });

  it('stays with the figures in a column that has any', () => {
    expect(isTextColumn(rows, 2)).toBe(false);
    expect(isTextColumn([...rows, ['Beams', '810.00', '810.00']], 1)).toBe(false);
  });

  it('leaves an empty or missing column as it was', () => {
    expect(isTextColumn([['a', '']], 1)).toBe(false);
    expect(isTextColumn(rows, 7)).toBe(false);
  });

  it.each(['es', 'en', 'pt'] as const)('sets the hand calculation as text and its totals as figures, %s', (locale) => {
    const table = cypecadAlternativePage.i18n[locale]!.blocks.find((b) => b.k === 'table' && !b.text);
    if (table?.k !== 'table') throw new Error('no hand calculation');
    expect(isTextColumn(table.rows, 1)).toBe(true);
    expect(isTextColumn(table.rows, 2)).toBe(false);
  });
});
