import { describe, expect, it } from 'vitest';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { isTextCell, isTextColumn } from '../table-cells';
import { findStandingPage } from '../pages';

const cypecadAlternativePage = findStandingPage('/cypecad-alternative')!;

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

  it.each(PUBLIC_LOCALES)('sets the hand calculation as text and its totals as figures, %s', (locale) => {
    const table = cypecadAlternativePage.i18n[locale]!.blocks.find((b) => b.k === 'table' && !b.text);
    if (table?.k !== 'table') throw new Error('no hand calculation');
    expect(isTextColumn(table.rows, 1)).toBe(true);
    expect(isTextColumn(table.rows, 2)).toBe(false);
  });

  it('measures a Chinese, Japanese or Korean cell by the width it takes', () => {
    for (const sentence of ['楼梯各梯段传给梁的反力之和', '階段から梁に伝わる反力の合計', '계단이 보에 전달하는 반력의 합계']) expect(isTextCell(sentence), sentence).toBe(true);
    for (const figure of ['229,866', '约 20 kg', '四階建て', '1.2 D + 1.6 L']) expect(isTextCell(figure), figure).toBe(false);
  });
});
