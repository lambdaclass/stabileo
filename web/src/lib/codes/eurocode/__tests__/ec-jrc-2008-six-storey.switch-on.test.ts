/**
 * JRC workshop "Eurocodes: background and applications", Brussels, 18-20 February 2008:
 * "Eurocode example – actions on a six storey building" (Kristensen and Hansen). A building 14 m
 * deep (spans of 8 and 6 m), supported every 10 m, 18 m of storeys under a 30° roof 4 m high:
 * residential above, offices below, recommended values throughout.
 */
import { describe, expect, it } from 'vitest';
import { alphaA, alphaN } from '../imposed';
import { correlationFactor, peakPressure, wallCoefficients } from '../wind';
import { mu1, roofSnowLoad } from '../snow';
import { gammaFactors, psiFactors, xiFactor } from '../basis';

describe('EN 1991-1-1 6.3.1.2: the reductions of section 3', () => {
  it('Table 3.1: αA = 5/7 ψ0 + A0/A over both spans (140 m²), the 8 m span (80) and the 6 m span (60)', () => {
    [[140, 0.571, 1.14, 1.71], [80, 0.625, 1.25, 1.88], [60, 0.667, 1.33, 2.0]].forEach(([a, alpha, res, off]) => {
      const v = alphaA(a!, 0.7, false);
      expect(v).toBeCloseTo(alpha!, 3);
      expect(Math.abs(v * 2 - res!)).toBeLessThanOrEqual(0.005);
      expect(Math.abs(v * 3 - off!)).toBeLessThanOrEqual(0.005);
    });
  });

  it('αn = (2 + (n − 2) ψ0)/n: 0.85 for the four residential storeys, 1.0 for the two office ones', () => {
    expect(alphaN(4, 0.7)).toBeCloseTo(0.85, 12);
    expect(alphaN(2, 0.7)).toBe(1);
  });
});

describe('EN 1991-1-4: Table 4.1 and the facades of section 4', () => {
  it('qp(22 m) = 0.810 kN/m² from the west (terrain III, cdir² = 1.0) and 0.939 from the east (terrain I, cdir² = 0.8), vb,0 = 24 m/s', () => {
    expect(peakPressure(22, { vb: 24, terrain: 'III', c0: 1, rho: 1.25 })).toBeCloseTo(0.81, 3);
    expect(peakPressure(22, { vb: 24 * Math.sqrt(0.8), terrain: 'I', c0: 1, rho: 1.25 })).toBeCloseTo(0.939, 3);
  });

  it('h/d = 22/14: cpe +0.80 and −0.53, the lack of correlation 0.87, giving 0.70 and −0.46', () => {
    const { D, E } = wallCoefficients(22 / 14);
    const k = correlationFactor(22 / 14);
    expect(D).toBe(0.8);
    expect(E).toBeCloseTo(-0.53, 2);
    expect(k).toBeCloseTo(0.87, 2);
    expect(k * D).toBeCloseTo(0.7, 2);
    expect(k * E).toBeCloseTo(-0.46, 2);
  });
});

describe('EN 1991-1-3: section 5', () => {
  it('a 30° duopitch: μ1 = 0.8 and 0.5 μ1 = 0.4 (Figure 5.1); s = 0.72 kN/m² on sk = 0.9', () => {
    expect(mu1(30)).toBe(0.8);
    expect(0.5 * mu1(30)).toBe(0.4);
    expect(roofSnowLoad(mu1(30), 1, 1, 0.9)).toBeCloseTo(0.72, 12);
  });

  it('ψ0 = 0.50 for snow at sites up to 1000 m in the remainder of CEN member states', () => {
    expect(psiFactors().eurocode.snowLow[0]).toBe(0.5);
  });
});

describe('EN 1990 Table A1.2(B): section 1 and Table 6.1', () => {
  it('STR 6.10a takes γG,sup = 1.35 and γG,inf = 1.00; 6.10b ξ γG,sup = 0.85 × 1.35 = 1.15; every variable action 1.5', () => {
    const g = gammaFactors('eurocode');
    expect([g.gSup, g.gInf, g.q]).toEqual([1.35, 1, 1.5]);
    expect(Math.round(xiFactor('eurocode') * g.gSup * 100) / 100).toBe(1.15);
  });
});
