import { describe, expect, it } from 'vitest';
import {
  confinedLength, confinedSpacing, couplerRises, couplingAxial, couplingDiagonal, couplingOverstrength, criticalAxis, criticalThickness, dualDynamic, edgeArea, edgeSlenderness, holdingOf, jointSteel, lapLeg, lapRises, leastWeb,
  meshSpacing, momentEnvelope, plainCoupling, shearArea, shearEnvelope, sliding, stockyFactor, thickestVertical, twoCurtainsBy, verticalRatios, wallAsh, wallDynamic, wallHinge, wallOverstrength, wallShearDemand, wallShearMost, wallVc, wallVs,
} from '../wall';

const NOW = { edition: '2021', ductility: 'full' } as const, BEFORE = { edition: '2005', ductility: 'full' } as const;
const LIMITED = { edition: '2021', ductility: 'limited' } as const, LIMITED_05 = { edition: '2005', ductility: 'limited' } as const;

describe('a wall to chapter 3, by hand', () => {
  it('hinges over the longer of its length and a sixth of its height, no more than two lengths in 2021', () => {
    expect(wallHinge('2021', 5, 24)).toBe(5);
    expect(wallHinge('2021', 5, 42)).toBe(7);
    expect(wallHinge('2021', 2, 30)).toBe(4);
    expect(wallHinge('2005', 2, 30)).toBe(5);
  });

  it('keeps its ends from buckling', () => {
    const o = { lw: 5, hw: 24, ln: 3, rhoEnd: 0.01, fc: 25, fy: 420, oneCurtain: false };
    const now = criticalThickness(NOW, o);
    expect(now.kcr).toBe(1);
    expect(now.xi).toBeCloseTo(0.2328, 6);
    expect(now.value).toBeCloseTo(0.29016, 4);
    expect(criticalThickness({ ...NOW }, { ...o, oneCurtain: true }).value).toBeCloseTo(1.25 * 0.29016, 4);
    expect(criticalThickness({ ...BEFORE, r: 4 }, o).value).toBeCloseTo(0.24871, 4);
    expect(criticalThickness(LIMITED, o).value).toBeCloseTo((0.29016 * 5) / 7, 4);
    expect(criticalThickness(NOW, { ...o, ln: 2 }).kcr).toBeCloseTo(0.77821, 4);
    expect(edgeSlenderness(NOW)).toBe(0.06);
    expect(edgeSlenderness(LIMITED)).toBe(0.05);
    expect(edgeSlenderness({ ...BEFORE, r: 4 })).toBeCloseTo(0.056, 9);
    expect(edgeArea(0.3, 5)).toBeCloseTo(0.15, 9);
    expect(edgeArea(0.3, 2)).toBeCloseTo(0.09, 9);
  });

  it('bounds its vertical steel, more at the ends in 2021', () => {
    const now = verticalRatios('2021', 25, 420), before = verticalRatios('2005', 25, 420);
    expect(now.end).toBeCloseTo(0.0045788, 7);
    expect(now.web).toBeCloseTo(0.0022894, 7);
    expect(now.webOfEnd).toBe(0.3);
    expect(now.most).toBeCloseTo(0.0380952, 7);
    expect(now.lapped).toBeCloseTo(0.05, 9);
    expect(before).toMatchObject({ end: 0.7 / 420, web: 0.7 / 420, webOfEnd: 0 });
    expect(leastWeb(420)).toBeCloseTo(0.0016667, 7);
    expect([twoCurtainsBy('2021', 0.2), twoCurtainsBy('2005', 0.2), twoCurtainsBy('2005', 0.21)]).toEqual([true, false, true]);
    expect([thickestVertical('full', 0.2), thickestVertical('limited', 0.2)]).toEqual([20, 25]);
    expect(meshSpacing(5, 0.3)).toEqual({ horizontal: 0.45, vertical: 0.45 });
    expect(meshSpacing(1.5, 0.12).horizontal).toBeCloseTo(0.3, 9);
    expect(meshSpacing(1.5, 0.12).vertical).toBeCloseTo(0.36, 9);
  });

  it('confines what its neutral axis passes of cc', () => {
    expect(criticalAxis(NOW, 2, 5)).toBeCloseTo(0.5, 9);
    expect(criticalAxis(LIMITED, 2, 5)).toBeCloseTo(1, 9);
    expect(criticalAxis({ ...BEFORE, r: 4 }, 2, 5)).toBeCloseTo(0.75, 9);
    expect(confinedLength('2021', 1, 0.75)).toBe(1);
    expect(confinedLength('2005', 1, 0.75)).toBe(0.5);
    expect(confinedLength('2005', 2, 0.75)).toBeCloseTo(1.475, 9);
    const core = { c: 1, lw: 5, ratio: 1.2, fc: 25, fyt: 420 };
    expect(wallAsh(NOW, core)).toBeCloseTo(0.00232143, 7);
    expect(wallAsh(LIMITED, core)).toBeCloseTo((0.00232143 * 0.175) / 0.25, 7);
    expect(wallAsh(NOW, { ...core, c: 0.3 })).toBe(0);
    expect(Math.min(...confinedSpacing('full', 20, 0.25).map((x) => x.value))).toBeCloseTo(0.12, 9);
    expect(Math.min(...confinedSpacing('limited', 20, 0.25).map((x) => x.value))).toBeCloseTo(0.2, 9);
    expect(holdingOf('full', 420)).toEqual({ from: 2 / 420, hinge: 6, above: 12 });
    expect(holdingOf('limited', 420)).toEqual({ from: 3 / 420, hinge: 10, above: 12 });
  });

  it('asks for the shear its flexural overstrength brings, up to the elastic one', () => {
    expect(wallOverstrength(9000, 5000)).toBeCloseTo(2.52, 9);
    expect([5, 6, 12, 20].map(wallDynamic).map((x) => +x.toFixed(6))).toEqual([1.4, 1.5, 1.7, 1.8]);
    const o = { ve: 500, vg: 30, factor: 3.528 };
    expect(wallShearDemand({ edition: '2021', r: 6 }, o).vu).toBeCloseTo(1794, 6);
    expect(wallShearDemand({ edition: '2005', r: 6 }, o).vu).toBeCloseTo(1764, 6);
    const capped = wallShearDemand({ edition: '2021', r: 6 }, { ...o, factor: 5 });
    expect(capped).toMatchObject({ capped: true });
    expect(capped.vu).toBeCloseTo(2030 / 0.85, 6);
    expect(wallShearDemand({ edition: '2021', r: 6 }, { ...o, base: { v: 4000, share: 0.5 } })).toEqual({ vu: 2000, capped: false, byEnvelope: true });
    expect(stockyFactor(0.8, 2, 1.4)).toBeCloseTo(1.6, 9);
    expect(stockyFactor(1.2, 2, 1.4)).toBeCloseTo(2.8, 9);
  });

  it('carries it with less concrete where it hinges', () => {
    expect(wallShearMost({ ...NOW, r: 7 }, 25, { hinge: true, phi: 2.52 }).value).toBeCloseTo(2.55, 9);
    expect(wallShearMost(LIMITED, 25, { hinge: true, phi: 1.5 }).value).toBeCloseTo(3.25, 9);
    expect(wallShearMost(NOW, 25, { hinge: false, phi: 2 })).toEqual({ value: 5, text: "0.20·f'c" });
    expect(wallShearMost(NOW, 60, { hinge: false, phi: 2 }).value).toBeCloseTo(8.5206, 4);
    const at = { fc: 25, pu: 3000, ag: 1.5, lw: 5, mu: 10, vu: 1 };
    expect(wallVc(NOW, at, true)).toBeCloseTo(0.835, 9);
    expect(wallVc(LIMITED, at, true)).toBeCloseTo(1.175, 9);
    expect(wallVc(BEFORE, at, true)).toBeCloseTo(0.848528, 6);
    expect(wallVc({ ...LIMITED_05, r: 3 }, at, true)).toBeCloseTo(0.925, 9);
    expect(wallVc(NOW, at, false)).toBeCloseTo(0.85, 9);
    expect(wallVc(NOW, { ...at, mu: 2 }, false)).toBeCloseTo(1.85, 9);
    expect(shearArea(0.3, 5)).toBeCloseTo(1.2, 9);
    expect(wallVs(1.5708, 420, 5, 0.15)).toBeCloseTo(1759.3, 1);
    expect(jointSteel(2000, 1000, 1, 420, 0.85)).toBeCloseTo(((2000 - 850) / (0.85 * 420000)) * 1e4, 9);
  });

  it('keeps a squat wall from sliding on its dowels and friction', () => {
    const o = { voe: 3000, asw: 40, af: 0.18, fc: 25, fy: 420, phi: 2.5, r: 5 }, s = sliding('2021', o);
    expect([s.dowel, s.friction]).toEqual([expect.closeTo(420, 6), expect.closeTo(1125, 6)]);
    expect(s.rd).toBeCloseTo(0.625, 9);
    expect(s.diagonal).toBeCloseTo(909.375, 6);
    expect(sliding('2021', { ...o, phi: 1.4 }).diagonal).toBeCloseTo(1455, 6);
    expect(sliding('2005', o).rd).toBeCloseTo(0.5, 9);
    expect(sliding('2021', { ...o, voe: 1500 }).diagonal).toBe(0);
  });

  it('keeps its strength and shear up the height as figures 3.4, 4.2 and 4.3 do', () => {
    expect(momentEnvelope(3, 5, 24)).toBe(1);
    expect(momentEnvelope(17, 5, 24)).toBeCloseTo(0.5, 9);
    expect(momentEnvelope(17, 5, 24, 0.4)).toBeCloseTo(0.7, 9);
    expect([0, 4, 8, 20].map((z) => +shearEnvelope(z, 24).toFixed(6))).toEqual([1, 0.75, 0.5, 0.5]);
    expect(dualDynamic(1.5, 0.6)).toBeCloseTo(1.3, 9);
  });

  it('spreads the laps of its hinge zone, or joins them with couplers', () => {
    const near = (got: number[] | null, want: number[]) => { expect(got).toHaveLength(want.length); want.forEach((x, i) => expect(got![i]).toBeCloseTo(x, 9)); };
    near(lapRises(NOW, 0.8, 4), [0, 1.2, 2.4]);
    near(lapRises(NOW, 0.8, 2.9), [0, 0.8, 1.6]);
    expect(lapRises(NOW, 0.8, 2.3)).toBeNull();
    near(lapRises(BEFORE, 0.5, 3), [0, 1, 2]);
    expect(lapRises(BEFORE, 0.64, 3)).toBeNull();
    near(lapRises(LIMITED, 0.8, 2.3), [0, 1.2]);
    expect(couplerRises(NOW)).toEqual([0.6, 1.2]);
    expect(couplerRises(LIMITED)).toEqual([0.6]);
    expect(lapLeg(16, 420, 420, 0.16)).toBeCloseTo(0.5333, 4);
  });
});

describe('coupled walls to 3.8, by hand', () => {
  it('sums the coupling beams over a level, less for many of them', () => {
    expect(couplingAxial([200, 200, 200, 200, 200])).toBeCloseTo(937.5, 9);
    expect(couplingAxial(Array.from({ length: 25 }, () => 100))).toBeCloseTo(1875, 9);
  });

  it('puts diagonal bars in a stocky and loaded coupling beam', () => {
    const o = { ln: 1.2, h: 0.6, b: 0.25, d: 0.55, fc: 25 };
    expect(plainCoupling(NOW, o, 137)).toMatchObject({ plain: true, limit: expect.closeTo(137.5, 6) });
    expect(plainCoupling(NOW, o, 140).plain).toBe(false);
    expect(plainCoupling(LIMITED, o, 270).plain).toBe(true);
    expect(plainCoupling(NOW, { ...o, ln: 1.3 }, 500).plain).toBe(true);
    expect(plainCoupling(BEFORE, { ...o, ln: 1.3 }, 500).plain).toBe(false);
    expect(plainCoupling({ ...LIMITED_05, r: 3 }, o, 274).plain).toBe(true);
    expect(couplingDiagonal(250, 420, 0.4472)).toBeCloseTo(7.3946, 3);
    expect(couplingOverstrength(8.04, 420, 0.4472)).toBeCloseTo(422.83, 1);
  });
});
