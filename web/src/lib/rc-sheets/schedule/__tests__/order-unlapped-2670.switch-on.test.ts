import { describe, expect, it } from 'vitest';
import { orderText, purchaseOrder } from '../order';
import { lapped } from '../pieces';
import { STOCK_LENGTH, type BendingSchedule } from '../schedule';
import { hookedStraight, type BarShape } from '../../shape';

const bar = (length: number): BarShape => hookedStraight(0, length, 0, 12, 0.072, [false, false], 1, 0);
const schedule = (shape: BarShape) => ({ marked: [{ key: 'slab:L1', name: 'L1', level: 'N1', family: 'slab', marks: [{ mark: '1', shape, count: 10 }] }], rows: [], waste: 0.05 }) as unknown as BendingSchedule;
const rows = { line: [], slab: [], wall: [], column: [] };
const tr = (k: string, p?: Record<string, string | number>) => (p ? `${k}(${Object.values(p).join(',')})` : k);
const fmt = (v: number, d: number) => v.toFixed(d);

describe('#2670 a bar longer than stock with no splice designed', () => {
  it.skip('known wrong result: #2670 is named by the order, which leaves out its laps, and by the order\'s text', () => {
    const o = purchaseOrder(rows, schedule(bar(13)));
    expect(o.unlapped).toEqual([{ level: 'N1', element: 'L1', dia: 12, length: 13 }]);
    expect(orderText(o, tr, fmt)).toContain('rcSheets.order.unlapped');
  });

  it.skip('known wrong result: #2670 is not named once its laps are designed, nor at stock length', () => {
    const spliced = lapped(bar(13), 0.6);
    expect(spliced.laps).toBeDefined();
    for (const s of [spliced, bar(STOCK_LENGTH)]) {
      const o = purchaseOrder(rows, schedule(s));
      expect(o.unlapped).toEqual([]);
      expect(orderText(o, tr, fmt)).not.toContain('rcSheets.order.unlapped');
    }
  });
});
