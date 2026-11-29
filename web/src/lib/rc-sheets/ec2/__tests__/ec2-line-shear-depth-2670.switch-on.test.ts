import { describe, it, expect } from 'vitest';
import { EC2_SET, matOf, shearCapacity } from '../basis';
import { ec2LineCode } from '../beam-line';
import { barArea, faceLayout, groupsArea } from '../../bars';
import type { BarGroup } from '../../types';

const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.03, stirrupDia: 8, diameters: [8, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const st = { dia: 8, legs: 2, spacing: 0.2 };
const demand = { b: 0.25, h: 0.5 };
const shear = (tension: BarGroup[]) => ec2LineCode(EC2_SET).shear(ctx, { demand, tension, compression: [{ count: 2, dia: 12 }], sd: st.dia, sagging: true, nc: 0 }, st).design;
const byLayout = (tension: BarGroup[]) => {
  const d = demand.h - faceLayout(tension, demand.b, ctx.cover, st.dia).centroidFromFace;
  const m = matOf(ctx.mat.fc, ctx.mat.fy, EC2_SET.p);
  return shearCapacity(demand.b, d, groupsArea(tension) * 1e-4, (st.legs * barArea(st.dia) * 1e-4) / st.spacing, m, EC2_SET.p, 0).vrd;
};

describe('EC2 continuous-line shear reads the depth of the bars present', () => {
  it.skip('known wrong result: #2670 takes d from the centroid of two layers, not 10 mm inside the stirrup', () => {
    const two: BarGroup[] = [{ count: 6, dia: 25 }];
    expect(faceLayout(two, demand.b, ctx.cover, st.dia).centroidFromFace).toBeGreaterThan(ctx.cover + st.dia / 1000 + 0.0125 + 1e-3);
    expect(shear(two)).toBeCloseTo(byLayout(two), 6);
  });

  it.skip('known wrong result: #2670 keeps one layer of bars at its own centroid', () => {
    const one: BarGroup[] = [{ count: 2, dia: 16 }];
    expect(shear(one)).toBeCloseTo(byLayout(one), 6);
  });
});
