import { describe, expect, it } from 'vitest';
import { deriveHookedDevelopment, hookSizeFactor } from '../../../codes/cirsoc201/anchorage';
import { ACI_FOOTING_ANCHORAGE, CIRSOC_FOOTING_ANCHORAGE } from '../../codes';
import { aciHook, hookConfinement, hookLocation, type HookSite } from '../hook';

const mat = { fc: 25, fy: 420 };
const open: HookSite = { pitch: 0.3, side: 0.3 }, close: HookSite = { pitch: 0.06, side: 0.3 }, edge: HookSite = { pitch: 0.06, side: 0.04 };

describe('hooked bars by ACI 318-19 §25.4.3', () => {
  it('fy·ψr·ψo·ψc/(23·√f\'c)·db^1.5 by hand', () => {
    const cm = (dia: number, site: HookSite) => aciHook(mat, dia, site) * 100;
    for (const [dia, a, b, c] of [[12, 15, 20.4, 25.5], [16, 19.6, 31.4, 39.2], [20, 27.4, 43.8, 54.8], [25, 38.3, 61.2, 76.5], [32, 55.4, 88.7, 110.8]] as const) {
      expect(cm(dia, open)).toBeCloseTo(a, 0);
      expect(cm(dia, close)).toBeCloseTo(b, 0);
      expect(cm(dia, edge)).toBeCloseTo(c, 0);
      expect(aciHook(mat, dia)).toBe(aciHook(mat, dia, edge));
    }
  });

  it('agrees with the inch-pound form: 60 ksi, 4000 psi, a No. 8 bar, 14.95 in confined', () => {
    const psi = 145.038, inch = 0.0254, fc = 4000 / psi, fy = 60000 / psi;
    const own = ((60000 * (4000 / 15000 + 0.6)) / (55 * Math.sqrt(4000))) * inch;
    expect(aciHook({ fc, fy }, 25.4, open)).toBeCloseTo(own, 2);
    expect(aciHook({ fc, fy }, 25.4, open) / own).toBeCloseTo(1, 2);
  });

  it('never under 8 db or 150 mm, and the strength counts up to 42 MPa in ψc and 8.3 MPa in √f\'c', () => {
    expect(aciHook({ fc: 60, fy: 280 }, 10, open)).toBe(0.15);
    expect(aciHook({ fc: 68.89, fy: 420 }, 25, open)).toBeCloseTo(aciHook({ fc: 90, fy: 420 }, 25, open), 9);
    expect(aciHook({ fc: 41.999, fy: 420 }, 25, open)).toBeCloseTo(aciHook({ fc: 42, fy: 420 }, 25, open), 3);
  });

  it('eases bars 6 db apart, and those in a column\'s core with 65 mm beside them or 6 db anywhere, up to a No. 11', () => {
    expect([hookConfinement(20, { pitch: 0.12, side: 0 }), hookConfinement(20, { pitch: 0.119, side: 0 }), hookConfinement(43, { pitch: 1, side: 1 })]).toEqual([1, 1.6, 1.6]);
    expect([hookLocation(25, { pitch: 0, side: 0.065, core: true }), hookLocation(25, { pitch: 0, side: 0.065 }), hookLocation(25, { pitch: 0, side: 0.15 }), hookLocation(43, { pitch: 1, side: 1, core: true })]).toEqual([1, 1.25, 1, 1.25]);
  });

  it('is ACI\'s alone in the footings, and CIRSOC 201-2025 keeps its own, longer over 25 mm (Table 25.4.3.2)', () => {
    expect(ACI_FOOTING_ANCHORAGE.ldh(mat, 20, open)).toBe(aciHook(mat, 20, open));
    expect(CIRSOC_FOOTING_ANCHORAGE.ldh(mat, 20)).toBeCloseTo((0.24 * 420 / 5) * 0.02, 12);
    expect([12, 25, 28, 32, 36, 40].map(hookSizeFactor)).toEqual([1, 1, 1.15, 1.15, 1.3, 1.3]);
    const at = (diameterMm: number, edition: '2005' | '2025') => deriveHookedDevelopment({ diameterMm, fy: 420, fc: 25, edition }).ldhM;
    expect(at(32, '2025')).toBeCloseTo(0.24 * 420 / 5 * 0.032 * 1.15, 12);
    expect(at(40, '2025')).toBeCloseTo(0.24 * 420 / 5 * 0.04 * 1.3, 12);
    expect(at(32, '2005')).toBeCloseTo(0.24 * 420 / 5 * 0.032, 12);
  });
});
