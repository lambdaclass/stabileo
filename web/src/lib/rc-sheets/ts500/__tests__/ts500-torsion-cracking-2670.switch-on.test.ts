import { describe, it, expect } from 'vitest';
import { ts500Mat } from '../basis';
import { shearState, torsionState } from '../beam-shear';

const C25 = ts500Mat({ fc: 25, fy: 420 });
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const b = 0.3, h = 0.5, d = 0.45;
const tcrOf = () => torsionState(C25, ctx, b, h, shearState(C25, b, h, d, 0, 0), 0, 'equilibrium').tcr;

describe('TS 500 torsion cracking interaction', () => {
  it.skip('known wrong result: #2670 shear on a section whose axial tension leaves no cracking shear capacity triggers torsion design', () => {
    const sh = shearState(C25, b, h, d, 50, -1000);
    expect(sh.vcr).toBe(0);
    const t = torsionState(C25, ctx, b, h, sh, 0.25 * tcrOf(), 'equilibrium');
    expect(t.interaction).toBeGreaterThan(1);
    expect(t.design).toBe(true);
    expect(t.aoS).toBeGreaterThan(0);
  });

  it.skip('known wrong result: #2670 compatibility torsion above the cracking torque is designed, for the cracking torque', () => {
    const tcr = tcrOf();
    const t = torsionState(C25, ctx, b, h, shearState(C25, b, h, d, 0, 0), 2 * tcr, 'compatibility');
    expect(t.interaction).toBeCloseTo(4, 9);
    expect(t.design).toBe(true);
    expect(t.tdDesign).toBeCloseTo(tcr, 9);
    expect(t.aoS).toBeGreaterThan(0);
  });

  it('equilibrium torsion above the cracking torque is designed for itself', () => {
    const tcr = tcrOf();
    const t = torsionState(C25, ctx, b, h, shearState(C25, b, h, d, 0, 0), 2 * tcr, 'equilibrium');
    expect(t.design).toBe(true);
    expect(t.tdDesign).toBeCloseTo(2 * tcr, 9);
  });

  it('small shear and torque below cracking need no torsion steel, in either mode', () => {
    const sh = shearState(C25, b, h, d, 20, 0);
    for (const mode of ['equilibrium', 'compatibility'] as const) {
      const t = torsionState(C25, ctx, b, h, sh, 0.25 * tcrOf(), mode);
      expect(t.interaction).toBeLessThan(1);
      expect(t.design).toBe(false);
    }
  });

  it('no shear and no torque on a section in heavy tension need no torsion steel', () => {
    const t = torsionState(C25, ctx, b, h, shearState(C25, b, h, d, 0, -1000), 0, 'equilibrium');
    expect(t.design).toBe(false);
  });
});
