import { describe, expect, it } from 'vitest';
import { barArea } from '../../../rc-sheets/bars';
import { aggregateFactor, basicShearStress, bucklingLeg, concreteRange, leastShearSteel, shearStressLimit, stirrupShear } from '../basis';
import { beamHoops103, beamRhoLeast, beamRhoMost, beamShearMost, beamShearSpacing, beamSlenderness, beamVc, compressionShare, cutReach103, diagonalFrom, elasticShear, hingedMomentAt, hingesInSpan, shearToResist, slabReach, swayShear, throughBar, widestWeb, yieldReach } from '../beam';

const full = { edition: '2021', ductility: 'full' } as const, old = { edition: '2005', ductility: 'full' } as const;

describe("INTI's worked example of the 2005 edition: beams", () => {
  it('measures the slenderness of the three storeys', () => {
    for (const [b, h, ln, long, area] of [[0.4, 0.8, 5.65, 14.1, 28.3], [0.35, 0.7, 5.7, 16.3, 32.6], [0.3, 0.6, 5.85, 19.5, 39]] as const) {
      const x = beamSlenderness('2005', { b, h, ln, flanged: false });
      expect(Math.abs(x.length.value - long)).toBeLessThan(0.051);
      expect(Math.abs(x.area!.value - area)).toBeLessThan(0.051);
    }
  });
  it('bounds the steel ratio', () => {
    expect(beamRhoMost(25, 420)).toBeCloseTo(0.0139, 4);
    expect(beamRhoLeast('2005', 25, 420)).toBeCloseTo(0.003, 4);
  });
  it('sizes the legs that hold the bars', () => {
    expect(bucklingLeg(barArea(20), 420, 420, 0.12, 20) * 100).toBeCloseTo(19.6, 1);
    expect(bucklingLeg(4.147, 420, 420, 0.096, 16) * 100).toBeCloseTo(25.9, 1);
    expect(beamHoops103('full', 0.75, 16).value).toBeCloseTo(0.096, 9);
  });
  it('gives the shear of V148 from its hinges at the axes', () => {
    expect(swayShear({ neg: 720.9, pos: 0 }, { neg: 0, pos: 929.3 }, 4.5)).toBeCloseTo(366.7, 1);
    const own = shearToResist(53.4, 366.7);
    expect(own.vn).toBeCloseTo(420.1, 1);
    expect(420.1 / (0.4 * 0.75 * 1000)).toBeCloseTo(1.4, 2);
    expect(420.1).toBeLessThan(beamShearMost(25, 0.4, 0.75));
  });
  it('takes no concrete in the hinge and 0.56 MPa past it', () => {
    expect(beamVc(old, { fc: 25, rho: 0.004188, aggregate: 20, hinge: true })).toBe(0);
    expect(beamVc(old, { fc: 25, rho: 0.004188, aggregate: 20, hinge: false })).toBeCloseTo(0.56, 2);
  });
});

describe('beams by edition', () => {
  it('lets a web cast with its slab be more slender', () => {
    expect(beamSlenderness('2021', { b: 0.2, h: 0.5, ln: 6, flanged: true })).toMatchObject({ length: { value: 30, most: 37.5 }, area: null, width: { least: 0.18 } });
    expect(beamSlenderness('2005', { b: 0.2, h: 0.5, ln: 6, flanged: true }).length.most).toBeCloseTo(35.7, 1);
    expect(beamSlenderness('2021', { b: 0.2, h: 0.5, ln: 2, flanged: false, cantilever: true })).toMatchObject({ length: { most: 15 }, area: { most: 60 } });
  });
  it('asks more steel where the flange pulls, in 2021 only', () => {
    expect(beamRhoLeast('2021', 25, 420)).toBeCloseTo(1.4 / 420, 9);
    expect(beamRhoLeast('2021', 40, 420)).toBeCloseTo((0.25 * Math.sqrt(40)) / 420, 9);
    expect(beamRhoLeast('2021', 25, 420, { flangeInTension: true })).toBeCloseTo(2.2 / 420, 9);
    expect(beamRhoLeast('2021', 25, 420, { flangeInTension: true, cantilever: true })).toBeCloseTo(2.8 / 420, 9);
    expect(beamRhoLeast('2005', 25, 420, { flangeInTension: true })).toBeCloseTo(0.00298, 5);
  });
  it('reaches into the slab as each edition says', () => {
    const d = { b: 0.3, h: 0.6, lb: 6 };
    expect(slabReach('2021', d, { hs: 0.15 })).toBeCloseTo(0.6, 9);
    expect(slabReach('2021', d, { hs: 0.08 })).toBeCloseTo(0.6, 9);
    expect(slabReach('2021', { ...d, lb: 4 }, { hs: 0.15 })).toBeCloseTo(0.5, 9);
    expect(slabReach('2021', d, { hs: 0.15, clear: 1, next: 0.6 })).toBeCloseTo(0.5, 9);
    expect(slabReach('2005', d, { hs: 0.15 })).toBeCloseTo(1.35, 9);
    expect(slabReach('2005', d, { hs: 0.15, clear: 1.7 })).toBeCloseTo(0.85, 9);
  });
  it('relaxes the hinge for limited ductility', () => {
    expect(compressionShare('full')).toBe(0.5);
    expect(compressionShare('limited')).toBe(0.375);
    expect(beamHoops103('limited', 0.55, 12).value).toBeCloseTo(0.12, 9);
    expect(beamHoops103('full', 0.55, 12).value).toBeCloseTo(0.072, 9);
    expect(beamHoops103('full', 0.55, 25, true).value).toBeCloseTo(0.55 / 3, 9);
    const o = { fc: 25, rho: 0.01, aggregate: 20 };
    expect(beamVc({ edition: '2021', ductility: 'limited' }, { ...o, hinge: true })).toBeCloseTo(beamVc(full, { ...o, hinge: false }) / 2, 9);
  });
  it('caps the shear at the elastic response with its own φ', () => {
    expect(elasticShear(-100, { edition: '2021', r: 6 })).toBeCloseTo(400, 9);
    expect(elasticShear(-100, { edition: '2005', r: 6 })).toBeCloseTo(480, 9);
    expect(elasticShear(100, { edition: '2021' })).toBeUndefined();
    expect(elasticShear(100, { edition: '2021', r: 1 })).toBeCloseTo(100, 9);
    expect(shearToResist(50, 400, 200)).toMatchObject({ own: 450, capped: true });
    expect(shearToResist(50, 400, 200).vn).toBeCloseTo(250 / 0.85, 9);
    expect(shearToResist(50, 100, 200)).toMatchObject({ vn: 150, capped: false });
  });
  it('asks diagonal bars only where the shear truly turns', () => {
    expect(diagonalFrom(25, 0.3, 0.5, -0.1)).toBe(Infinity);
    expect(diagonalFrom(25, 0.3, 0.5, -1)).toBeCloseTo(0.25 * 5 * 150, 9);
    expect(diagonalFrom(25, 0.3, 0.5, -0.2)).toBeCloseTo(0.45 * 5 * 150, 9);
  });
  it('halves the spacing past 0.07·f’c', () => {
    expect(beamShearSpacing(25, 0.3, 0.5, 200).value).toBeCloseTo(0.25, 9);
    expect(beamShearSpacing(25, 0.3, 0.5, 270).value).toBeCloseTo(0.125, 9);
  });
  it('sizes bars and webs by the column', () => {
    expect(throughBar(0.75)).toBeCloseTo(30, 9);
    expect(widestWeb(0.3, 0.8)).toBeCloseTo(0.6, 9);
    expect(widestWeb(0.6, 0.6)).toBeCloseTo(0.9, 9);
  });
});

describe('stresses', () => {
  it('stop growing past 50 MPa', () => {
    expect(shearStressLimit(25)).toBeCloseTo(4, 9);
    expect(shearStressLimit(70)).toBeCloseTo(0.85 * Math.sqrt(50), 9);
    expect(basicShearStress(25, 0.05)).toBeCloseTo(1, 9);
    expect(basicShearStress(70, 0.05)).toBeCloseTo(0.2 * Math.sqrt(50), 9);
  });
  it('weigh the aggregate in 2021 only', () => {
    expect([8, 10, 15, 20, 30].map((x) => +aggregateFactor('2021', x).toFixed(9))).toEqual([0.85, 0.85, 0.925, 1, 1]);
    expect(aggregateFactor('2005', 10)).toBe(1);
  });
  it('take the stirrups at their own yield', () => {
    expect(stirrupShear(1.253, 420, 0.75, 0.096)).toBeCloseTo(411.1, 1);
    expect(leastShearSteel(25, 420, 0.4, 0.2)).toBeCloseTo(0.794, 3);
    expect(concreteRange('2021')).toEqual({ min: 20, max: 70 });
  });
});

describe('bars', () => {
  it('start anchoring eight diameters into the column, or at its middle', () => {
    expect(yieldReach(0.75, 20)).toBeCloseTo(0.16, 9);
    expect(yieldReach(0.3, 25)).toBeCloseTo(0.15, 9);
  });
  it('follow the moment between two hinges, a line without load and a parabola with it', () => {
    const bare = { near: 300, far: 100, ln: 4, vg: 0 };
    expect(hingedMomentAt(bare, 200)).toBeCloseTo(1, 9);
    expect(hingedMomentAt(bare, 300)).toBe(0);
    const loaded = { ...bare, vg: 60 }, x = hingedMomentAt(loaded, 200);
    expect(300 - (400 / 4 + 60) * x + (60 / 4) * x * x).toBeCloseTo(200, 9);
    expect(x).toBeLessThan(1);
  });
  it('run ld + d past the face, 1.3·d past where the rest reach the moment, and to where they do without overstrength', () => {
    const m = { near: 300, far: 100, ln: 4, vg: 0 }, rest = (mo: number) => ({ mo, mn: mo / 1.4 });
    expect(cutReach103(m, { rest: rest(280), ld: 0.8, d: 0.5 })).toBeCloseTo(1.3, 9);
    expect(cutReach103(m, { rest: rest(150), ld: 0.8, d: 0.5 })).toBeCloseTo(1.5 + 0.65, 9);
    expect(cutReach103(m, { rest: rest(150), ld: 0.2, d: 0.2 })).toBeCloseTo((300 - 150 / 1.4) / 100, 9);
  });
  it('hinge in the span once its load leaves more shear than its hinges', () => {
    expect([99, 101].map((vg) => hingesInSpan({ near: 300, far: 100, ln: 4, vg }))).toEqual([false, true]);
  });
});
