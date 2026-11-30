import { describe, expect, it } from 'vitest';
import { concreteOf, purchaseOrder } from '../order';
import type { BendingSchedule } from '../schedule';
import { recognizePiers, type PierColumn, type PierWall } from '../../piers';
import { legOfPier, type PierDesign } from '../../pier-row';
import { makeFmt } from '../../format';
import type { ColumnRow } from '../../column-row';
import type { WallRow } from '../../wall-row';

const fmt = makeFmt('.');
const empty = { marked: [], waste: 0 } as unknown as BendingSchedule;
const wall = (key: string, x1: number, y1: number, x2: number, y2: number): PierWall => ({ key, name: key.toUpperCase(), plan: { x1, y1, x2, y2 }, thickness: 0.2, z: 0, height: 3 });
const col: PierColumn = { key: 'column:C1', name: 'C1', x: 1.5, y: 0, z: 0, height: 3, b: 0.3, h: 0.5, ey: [0, -1], ez: [1, 0] };

const wallRow = (w: PierWall) => ({ family: 'wall', key: w.key, name: w.name, level: 'N1', length: Math.hypot(w.plan.x2 - w.plan.x1, w.plan.y2 - w.plan.y1), height: w.height, thickness: w.thickness, verifications: [], steps: [], utilization: 0, demand: { plan: w.plan, z: 0 } }) as unknown as WallRow;
const design = (walls: PierWall[], cols: PierColumn[]): PierDesign => {
  const [pier] = recognizePiers(walls, cols);
  return { pier: pier!, legs: [], zones: [], check: { ratios: [0.5], ratio: 0.5, ok: true, combo: 'U', bars: 0, ast: 0 }, combos: [], missing: [] };
};
const columnRow = (p: PierDesign | null) => ({ family: 'column', key: col.key, name: col.name, level: 'N1', b: col.b, h: col.h, length: col.height, ...(p ? { pier: { key: p.pier.key, name: p.pier.name, walls: p.pier.walls.map((w) => w.name), host: 'w1' } } : {}) }) as unknown as ColumnRow;
const ordered = (walls: PierWall[], withColumn: boolean) => {
  const p = withColumn ? design(walls, [col]) : null;
  const rows = { line: [], slab: [], column: withColumn ? [columnRow(p)] : [], wall: walls.map((w) => (p ? legOfPier(wallRow(w), p, fmt) : wallRow(w))) };
  return { total: concreteOf(rows).reduce((t, c) => t + c.m3, 0), order: purchaseOrder(rows, empty) };
};

describe('#2670 a column inside its pier\'s wall', () => {
  it.skip('known wrong result: #2670 is cast once: the order counts the wall and the part of the column outside it', () => {
    const { total, order } = ordered([wall('w1', 0, 0, 3, 0)], true);
    expect(total).toBeCloseTo((3 * 0.2 + 0.5 * 0.1) * 3, 9);
    expect(order.total.concrete).toBeCloseTo(1.95, 9);
    expect(order.total.byFamily.wall?.concrete).toBeCloseTo(1.95, 9);
  });

  it.skip('known wrong result: #2670 is taken off once for a pier of two walls, each of whose rows carries the pier', () => {
    const { total } = ordered([wall('w1', 0, 0, 3, 0), wall('w2', 3, 0, 3, 3)], true);
    expect(total).toBeCloseTo((3 * 0.2 + 3 * 0.2 + 0.5 * 0.1) * 3, 9);
  });

  it('leaves walls with no column as their length by height by thickness', () => {
    expect(ordered([wall('w1', 0, 0, 3, 0), wall('w2', 3, 0, 3, 3)], false).total).toBeCloseTo(3.6, 9);
  });
});
