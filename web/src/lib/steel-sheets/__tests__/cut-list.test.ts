import { describe, it, expect } from 'vitest';
import { cutList, nest, type CutPiece } from '../cut-list';
import { cutListCsv } from '../export';

const piece = (key: string, role: CutPiece['role'], profile: string, cutLength: number, level = 'N+4', kgPerM = 36.1, paintPerM: number | null = 1.16): CutPiece =>
  ({ key, role, name: key, level, profile, grade: 'F-24', length: cutLength + 0.2, cutLength, kgPerM, paintPerM });

describe('nesting cuts into stock bars', () => {
  it('fits the longest cut first and leaves the saw cut out of each bar', () => {
    const { bars, tooLong } = nest([5.8, 5.8, 3, 3, 2.9], 12, 0.003);
    expect(bars.map((b) => b.cuts)).toEqual([[5.8, 5.8], [3, 3, 2.9]]);
    expect(bars[0]!.offcut).toBeCloseTo(12 - 11.6 - 0.006, 9);
    expect(tooLong).toEqual([]);
  });

  it('puts apart a piece longer than the bar', () => {
    const { bars, tooLong } = nest([13, 4], 12, 0.003);
    expect(tooLong).toEqual([13]);
    expect(bars).toHaveLength(1);
  });
});

describe('the cut list', () => {
  const pieces = [
    piece('V1', 'beam', 'IPE 270', 5.8), piece('V2', 'beam', 'IPE 270', 5.8), piece('V3', 'beam', 'IPE 270', 2.9),
    piece('C1', 'column', 'HEB 200', 4, 'PB', 61.3, 1.15), piece('C2', 'column', 'HEB 200', 4, 'PB', 61.3, 1.15),
    piece('D1', 'brace', 'L 80x8', 7.1, 'PB', 9.63, null),
  ];
  const list = cutList(pieces, { waste: 0.1, stock: 12, kerf: 0.003 });

  it('marks identical pieces once, numbered within their role', () => {
    expect(list.marks.map((m) => [m.role, m.index, m.profile, m.cutLength, m.count])).toEqual([
      ['beam', 1, 'IPE 270', 5.8, 2], ['beam', 2, 'IPE 270', 2.9, 1], ['column', 1, 'HEB 200', 4, 2], ['brace', 1, 'L 80x8', 7.1, 1],
    ]);
    const v = list.marks[0]!;
    expect(v.unitKg).toBeCloseTo(36.1 * 5.8, 9);
    expect(v.kg).toBeCloseTo(2 * 36.1 * 5.8, 9);
    expect(v.paint).toBeCloseTo(2 * 1.16 * 5.8, 9);
    expect(list.marks[3]!.paint).toBeNull();
  });

  it('sums each profile with the waste and the bars it is bought in', () => {
    const ipe = list.profiles.find((p) => p.profile === 'IPE 270')!;
    expect(ipe.count).toBe(3);
    expect(ipe.kg).toBeCloseTo(36.1 * 14.5, 9);
    expect(ipe.kgWithWaste).toBeCloseTo(36.1 * 14.5 * 1.1, 9);
    expect(ipe.bars.map((b) => b.cuts)).toEqual([[5.8, 5.8], [2.9]]);
    expect(list.total.bars).toBe(2 + 1 + 1);
    expect(list.total.kg).toBeCloseTo(36.1 * 14.5 + 61.3 * 8 + 9.63 * 7.1, 9);
    expect(list.total.paint).toBeNull();
  });

  it('sums by level and by role', () => {
    expect(list.levels).toEqual([{ level: 'N+4', count: 3, kg: expect.closeTo(36.1 * 14.5, 9) }, { level: 'PB', count: 3, kg: expect.closeTo(61.3 * 8 + 9.63 * 7.1, 9) }]);
    expect(list.roles.map((r) => [r.role, r.count])).toEqual([['beam', 3], ['column', 2], ['brace', 1]]);
  });

  it('reads cut lengths to the millimetre, so a rounding hair does not split a mark', () => {
    const l = cutList([piece('A', 'beam', 'IPE 270', 5.8000004), piece('B', 'beam', 'IPE 270', 5.7999996)]);
    expect(l.marks).toHaveLength(1);
    expect(l.marks[0]!.count).toBe(2);
  });
});

describe('the cut list and the verdicts of its pieces', () => {
  it('gives each mark the worst verdict of its pieces and writes it in the CSV', () => {
    const list = cutList([
      { ...piece('V1', 'beam', 'IPE 270', 5.8), verdict: 'ok' }, { ...piece('V2', 'beam', 'IPE 270', 5.8), verdict: 'fail' },
      { ...piece('C1', 'column', 'HEB 200', 4), verdict: 'incomplete' }, { ...piece('C2', 'column', 'HEB 200', 4), verdict: 'ok' },
      { ...piece('D1', 'brace', 'L 80x8', 3), verdict: 'ok' },
    ]);
    expect(list.marks.map((m) => [m.role, m.verdict])).toEqual([['beam', 'fail'], ['column', 'incomplete'], ['brace', 'ok']]);
    expect(cutList([piece('V9', 'beam', 'IPE 300', 3)]).marks[0]!.verdict).toBe('incomplete');
    const rows = cutListCsv(list, (k) => k, (v) => `state:${v}`).split('\n').slice(1);
    expect(rows.map((r) => r.split(',').at(-1))).toEqual(['state:fail', 'state:incomplete', 'state:ok']);
  });
});

