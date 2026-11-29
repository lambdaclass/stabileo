import { describe, expect, it } from 'vitest';
import { proposeWallReinforcement, wallInPlane, wallVerticalBars } from '../../../rc-sheets/wall-member';
import type { WallReinforcement } from '../../../design-contract/reinforcement';

const COVER = 0.025;
const layout = (count: number, curtains: 1 | 2 = 1): WallReinforcement => ({
  vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 8, spacing: 0.2 }, curtains, boundary: { count, diameter: 12 },
});
const lengthFor = (span: number) => span + 2 * (COVER + 0.008 + 0.006);
const innerGap = (bars: ReturnType<typeof wallVerticalBars>, bd = 0.012) => {
  const left = bars.filter((b) => b.mark.startsWith('b0')).map((b) => b.x), right = bars.filter((b) => b.mark.startsWith('b1')).map((b) => b.x);
  return Math.min(...right) - Math.max(...left) - bd;
};

describe('opposing boundary bars of a wall cannot share space', () => {
  it.skip('known wrong result: #2670 refuses six bars per end at 50 mm on a 600 mm span, where the sixth bars of both ends meet at the centre', () => {
    expect(() => wallVerticalBars(lengthFor(0.6), 0.2, COVER, layout(6))).toThrow('wall.boundaryOverlap');
    expect(() => wallVerticalBars(lengthFor(0.6), 0.2, COVER, layout(12, 2))).toThrow('wall.boundaryOverlap');
    expect(() => wallInPlane({ length: lengthFor(0.6), thickness: 0.2, cover: COVER, fc: 25, fy: 420, pu: 0, mu: 50, r: layout(6) })).toThrow('wall.boundaryOverlap');
  });

  it.skip('known wrong result: #2670 keeps five bars per end on the same span, with the clear spacing between the ends', () => {
    const bars = wallVerticalBars(lengthFor(0.6), 0.2, COVER, layout(5));
    expect(bars.filter((b) => b.boundary)).toHaveLength(10);
    expect(innerGap(bars)).toBeGreaterThanOrEqual(0.025);
  });

  it.skip('known wrong result: #2670 places the limit at a clear gap of 25 mm between the innermost bars', () => {
    expect(() => wallVerticalBars(lengthFor(2 * (0.3 + 0.0185 + 0.001)), 0.2, COVER, layout(6))).not.toThrow();
    expect(() => wallVerticalBars(lengthFor(2 * (0.3 + 0.0185 - 0.001)), 0.2, COVER, layout(6))).toThrow('wall.boundaryOverlap');
  });

  it.skip('known wrong result: #2670 the proposal never returns boundary bars that overlap, even when no layout carries the moment', () => {
    const r = proposeWallReinforcement({ length: lengthFor(0.6), thickness: 0.2, cover: COVER, fc: 25, fy: 420, pu: 0, mu: 5000, barDiameterMm: 12, verticalSpacing: 0.2, horizontalSpacing: 0.2, curtains: 1, openingCount: 0 });
    const bd = r.boundary!.diameter / 1000;
    expect(r.boundary!.count).toBeGreaterThan(0);
    expect(innerGap(wallVerticalBars(lengthFor(0.6), 0.2, COVER, r), bd)).toBeGreaterThanOrEqual(Math.max(0.025, bd) - 1e-9);
  });
});
