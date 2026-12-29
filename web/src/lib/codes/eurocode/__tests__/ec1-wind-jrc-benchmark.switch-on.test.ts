/**
 * JRC online workshop "The second generation Eurocodes: key changes and benefits through design
 * examples", 3-5 June 2025, F. Ricciardelli's EN 1991-1-4 deck: a steel building 40 m wide, 30 m
 * deep and 100 m tall, vb0 = 27 m/s, terrain category III (slide 7). The EN 1991-1-4:2005 column
 * gives cr (slide 8), Iv and vm (slide 10), qp (slide 11), cpe,10 for h/d = 3.33 (slide 13) and
 * the wall pressures we (slide 16) at ze = 40, 60 and 100 m.
 */
import { describe, expect, it } from 'vitest';
import { meanVelocity, peakPressure, roughness, turbulence, wallCoefficients, type PeakSite } from '../wind';

const SITE: PeakSite = { vb: 27, terrain: 'III', c0: 1, rho: 1.25 };
const Z = [40, 60, 100] as const;

describe('EN 1991-1-4:2005 against the JRC 2025 worked example', () => {
  it('cr = kr ln(z/z0): 1.054, 1.141, 1.251', () => {
    [1.054, 1.141, 1.251].forEach((cr, i) => expect(roughness(Z[i]!, 'III')).toBeCloseTo(cr, 3));
  });

  it('Iv = 0.20, 0.19, 0.17 and vm = 28.4, 30.8, 33.8 m/s (printed to their last digit)', () => {
    [0.2, 0.19, 0.17].forEach((iv, i) => expect(Math.abs(turbulence(Z[i]!, 'III') - iv)).toBeLessThan(0.005));
    [28.4, 30.8, 33.8].forEach((vm, i) => expect(Math.abs(meanVelocity(Z[i]!, SITE) - vm)).toBeLessThan(0.06));
  });

  it('qp = [1 + 7 Iv] ½ ρ vm²: 1230, 1377 and 1573 Pa', () => {
    [1230, 1377, 1573].forEach((qp, i) => expect(Math.abs(peakPressure(Z[i]!, SITE) * 1000 - qp)).toBeLessThan(0.5));
  });

  it('h/d = 3.33: cpe,10 = +0.8 windward (D) and −0.617 leeward (E); we = 984, 1102, 1258 Pa and −970 Pa at h', () => {
    const { D, E } = wallCoefficients(100 / 30);
    expect(D).toBe(0.8);
    expect(E).toBeCloseTo(-0.617, 3);
    [984, 1102, 1258].forEach((we, i) => expect(Math.abs(D * peakPressure(Z[i]!, SITE) * 1000 - we)).toBeLessThan(0.5));
    expect(Math.abs(E * peakPressure(100, SITE) * 1000 + 970)).toBeLessThan(0.6);
  });
});
