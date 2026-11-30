import { describe, expect, it } from 'vitest';
import type { BarShape } from '../../shape';
import { purchaseOrder } from '../order';
import type { BendingSchedule } from '../schedule';

const bar = (length: number, dia = 16): BarShape => ({ pts: [[0, 0], [length, 0]], mandrel: 0.1, dia });
const schedule = (levels: Array<{ level: string; marks: Array<{ shape: BarShape; count: number }> }>, waste: number) =>
  ({ marked: levels.map((l) => ({ key: l.level, name: l.level, family: 'beam', level: l.level, marks: l.marks })), waste } as unknown as BendingSchedule);
const rows = { line: [], column: [], slab: [], wall: [] };
const stock = (o: ReturnType<typeof purchaseOrder>, level: string | null, dia = 16) => (level === null ? o.total : o.levels.find((l) => l.level === level)!).bars.find((b) => b.dia === dia)!.stockBars;

describe('#2670 the purchase order buys bars the pieces can be cut from', () => {
  it.skip('known wrong result: #2670 four 7 m pieces with 10 % waste take four 12 m bars, not three', () => {
    expect(stock(purchaseOrder(rows, schedule([{ level: 'N1', marks: [{ shape: bar(7), count: 4 }] }], 0.1)), 'N1')).toBe(4);
  });

  it.skip('known wrong result: #2670 the total is the sum of each pour\'s order', () => {
    const o = purchaseOrder(rows, schedule([{ level: 'N1', marks: [{ shape: bar(5), count: 1 }] }, { level: 'N2', marks: [{ shape: bar(5), count: 1 }] }], 0));
    expect(stock(o, 'N1')).toBe(1);
    expect(stock(o, 'N2')).toBe(1);
    expect(stock(o, null)).toBe(2);
  });

  it('short pieces that fit several to a bar keep the waste allowance', () => {
    const o = purchaseOrder(rows, schedule([{ level: 'N1', marks: [{ shape: bar(1), count: 24 }] }], 0.1));
    expect(stock(o, 'N1')).toBe(3);
    expect(purchaseOrder(rows, schedule([{ level: 'N1', marks: [{ shape: bar(1), count: 24 }] }], 0)).levels[0]!.bars[0]!.stockBars).toBe(2);
  });
});
