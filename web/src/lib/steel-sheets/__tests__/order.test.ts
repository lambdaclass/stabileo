import { describe, it, expect } from 'vitest';
import { orderLines, sortLines, byFamily, orderTotal, type OrderSettings } from '../order';
import type { CutPiece } from '../cut-list';

const piece = (name: string, profile: string, cut: number, extra: Partial<CutPiece> = {}): CutPiece => ({
  key: name, role: 'beam', name, profile, family: profile.split(' ')[0], grade: 'F-24', length: cut, cutLength: cut, kgPerM: profile === 'IPE 300' ? 42.2 : 10.71, paintPerM: null, ...extra,
});
const s: OrderSettings = { stock: 12, kerf: 0.003, waste: 0.05, round: 0 };

describe('the steel order', () => {
  const pieces = [
    piece('V1', 'IPE 300', 5.95), piece('V2', 'IPE 300', 5.95), piece('V3', 'IPE 300', 2.3), piece('V4', 'IPE 300', 13),
    piece('D1', 'L 76.2x76.2x9.5', 3.1, { role: 'brace', level: 'N+4' }), piece('D2', 'L 76.2x76.2x9.5', 3.1, { role: 'brace', level: 'N+8' }),
  ];

  it('gives each profile its pieces by cut length, the bars they are nested into and the weight to buy', () => {
    const ipe = orderLines(pieces, s).find((l) => l.profile === 'IPE 300')!;
    expect(ipe.count).toBe(4);
    expect(ipe.lengths.map((l) => [l.cutLength, l.count])).toEqual([[13, 1], [5.95, 2], [2.3, 1]]);
    expect(ipe.lengths[1]!.names).toEqual(['V1', 'V2']);
    expect(ipe.bars).toBe(2);
    expect(ipe.tooLong).toBe(1);
    expect(ipe.netKg).toBeCloseTo(42.2 * (5.95 * 2 + 2.3 + 13), 6);
    expect(ipe.orderKg).toBeCloseTo(2 * 12 * 42.2 + 13 * 42.2 * 1.05, 6);
  });

  it('orders whole bars: the waste allowance adds bars, never kilos the bars do not have', () => {
    const one = [piece('V1', 'IPE 300', 11)];
    const lean = orderLines(one, { ...s, waste: 0 })[0]!;
    expect(lean.bars).toBe(1);
    expect(lean.orderKg).toBeCloseTo(12 * 42.2, 9);
    const generous = orderLines(one, { ...s, waste: 0.5 })[0]!;
    expect(generous.bars).toBe(2);
    expect(generous.orderKg).toBeCloseTo(2 * 12 * 42.2, 9);
  });

  it('rounds each profile up to the step the mill is ordered by, never down', () => {
    const lines = orderLines(pieces, { ...s, round: 500 });
    for (const l of lines) { expect(l.orderKg % 500).toBe(0); expect(l.orderKg).toBeGreaterThanOrEqual(l.netKg); }
    expect(lines.find((l) => l.profile === 'IPE 300')!.orderKg).toBe(2000);
  });

  it('narrows to a role or a level, sorts by weight, name or count, and sums by family', () => {
    expect(orderLines(pieces, s, { role: 'brace' }).map((l) => l.profile)).toEqual(['L 76.2x76.2x9.5']);
    expect(orderLines(pieces, s, { level: 'N+4' })[0]!.count).toBe(1);
    const lines = orderLines(pieces, s);
    expect(sortLines(lines, 'weight')[0]!.profile).toBe('IPE 300');
    expect(sortLines(lines, 'profile').map((l) => l.profile)).toEqual(['IPE 300', 'L 76.2x76.2x9.5']);
    expect(sortLines(lines, 'count')[0]!.count).toBe(4);
    const fams = byFamily(lines);
    expect(fams.map((f) => f.family)).toEqual(['IPE', 'L']);
    expect(orderTotal(lines).count).toBe(6);
    expect(orderTotal(lines).orderKg).toBeCloseTo(fams.reduce((x, f) => x + f.orderKg, 0), 9);
  });
});
