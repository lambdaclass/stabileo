/** The bridge's reinforced concrete against hand calculations. */
import { describe, it, expect } from 'vitest';
import { developedLength } from '../../../rc-sheets/shape';
import { barsOf, stockPieces } from '../bars';
import { rcRules } from '../rules';
import { barArea, biaxialRatio, crackSpacing, development, flexureCapacity, flexureSteel, interaction, leastMoment, momentAt, shrinkageSteel, stirrupSpacing } from '../rc';

describe('reinforced concrete for the bridge', () => {
  it('designs a rectangle for a moment and gives that moment back', () => {
    const as = flexureSteel(300, 1, 0.45, 30, 420);
    expect(flexureCapacity(as, 1, 0.45, 30, 420)).toBeCloseTo(300, 6);
    const a = (as * 420) / (0.85 * 30 * 1);
    expect(0.9 * as * 420 * (0.45 - a / 2) * 1000).toBeCloseTo(300, 6);
    expect(flexureSteel(1e5, 0.3, 0.3, 30, 420)).toBe(Infinity);
  });

  it('asks the least reinforcement for the lesser of 1.2·Mcr and 1.33·Mu (5.7.3.3.2)', () => {
    const mcr = (0.63 * Math.sqrt(30) * (1 * 0.2 ** 2)) / 6 * 1000;
    expect(leastMoment(5, 1, 0.2, 30)).toBeCloseTo(Math.min(1.2 * mcr, 1.33 * 5), 9);
    expect(leastMoment(100, 1, 0.2, 30)).toBeCloseTo(100, 9);
  });

  it('limits the spacing for crack control with βs and the steel stress of the cracked section (5.7.3.4)', () => {
    const r = crackSpacing(50, 1340e-6, 1, 0.16, 0.2, 30, 420, 1);
    const n = 200000 / (4800 * Math.sqrt(30)), rho = 1340e-6 / 0.16, k = Math.sqrt(2 * rho * n + (rho * n) ** 2) - rho * n;
    const fss = 0.05 / (1340e-6 * (1 - k / 3) * 0.16);
    expect(r.fss).toBeCloseTo(Math.min(252, fss), 3);
    expect(crackSpacing(500, 1340e-6, 1, 0.16, 0.2, 30, 280, 1).fss).toBeCloseTo(0.6 * 280, 9);
  });

  it('gives shrinkage steel within 233 and 1270 mm²/m (5.10.8) and the development of 5.11.2.1.1', () => {
    expect(shrinkageSteel(1, 0.2, 420) * 1e6).toBeCloseTo(Math.max(233, (0.75 * 1000 * 200) / (2 * 1200 * 420) * 1000), 6);
    expect(development(25, 420, 30) * 1000).toBeCloseTo(Math.max((0.02 * barArea(25) * 1e6 * 420) / Math.sqrt(30), 0.06 * 25 * 420), 6);
  });

  it('spaces stirrups for the shear the concrete leaves them, β = 2 (5.8.3.4.1)', () => {
    const av = 2 * barArea(12), vc = 0.083 * 2 * Math.sqrt(30) * 0.4 * 0.9 * 1000;
    const r = stirrupSpacing(800, 0.4, 0.9, 30, 420, av);
    expect(r.vc).toBeCloseTo(vc, 6);
    expect(r.s).toBeCloseTo(Math.min(r.smax, (av * 420) / (0.083 * Math.sqrt(30) * 0.4), (av * 420 * 0.9 * 1000) / (800 / 0.9 - vc)), 9);
  });

  it('caps a column at 0.80·φ·Po and reads the moment of a symmetric section the same both ways', () => {
    const c = { b: 0.6, h: 0.6, nb: 4, nh: 4, dia: 25, cover: 0.07 };
    const d = interaction(c, 30, 420);
    const ast = 12 * barArea(25), po = 0.85 * 30 * (0.36 - ast) + 420 * ast;
    expect(d[0]!.p).toBeCloseTo(0.8 * 0.75 * po * 1000, 3);
    expect(momentAt(d, 2000)).toBeGreaterThan(0);
    expect(biaxialRatio(c, 30, 420, 2000, 300, 0)).toBeCloseTo(biaxialRatio(c, 30, 420, 2000, 0, 300), 6);
    expect(biaxialRatio(c, 30, 420, 2000, 0, 0)).toBeLessThan(1);
    expect(biaxialRatio(c, 30, 420, 2000, momentAt(d, 2000) * 1.2, 0)).toBeGreaterThan(1);
  });

  it('reads Prx and Pry off the uncapped diagram and holds Prxy to 0.80·φPo (5.7.4.5)', () => {
    const c = { b: 0.6, h: 0.6, nb: 4, nh: 4, dia: 25, cover: 0.07 };
    const ast = 12 * barArea(25), phiPo = 0.75 * (0.85 * 30 * (0.36 - ast) + 420 * ast) * 1000;
    expect(biaxialRatio(c, 30, 420, 0.7 * phiPo, 1e-3, 1e-3)).toBeCloseTo(0.7 / 0.8, 2);
  });

  it('cuts long bars into stock pieces no longer than 12 m with their hooks', () => {
    for (let run = 11; run < 40; run += 0.37) {
      for (const B of [barsOf(rcRules('cirsoc801'), 420, 30), barsOf(rcRules('eurocode'), 500, 30)]) for (const s of [B.hooked(run, 20, [true, false], 0.8), B.hooked(run, 25, [true, true], 1.1), B.straight(run, 16), B.columnBar(run, 1.2, 0.4, 25, 0.45)]) {
        for (const p of stockPieces(s)) expect(developedLength(p), `${run}`).toBeLessThanOrEqual(12 + 1e-9);
      }
    }
  });
});
