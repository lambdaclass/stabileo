import { expect, it } from 'vitest';
import { designWall } from '../wall-design';
import { generateWallBars } from '../floor-transverse';
import { computeFlexureCapacity } from '../../station-design-forces';
import { momentCapacityAtAxial } from '../../codes/argentina/cirsoc-flex-surface';

const reinforcement = { curtains: 1 as const, vertical: { diameter: 20, spacing: 0.2 }, horizontal: { diameter: 20, spacing: 0.2 } };
const input = { wallId: 'W', length: 3, height: 3, thickness: 0.15, cover: 0.05, fc: 25, fy: 420, barDiameterMm: 20, edition: '2025' as const, pu: 0, muInPlane: 0, vuInPlane: 0, muOutOfPlane: 10, muOutOfPlaneHorizontal: 10, provided: reinforcement, seismicRequired: false };
const geometry = { ...input, start: { x: 0, y: 0, z: 0 }, end: { x: 3, y: 0, z: 0 }, elementIds: [1] };

it.each([[0.14, -0.01, 0.01], [0.15, -0.005, 0.015], [0.16, 0, 0.02], [0.20, 0, 0.02]])('known wrong result: #2670 a %f m wall cage preserves both outer covers and bar contact', (thickness, vertical, horizontal) => {
  const design = designWall({ ...input, thickness });
  const paths = generateWallBars({ ...geometry, thickness }, design, 20, '2025');
  for (const [prefix, y] of [['W-v', vertical], ['W-h', horizontal]] as const) {
    const bars = paths.filter(b => b.id.startsWith(prefix));
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) for (const s of bar.segments) {
      expect(s.start.y).toBeCloseTo(y, 12);
      expect(s.end.y).toBeCloseTo(y, 12);
    }
  }
});

it('known wrong result: #2670 out-of-plane wall capacities use the bars on the weaker side of the unsigned envelope', () => {
  const area = Math.PI * 0.02 ** 2 / (4 * 0.2);
  const mat = { fc: input.fc, fy: input.fy, edition: input.edition };
  const capacity = (sign: number) => momentCapacityAtAxial({ kind: 'rect', b: 1, h: 0.15 }, [{ x: 0, y: -0.005, area }], mat, 0, sign * 10, 1e-9)!.phiMn;
  const vertical = Math.min(capacity(-1), capacity(1));
  const horizontal = computeFlexureCapacity(area * 1e4, 1, 0.075 - 0.015, input.fc, input.fy)!.phiMn;
  for (const sign of [-1, 1]) {
    const row = designWall({ ...input, muOutOfPlane: sign * 10, muOutOfPlaneHorizontal: sign * 10 });
    expect(row.checks!.find(c => c.category.includes('(vertical bars)'))?.utilization).toBeCloseTo(10 / vertical, 8);
    expect(row.checks!.find(c => c.category.includes('(horizontal bars)'))?.utilization).toBeCloseTo(10 / horizontal, 8);
  }
});

it('known wrong result: #2670 a wall with less space than the crossing bars refuses both design and cage output', () => {
  const thickness = 0.13999;
  const legal = designWall(input);
  expect(() => designWall({ ...input, thickness })).toThrow('wall.curtainCover');
  expect(() => generateWallBars({ ...geometry, thickness }, legal, 20, '2025')).toThrow('wall.curtainCover');
});
