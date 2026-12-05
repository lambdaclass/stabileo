import { describe, expect, it } from 'vitest';
import { checkIntervals, member, section } from '../../engine/design/seismic/__tests__/column-probable-fixture';
import { columnSeismic } from '../seismic';

describe('known wrong result: #2670 sheet column shear over the axial interval', () => {
  it('reports the maximum attainable moment about each axis in the given range', () => {
    const cage = { corner: 20, nx: 1, ny: 1, dx: 20, dy: 20, tieDia: 10, tieSpacing: 0.15 };
    for (const { min, max, moment } of checkIntervals()) {
      const result = columnSeismic({ b: member.b, h: member.h, lu: member.L, cases: [{ pu: min }, { pu: max }] },
        { mat: member, cover: member.cover, overstrength: 1.25 }, cage, section.bars,
        { x: 2, y: 2, hx: 0.19, held: 8, perimeter: 8 }, (value, digits) => value.toFixed(digits));
      expect.soft(result.mpr?.x).toBeCloseTo(moment, 8);
      expect.soft(result.mpr?.y).toBeCloseTo(moment, 8);
    }
  });
});

describe('known wrong result: #2670 one solved case spans the seismic interaction peak', () => {
  const cage = { corner: 20, nx: 1, ny: 1, dx: 20, dy: 20, tieDia: 10, tieSpacing: 0.15 };
  const assess = (cases: Array<{ pu: number; puMin?: number; axialRange?: { min: number; max: number } }>) =>
    columnSeismic({ b: member.b, h: member.h, lu: member.L, cases }, { mat: member, cover: member.cover, overstrength: 1.25 },
      cage, section.bars, { x: 2, y: 2, hx: 0.19, held: 8, perimeter: 8 }, (value, digits) => value.toFixed(digits));
  it('uses both end forces in existing cases and the complete recorded member range when available', () => {
    const { min, max, moment } = checkIntervals()[0]!;
    for (const demand of [{ pu: max, puMin: min }, { pu: min, axialRange: { min, max } }]) {
      expect.soft(assess([demand]).mpr?.x).toBeCloseTo(moment, 8);
    }
  });
  it.each([{ cases: [] }, { cases: [{ pu: NaN }] }, { cases: [{ pu: 1, puMin: 2 }] }])(
    'withholds shear without an ordered finite axial range (%j)', ({ cases }) => {
      const result = assess(cases);
      expect(result.mpr).toBeUndefined();
      expect(result.checks).toContainEqual(expect.objectContaining({ label: 'seisDes.issue.confinementUnassessed', ok: false }));
    },
  );
});
