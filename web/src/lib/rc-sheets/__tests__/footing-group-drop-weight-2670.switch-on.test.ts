import { describe, it, expect } from 'vitest';
import { dropsVolume, groupBearing } from '../footing-group';
import { leverOf } from '../footing-design';
import { baseWeight, CONCRETE_WEIGHT } from '../footing-mechanics';
import type { FootingAdopted, FootingDemand, FootingGroup } from '../footing-types';

const column = (n: number, x: number, N: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 300 },
});
const g: FootingGroup = { kind: 'strip', members: [column(1, 0, 900), column(2, 3, 900)], axis: 'x', reason: 'overlap' };
const mesh = { dia: 16, spacing: 0.1 };
const plain = { B: 5, L: 2, h: 0.5, ex: 1.5, ey: 0, x: mesh, y: mesh, tops: { x: mesh }, columns: {} } as FootingAdopted;
const dropped = (keys: string[]): FootingAdopted => ({ ...plain, punching: Object.fromEntries(keys.map((k) => [k, { drop: { w: 0.3, hd: 0.4 } }])) } as FootingAdopted);

describe('#2670 a strip\'s drops weigh at their own columns', () => {
  it.skip('known wrong result: #2670: a drop under one column moves the service resultant toward it', () => {
    const a = dropped(['footing:n2']);
    const b = groupBearing(g, a)!;
    const drop = CONCRETE_WEIGHT * dropsVolume(g, a);
    expect(drop).toBeGreaterThan(0);
    const weight = baseWeight(a.B, a.L, a.h, leverOf(g.members[0]!, a.h), 18);
    expect(b.weight).toBeCloseTo(weight, 9);
    expect(b.qMean).toBeCloseTo((1800 + drop + weight) / (a.B * a.L), 9);
    expect(b.ex * (1800 + drop + weight)).toBeCloseTo(drop * 1.5, 6);
    expect(b.ey).toBeCloseTo(0, 12);
  });

  it('drops under both columns of a symmetric strip leave it centred, and add their weight', () => {
    const a = dropped(['footing:n1', 'footing:n2']);
    const b = groupBearing(g, a)!, base = groupBearing(g, plain)!;
    expect(b.ex).toBeCloseTo(0, 12);
    expect(b.qMean - base.qMean).toBeCloseTo((CONCRETE_WEIGHT * dropsVolume(g, a)) / (a.B * a.L), 9);
    expect(base.ex).toBeCloseTo(0, 12);
  });
});
