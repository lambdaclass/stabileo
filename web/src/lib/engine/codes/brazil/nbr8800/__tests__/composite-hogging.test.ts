import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { concreteModulus } from '../../../../../data/non-metal-grades';
import type { CompositeJointSpec, HoggingSlab, SteelShape } from '../../../../design/materials/composite';
import { nbrCompositeRows, type NbrCompositeDemand } from '../composite';
import { studStrength, type BeamSpec } from '../composite-beam';
import { crackedSection, crackWidth, distortional, hoggingMoment, leastBars, webLimit } from '../composite-hogging';
import { barStrain, compositeJoint, lowerForce, lowerStiffness, neededRotation, studGroupStiffness, studStiffness } from '../composite-joint';

const shape = (h: number, b: number, tw: number, tf: number, fy = 345): SteelShape => ({
  kind: 'I', h, b, tw, tf, fy, fu: 450, rolled: true, a: 2 * b * tf + tw * (h - 2 * tf), iy: (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12, iz: 2 * tf * b ** 3 / 12,
});
const w410 = shape(0.403, 0.177, 0.0075, 0.0109);
const bars: HoggingSlab = { as: 12e-4, d: 0.0125, y: 0.115, studs: 12 };
const seat: CompositeJointSpec = { kind: 'seat', ha: 0.2, betaVm: 0.85, loading: 'uniform', bolts: { d: 0.02, grade: '8.8', rows: 2, s: 0.075 }, seat: { t: 0.0125, b: 0.177, fy: 345, fu: 450 } };
const beam: BeamSpec = { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.075, deck: { hF: 0.075, ribs: 'perpendicular', perRib: 1 }, studs: { count: 16, d: 0.019, fu: 415 }, hogging: { ...bars, joint: seat }, construction: 'shored', asT: 4e-4 };
const at = (mStrong: number, x = 0): NbrCompositeDemand => ({ n: 0, vStrong: 0, vWeak: 0, mStrong, mWeak: 0, comboName: 'U', x });
const pick = (rows: ReturnType<typeof nbrCompositeRows>, key: string) => rows.find((r) => r.titleKey === `check.composite.${key}`);

const anyShape = fc.record({ h: fc.double({ min: 0.2, max: 0.9, noNaN: true }), bh: fc.double({ min: 0.3, max: 0.9, noNaN: true }), tw: fc.double({ min: 0.005, max: 0.016, noNaN: true }), k: fc.double({ min: 1, max: 2.2, noNaN: true }), fy: fc.constantFrom(250, 300, 345) })
  .map(({ h, bh, tw, k, fy }) => shape(h, bh * h, tw, k * tw, fy));
const anyBars = fc.record({ as: fc.double({ min: 1e-4, max: 40e-4, noNaN: true }), d: fc.constantFrom(0.0125, 0.016, 0.02), y: fc.double({ min: 0.03, max: 0.15, noNaN: true }), studs: fc.integer({ min: 2, max: 40 }) });

/** The plastic moment by strips, its axis found by balance of forces. */
function strips(s: SteelShape, h: HoggingSlab): number {
  const N = 4000, d = s.h / N, fy = s.fy * 1e3 / 1.1, web = (k: number) => Math.max(0, Math.min((k + 1) * d, s.h - s.tf!) - Math.max(k * d, s.tf!));
  const total = Array.from({ length: N }, (_, k) => (s.b * (d - web(k)) + s.tw! * web(k)) * fy), all = total.reduce((a, b) => a + b, 0), T = Math.min(h.as * 500e3 / 1.15, all);
  let below = 0, k = 0;
  while (k < N && 2 * (below + total[k]!) < all + T) below += total[k++]!;
  const na = (k + ((all + T) / 2 - below) / (total[k] ?? 1)) * d;
  return T * (s.h + h.y - na) + total.reduce((a, f, i) => a + f * Math.abs((i + 0.5) * d - na), 0);
}

describe('NBR 8800:2024 L.2.4, the shape with the bars of the slab', () => {
  it('agrees with the plastic moment by strips', () => {
    fc.assert(fc.property(anyShape, anyBars, (s, h) => { expect(Math.abs(hoggingMoment(s, h).M / strips(s, h) - 1)).toBeLessThan(1e-5); }), { numRuns: 40 });
  });

  it('without bars it is the plastic moment of the shape, and bars only add to it and to the compressed web', () => {
    fc.assert(fc.property(anyShape, anyBars, fc.double({ min: 0.1, max: 1, noNaN: true }), (s, h, share) => {
      const Z = s.b * s.tf! * (s.h - s.tf!) + s.tw! * (s.h - 2 * s.tf!) ** 2 / 4, none = hoggingMoment(s, { ...h, as: 0 });
      expect(none.M).toBeCloseTo(Z * s.fy * 1e3 / 1.1, 6);
      const less = hoggingMoment(s, { ...h, as: h.as * share }), more = hoggingMoment(s, h);
      expect(less.M).toBeGreaterThanOrEqual(none.M - 1e-9);
      expect(more.M).toBeGreaterThanOrEqual(less.M - 1e-9);
      expect(more.web).toBeGreaterThanOrEqual(less.web - 1e-9);
    }));
  });

  it('the cracked section balances its first moments', () => {
    const c = crackedSection(w410, bars), n = 1.05;
    expect(w410.a * (c.y - w410.h / 2)).toBeCloseTo(n * bars.as * (w410.h + bars.y - c.y), 9);
    expect(c.Wbar * n * (w410.h + bars.y - c.y)).toBeCloseTo(c.I, 12);
    expect(c.I).toBeGreaterThan(w410.iy);
  });
});

describe('NBR 8800:2024 L.2.5, lateral-distortional buckling', () => {
  /** λdist by L.2.5.4 to L.2.5.6 for interior beams 3 m apart under a slab of 100 mm cracked at a third of its bending stiffness. */
  function whole(s: SteelShape, h: HoggingSlab, L: number, C: number): number {
    const E = 2e8, G = 77e6, h0 = s.h - s.tf!, tw = s.tw!, tf = s.tf!, Iafy = tf * s.b ** 3 / 12, J = (2 * s.b * tf ** 3 + h0 * tw ** 3) / 3;
    const k1 = 3 * concreteModulus('BR', 25) * 1e3 * 0.1 ** 3 / 12 / 3 / 3, k2 = E * tw ** 3 / (4 * h0 * (1 - 0.09)), kr = k1 * k2 / (k1 + k2);
    const eta = Math.sqrt(kr * L ** 4 / (E * Iafy * h0 ** 2)), ni = Math.sqrt(eta) / Math.PI, n1 = Math.max(1, Math.floor(ni)), n2 = Math.floor(ni) + 1, n = ni <= Math.sqrt(n1 * n2) ? n1 : n2;
    const c = crackedSection(s, h), kg = (0.31 + 0.69 * 0.05 ** ((c.y - s.h / 2) / h0)) * c.I / s.iy;
    const Mcr = C * kg / h0 * (G * J + E * Iafy * h0 ** 2 / L ** 2 * ((n * Math.PI) ** 2 + (eta / (n * Math.PI)) ** 2));
    return Math.sqrt(hoggingMoment(s, h, { bar: 1, steel: 1 }).M / Mcr);
  }

  it.each([[w410, 9], [shape(0.3, 0.15, 0.0071, 0.0107), 8], [shape(0.6, 0.22, 0.012, 0.019), 12]] as const)('the simplified slenderness is on the safe side of the whole procedure', (s, L) => {
    expect(distortional(s).lambda).toBeGreaterThan(whole(s, bars, L, 1));
  });

  it('follows its own powers', () => {
    const l = distortional(w410).lambda;
    expect(distortional(w410, 1.24).lambda).toBeCloseTo(l / Math.sqrt(1.24), 12);
    const h0 = 392.1, by = 2 * Math.sqrt(1 + 7.5 * h0 / (4 * 177 * 10.9)) * ((345 / 2e5) ** 2 * (h0 / 7.5) ** 3 * 10.9 / 177) ** 0.25;
    expect(l).toBeCloseTo(by, 10);
    expect(distortional(shape(0.2, 0.2, 0.016, 0.02, 250), 8)).toMatchObject({ chi: 1 });
  });
});

describe('NBR 8800:2024 L.5, cracking', () => {
  it('the least bars rise with the bar and with a tighter crack', () => {
    const with16 = leastBars(w410, beam, { ...bars, d: 0.016 }, 0.3), base = leastBars(w410, beam, bars, 0.3);
    expect(base.sigma).toBeCloseTo(416 * 0.3 ** 0.6 * Math.sqrt(25 / 12.5), 9);
    expect(base.as).toBeCloseTo(0.72 * base.kc * 3 * 1.5 * 0.075 / base.sigma, 12);
    expect(with16.as).toBeGreaterThan(base.as);
    expect(leastBars(w410, beam, bars, 0.2).as).toBeGreaterThan(base.as);
  });

  it('the crack takes the lesser of its two estimates and grows with the stress', () => {
    const w = (sigma: number) => crackWidth(beam, bars, sigma), k = 12.5 / (12.5 * 2.25) / 210000;
    expect(w(100)).toBeCloseTo(k * 100 * 3 * 100 / (0.3 * 25 ** (2 / 3)), 9);
    expect(w(300)).toBeGreaterThan(w(200));
    expect(w(0)).toBe(0);
  });
});

describe('NBR 8800:2024 Annex O, the composite joint', () => {
  it('the stiffness is that of three springs, solved as such', () => {
    const j = compositeJoint(w410, beam, 9)!, arm = 0.403 + 0.115, F = 1;
    expect(j.S).toBeCloseTo(F * arm / ((F / j.ks + F / j.kcs + F / j.ki) / arm), 6);
    expect(j.ks).toBeCloseTo(12e-4 * 210e6 / 0.1, 3);
    expect(j.M).toBeCloseTo(12e-4 * 500e3 / 1.15 * arm, 9);
    expect(j.Fs).toBeLessThan(j.Fcs);
  });

  it('studs by O.2.4.1', () => {
    expect(studStiffness(beam)).toBe(70e3);
    expect(studStiffness({ ...beam, deck: { hF: 0.075, ribs: 'perpendicular', perRib: 2 } })).toBe(50e3);
    expect(studStiffness({ ...beam, deck: undefined })).toBe(100e3);
    expect(studStiffness({ ...beam, deck: undefined, studs: { count: 8, d: 0.022, fu: 415 } })).toBe(120e3);
    expect(studStiffness({ ...beam, studs: { count: 8, d: 0.016, fu: 415 } })).toBeNull();
    const ds = 0.403 / 2 + 0.115, xi = w410.iy / (ds * ds * 12e-4), nu = Math.sqrt((xi + 1) * 12 * 70 * 1350 * (ds * 1e3) ** 2 / (200 * w410.iy * 1e12));
    expect(studGroupStiffness(w410, bars, 70e3, 9)).toBeCloseTo(12 * 70e3 / (nu - (nu - 1) * 0.518 / (ds * (xi + 1))), 3);
  });

  it('the bolted flange in N and mm, and a welded one rigid', () => {
    const ks = 75 / 80 + 0.375, kp = (t: number) => 24 * Math.min(1.25, ks) * 1.5 * t / 16 * 20 * 450;
    expect(lowerStiffness(w410, seat)).toBeCloseTo(2 / (1 / kp(12.5) + 1 / kp(10.9) + 16 / (16 * 800 * 400)), 3);
    expect(lowerStiffness(w410, { ...seat, kind: 'endPlate' })).toBe(Infinity);
    expect(lowerForce(w410, seat)).toBeCloseTo(4 * 0.45 * 800 * Math.PI * 100 / 1.35 / 1e3, 6);
    expect(lowerForce(w410, { ...seat, kind: 'endPlate' })).toBeCloseTo(1.25 * 345 / 1.1 * 177 * 10.9 / 1e3, 6);
  });

  it('the bars in concrete stretch less than bare ones and more than at yield', () => {
    fc.assert(fc.property(anyShape, anyBars, (s, h) => { const e = barStrain(s, beam, h); expect(e).toBeGreaterThanOrEqual(0); expect(e).toBeLessThan(0.05); }));
    expect(barStrain(w410, beam, { ...bars, as: 1e-4 })).toBe(0);
    expect(barStrain(w410, beam, bars)).toBeGreaterThan(500 / 210000);
  });

  it.each([[0.95, 350, 15, 'uniform', 29], [0.95, 250, 30, 'thirds', 67], [0.9, 350, 25, 'thirds', 60], [0.9, 250, 20, 'uniform', 27], [0.85, 350, 30, 'uniform', 34], [0.85, 250, 15, 'thirds', 19], [0.85, 300, 17.5, 'uniform', 17.5], [0.9, 200, 10, 'uniform', 21]] as const)('βvm %s, fy %s, L/dt %s, %s needs %s mrad', (betaVm, fy, slender, loading, mrad) => {
    expect(neededRotation({ ...seat, betaVm, loading }, fy, slender, false)! * 1e3).toBeCloseTo(mrad, 9);
    expect(neededRotation({ ...seat, betaVm, loading }, fy, slender, true)! * 1e3).toBeCloseTo(0.7 * mrad, 9);
  });

  it('nothing past the tables, and nothing for studs, bars or steels the annex leaves out', () => {
    expect(neededRotation(seat, 350, 31, true)).toBeNull();
    expect(neededRotation(seat, 380, 20, true)).toBeNull();
    expect(compositeJoint({ ...w410, fy: 380 }, beam, 9)).toBeNull();
    expect(compositeJoint(w410, { ...beam, hogging: { ...bars, d: 0.01, joint: seat } }, 9)).toBeNull();
    expect(compositeJoint(w410, { ...beam, hogging: { ...bars, joint: { ...seat, bolts: undefined } } }, 9)).toBeNull();
  });
});

describe('the rows over a support', () => {
  const geo = { L: 9, Lb: 1 };
  it('takes the bars with the shape, reduced by buckling, and the moment the joint can pass', () => {
    const rows = nbrCompositeRows(w410, beam, geo, [at(200, 4.5), at(-150)]), hog = hoggingMoment(w410, bars).M;
    expect(pick(rows, 'beamNegativeBars')).toMatchObject({ clause: 'L.2.4.1.3', demand: 150 });
    expect(pick(rows, 'beamNegativeBars')!.capacity).toBeCloseTo(hog, 2);
    expect(pick(rows, 'distortional')!.capacity).toBeCloseTo(distortional(w410).chi * hog, 2);
    expect(pick(rows, 'jointMoment')!.capacity).toBeCloseTo(12e-4 * 500e3 / 1.15 * 0.518, 2);
    expect(pick(rows, 'jointSeatShear')!.status).toBe('notVerified');
    expect(pick(rows, 'crackWidth')!.status).toBe('notVerified');
  });

  it('a semi-continuous beam gives up βvm of its positive moment', () => {
    const plain = pick(nbrCompositeRows(w410, { ...beam, hogging: undefined }, geo, [at(200)]), 'beamPositive')!, semi = pick(nbrCompositeRows(w410, beam, geo, [at(200)]), 'beamPositive')!;
    expect(semi.capacity! / plain.capacity!).toBeCloseTo(0.85, 4);
  });

  it('few studs fail, and few bars fail', () => {
    const rows = nbrCompositeRows(w410, { ...beam, hogging: { ...bars, studs: 2 } }, geo, [at(-50)]);
    expect(pick(rows, 'hoggingStuds')!.status).toBe('fail');
    expect(pick(rows, 'hoggingStuds')!.capacity).toBeCloseTo(2 * studStrength(beam.studs!, 25, beam.deck), 2);
    expect(pick(nbrCompositeRows(w410, { ...beam, hogging: { ...bars, as: 1e-4 } }, geo, [at(-50)]), 'leastBars')!.status).toBe('fail');
  });

  it('a slender web leaves the moment to the steel and says why', () => {
    const thin = shape(0.9, 0.25, 0.0085, 0.0125), many = { ...bars, as: 40e-4 };
    expect(hoggingMoment(thin, many).web).toBeGreaterThan(webLimit(345));
    const rows = nbrCompositeRows(thin, { ...beam, hogging: many }, geo, [at(-100)]);
    expect(pick(rows, 'hoggingSection')!.status).toBe('unsupported');
    expect(pick(rows, 'beamNegative')!.clause).toMatch(/^L\.2\.4, /);
  });

  it('service: bars, shape and crack from the moments of each stage', () => {
    const service = [{ comboName: 'S', x: 0, before: -20, after: -80 }], rows = nbrCompositeRows(w410, beam, { ...geo, stage: { ultimate: service, service } }, [at(-150)]), c = crackedSection(w410, bars);
    const sigma = 80 / c.Wbar / 1e3;
    expect(pick(rows, 'barService')!.demand).toBeCloseTo(sigma, 2);
    expect(pick(rows, 'crackWidth')!.demand).toBeCloseTo(crackWidth(beam, bars, sigma), 2);
    expect(pick(rows, 'serviceStress')!.demand).toBeCloseTo((20 / (2 * w410.iy / w410.h) + 80 / c.Wbottom) / 1e3, 2);
  });

  it('more load never passes what less load failed', () => {
    fc.assert(fc.property(anyShape, anyBars, fc.double({ min: 5, max: 800, noNaN: true }), fc.double({ min: 1, max: 3, noNaN: true }), (s, h, M, k) => {
      const run = (m: number) => Math.max(...nbrCompositeRows(s, { ...beam, hogging: { ...h, joint: seat } }, geo, [at(-m)]).map((r) => r.ratio ?? 0));
      expect(run(k * M)).toBeGreaterThanOrEqual(run(M));
    }), { numRuns: 60 });
  });
});
