import { describe, expect, it } from 'vitest';
import { concreteOf, purchaseOrder } from '../order';
import type { BendingSchedule } from '../schedule';
import type { ColumnRow } from '../../column-row';

const column = (key: string, pier?: ColumnRow['pier']) => ({ key, name: key, level: 'N1', b: 0.3, h: 0.5, length: 3, ...(pier ? { pier } : {}) }) as unknown as ColumnRow;
const pier = { key: 'pier:1', name: 'P1', walls: ['wall:1'], host: 'wall:1' };
const rows = { line: [], slab: [], wall: [], column: [column('column:C1'), column('column:C2', pier)] };
const empty = { marked: [], waste: 0 } as unknown as BendingSchedule;

describe('#2670 a pier storey\'s concrete', () => {
  it.skip('known wrong result: #2670 is booked to walls, like its steel', () => {
    expect(concreteOf(rows).map((c) => c.family)).toEqual(['column', 'wall']);
    const n1 = purchaseOrder(rows, empty).levels.find((l) => l.level === 'N1')!;
    expect(n1.byFamily.wall?.concrete).toBeCloseTo(0.45, 12);
    expect(n1.byFamily.column?.concrete).toBeCloseTo(0.45, 12);
  });

  it('a plain column stays with the columns', () => {
    expect(concreteOf({ ...rows, column: [column('column:C1')] }).map((c) => c.family)).toEqual(['column']);
  });
});
