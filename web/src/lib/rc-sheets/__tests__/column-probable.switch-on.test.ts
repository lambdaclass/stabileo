import { describe, expect, it } from 'vitest';
import { checkIntervals, member, section } from '../../engine/design/seismic/__tests__/column-probable-fixture';
import { columnSeismic } from '../seismic';

describe.skip('known wrong result: #2670 sheet column shear over the axial interval', () => {
  it('reports the maximum attainable moment about each axis in the given range', () => {
    const cage = { corner: 20, nx: 1, ny: 1, dx: 20, dy: 20, tieDia: 10, tieSpacing: 0.15 };
    for (const { min, max, moment } of checkIntervals()) {
      const result = columnSeismic({ b: member.b, h: member.h, lu: member.L, cases: [{ pu: min }, { pu: max }] },
        { mat: member, cover: member.cover, overstrength: 1.25 }, cage, section.bars,
        { x: 2, y: 2, hx: 0.19, held: 8, perimeter: 8 }, (value, digits) => value.toFixed(digits));
      expect.soft(result.mpr.x).toBeCloseTo(moment, 8);
      expect.soft(result.mpr.y).toBeCloseTo(moment, 8);
    }
  });
});
