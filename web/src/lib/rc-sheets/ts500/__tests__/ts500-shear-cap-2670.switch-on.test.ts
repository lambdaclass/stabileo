import { describe, it, expect } from 'vitest';
import { barArea, faceLayout } from '../../bars';
import { ts500Mat, vmaxOf } from '../basis';
import { shearState, vrOf } from '../beam-shear';
import { TS500_LINE } from '../line';

const C25 = ts500Mat({ fc: 25, fy: 420 });
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 10, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const heavy = { dia: 12, legs: 4, spacing: 0.05 };
const light = { dia: 8, legs: 2, spacing: 0.2 };
const query = { demand: { b: 0.3, h: 0.5 }, tension: [{ count: 3, dia: 16 }], compression: [{ count: 2, dia: 12 }], sd: 10, sagging: true, nc: 0 };

describe('TS 500 beam shear resistance capped at Vmax', () => {
  it.skip('known wrong result: #2670 heavy stirrups do not lift the resistance past 0.22·fcd·bw·d', () => {
    const s = shearState(C25, 0.3, 0.5, 0.45, 0, 0);
    expect(vrOf(C25, s, heavy)).toBeCloseTo(s.vmax, 9);
  });

  it.skip('known wrong result: #2670 the cutoff rule reads the capped resistance', () => {
    const r = TS500_LINE.shear(ctx, query, heavy);
    const d = 0.5 - faceLayout(query.tension, 0.3, ctx.cover, query.sd).centroidFromFace;
    expect(r.design).toBeCloseTo(vmaxOf(C25, 0.3, d), 9);
    expect(r.nominal).toBe(r.design);
  });

  it('light stirrups give the sum of concrete and steel, below the cap', () => {
    const s = shearState(C25, 0.3, 0.5, 0.45, 0, 0);
    const vr = vrOf(C25, s, light);
    expect(vr).toBeLessThan(s.vmax);
    expect(vr).toBeCloseTo(s.vc + ((2 * barArea(8) * 1e-4) / 0.2) * C25.fyd * 1000 * 0.45, 9);
  });
});
