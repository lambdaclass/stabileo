import { describe, it, expect } from 'vitest';
import { recognizePiers, type PierColumn, type PierWall } from '../piers';
import { legDemand } from '../pier-design';
import type { ColumnDemand } from '../column-row';
import type { WallDemand } from '../wall-row';

const wall = (key: string, x1: number, y1: number, x2: number, y2: number): PierWall => ({ key, name: key.toUpperCase(), plan: { x1, y1, x2, y2 }, thickness: 0.2, z: 0, height: 3 });
const col: PierColumn = { key: 'c', name: 'C1', x: 0, y: 0, z: 0, height: 3, b: 0.4, h: 0.4, ey: [0, -1], ez: [1, 0] };
const zero = { n: 0, mx: 0, my: 0, vx: 0, vy: 0 };
const wd = (w: PierWall): WallDemand => ({ key: w.key, name: w.key, length: 3, height: 3, thickness: 0.2, plan: w.plan, z: 0, combos: [{ combo: 'U', pu: 0, mu: 0, vu: 0, muV: 0, muH: 0, global: zero }] });
const cd = (vx: number, vy: number): ColumnDemand => ({
  key: 'c', name: 'C1', b: 0.4, h: 0.4, length: 3, lu: 3, psiTop: 1, psiBot: 1, plan: { x: 0, y: 0, z: 0, ey: [0, -1], ez: [1, 0] },
  cases: [{ combo: 'U', pu: 0, mxTop: 0, mxBot: 0, myTop: 0, myBot: 0, base: { ...zero, vx, vy } }],
});

function legs(a: PierWall, b: PierWall, vx: number, vy: number) {
  const [p] = recognizePiers([a, b], [col]);
  expect(p!.columns[0]!.legs.sort()).toEqual([a.key, b.key].sort());
  const geo = new Map([[a.key, a], [b.key, b]]);
  return [a, b].map((w) => legDemand(wd(w), p!, [cd(vx, vy)], geo).combos[0]!.vu);
}

describe('#2670 a column\'s shear on skew pier legs is resolved, not projected leg by leg', () => {
  it.skip('known wrong result: #2670: legs at 0° and 60°, 100 kN along Y: the legs carry 57,74 and 115,47 kN, whose Y components sum to 100', () => {
    const c60 = Math.cos(Math.PI / 3), s60 = Math.sin(Math.PI / 3);
    const [v0, v60] = legs(wall('w1', 0, 0, 3, 0), wall('w2', 0, 0, 3 * c60, 3 * s60), 0, 100);
    expect(v60! * s60).toBeCloseTo(100, 6);
    expect(v0!).toBeCloseTo(v60! * c60, 6);
    expect(v0!).toBeCloseTo(57.735, 3);
    expect(v60!).toBeCloseTo(115.470, 3);
  });

  it('perpendicular legs keep the plain projection (negative case)', () => {
    const [vx, vy] = legs(wall('w1', 0, 0, 3, 0), wall('w2', 0, 0, 0, 3), 30, 40);
    expect(vx!).toBeCloseTo(30, 9);
    expect(vy!).toBeCloseTo(40, 9);
  });
});
