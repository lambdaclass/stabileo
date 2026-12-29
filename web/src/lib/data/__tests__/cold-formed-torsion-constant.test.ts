/**
 * The IRAM-IAS U 500-206 tables print no torsional constant, so a cold-formed profile without one
 * takes the thin-walled J = A·t²/3 of its single-thickness outline. The INTI CIRSOC 303 examples give
 * J = 0,1581 cm⁴ for PC 160x60x20x2.5 (Ej. 1), the check below.
 */
import { describe, it, expect } from 'vitest';
import { PROFILE_FAMILIES, profileToSectionFull } from '../steel-profiles';

describe('the torsional constant of a cold-formed profile', () => {
  it('is the thin-walled one when the table prints none, as the INTI example gives it', () => {
    const pc = PROFILE_FAMILIES.IRAMPC.find((p) => p.name === 'PC 160x60x20x2.5')!;
    expect(pc.j).toBeUndefined();
    expect(profileToSectionFull(pc).j! * 1e8).toBeCloseTo(0.1581, 3);
  });

  it('is set on every IRAM-IAS channel, and the published one is kept where there is one', () => {
    for (const p of [...PROFILE_FAMILIES.IRAMPC, ...PROFILE_FAMILIES.IRAMPU, ...PROFILE_FAMILIES.BRU, ...PROFILE_FAMILIES.BRUE, ...PROFILE_FAMILIES.ECC, ...PROFILE_FAMILIES.ECG, ...PROFILE_FAMILIES.ECGI, ...PROFILE_FAMILIES.COC]) expect(profileToSectionFull(p).j, p.name).toBeGreaterThan(0);
    const pk = PROFILE_FAMILIES.PKC.find((p) => p.j != null)!;
    expect(profileToSectionFull(pk).j).toBeCloseTo(pk.j! * 1e-8, 15);
    for (const p of PROFILE_FAMILIES.MXPC) expect(profileToSectionFull(p).j! * 1e8, p.name).toBeCloseTo(p.a * p.t! ** 2 / 300, 2);
  });
});
