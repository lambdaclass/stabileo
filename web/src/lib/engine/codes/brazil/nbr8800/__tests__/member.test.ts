import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { SteelDesignParams } from '../../../argentina/cirsoc301';
import { checkNbr8800Member, checkNbr8800Members, nbr8800WeakShear } from '../member';
import { boxEffectiveModulus, branch, channelEffectiveRatio, elasticFlt, flexureStrength, pairLegFactor, teeElasticMoment } from '../flexure';
import { chiOf, effectiveWidth, kcOf, nbrSection } from '../section';
import { shearFactor, torsionStrength } from '../shear';
import { weldedPlateLag } from '../../../../steel/shear-lag';

const RUNS = Number(process.env.SOUNDNESS_RUNS ?? 60);
type P = SteelDesignParams;

/** An I of plates, m and MPa, its constants from the plates alone. */
function plateI(d: number, bf: number, tf: number, tw: number, o: Partial<P> = {}): P {
  const hw = d - 2 * tf, A = 2 * bf * tf + hw * tw;
  const Iz = (bf * d ** 3 - (bf - tw) * hw ** 3) / 12, Iy = (2 * tf * bf ** 3 + hw * tw ** 3) / 12;
  return { Fy: 345, Fu: 450, E: 200000, G: 77000, A, Iz, Iy, h: d, b: bf, tw, tf, L: 6, Lb: 6, shape: 'I', builtUp: true, loadPosition: 'web', ...o } as P;
}
function tube(h: number, b: number, t: number, o: Partial<P> = {}): P {
  const hi = h - 2 * t, bi = b - 2 * t;
  return { Fy: 300, Fu: 400, E: 200000, G: 77000, A: b * h - bi * hi, Iz: (b * h ** 3 - bi * hi ** 3) / 12, Iy: (h * b ** 3 - hi * bi ** 3) / 12, h, b, tw: t, tf: t, L: 3, Lb: 3, shape: 'RHS', ...o } as P;
}
function pipe(D: number, t: number, o: Partial<P> = {}): P {
  const Di = D - 2 * t, I = Math.PI * (D ** 4 - Di ** 4) / 64;
  return { Fy: 300, Fu: 400, E: 200000, G: 77000, A: Math.PI * (D * D - Di * Di) / 4, Iz: I, Iy: I, h: D, b: D, tw: t, tf: t, L: 3, Lb: 3, shape: 'CHS', ...o } as P;
}
const run = (p: P, f: Partial<{ Nu: number; Muz: number; Muy: number; Vu: number; Tu: number }>) => checkNbr8800Member(p, { Nu: 0, Muz: 0, Muy: 0, Vu: 0, ...f });

describe('NBR 8800:2024, strengths worked by hand', () => {
  it('tension, 5.2.2: yielding with γa1, rupture with γa2, and held without its ends', () => {
    const p = plateI(0.3, 0.15, 0.01, 0.006);
    expect(p.A * 1e6).toBeCloseTo(4680, 6);
    const held = run(p, { Nu: -500 }).tension!;
    expect(held.notEvaluated?.key).toBe('nbr88.refuse.ends');
    expect(held.pass).toBe(false);
    const ok = run({ ...p, tensionConnection: { resolved: { Ae: 3000e-6, steps: [], messages: [] } } } as P, { Nu: -500 }).tension!;
    expect(ok.values.phiPnYield).toBeCloseTo(4680 * 345 / 1.1 / 1e3, 6);
    expect(ok.capacity).toBeCloseTo(3000 * 450 / 1.35 / 1e3, 6);
    expect(ok.clause).toBe('5.2.2-b');
  });

  it('compression, 5.3: χ of the weak-axis Euler load, whole section', () => {
    const p = plateI(0.2, 0.2, 0.015, 0.009, { L: 4, Lb: 4 });
    const A = 7530, Iy = (2 * 15 * 200 ** 3 + 170 * 9 ** 3) / 12, Ne = Math.PI ** 2 * 200000 * Iy / 4000 ** 2;
    const l0 = Math.sqrt(A * 345 / Ne), c = run(p, { Nu: 800 }).compression!;
    expect(l0).toBeLessThan(1.5);
    expect(c.capacity).toBeCloseTo(0.658 ** (l0 * l0) * A * 345 / 1.1 / 1e3, 4);
    expect(c.values.Q).toBe(1);
  });

  it('a slender web in compression loses width by 5.3.4.2', () => {
    const p = plateI(0.8, 0.25, 0.016, 0.0063, { L: 3, Lb: 3 }), s = nbrSection(p, 'I')!;
    const c = run(p, { Nu: 100 }).compression!, lim = 1.49 * Math.sqrt(200000 / 345), bt = 768 / 6.3;
    const r = 1.31 * lim / bt / Math.sqrt(c.values.chi!), bef = 768 * (1 - 0.18 * r) * r;
    expect(c.values.Q! * s.A).toBeCloseTo(s.A - (768 - bef) * 6.3, 3);
  });

  it('the VS 550×64 of UFPR, FLM between λp and λr: 359.37 kN·m with the same clause as the 2008 edition', () => {
    const p = plateI(0.55, 0.25, 0.0095, 0.0063, { Fy: 250, Fu: 400, Lb: 0.1, L: 0.1 }), m = run(p, { Muz: 100 }).flexureStrong;
    const s = nbrSection(p, 'I')!, Mpl = s.Zx * 250 / 1e6, Mr = 0.7 * 250 * s.Wx / 1e6, r = Math.sqrt(800), lp = 0.38 * r, lr = 0.95 * Math.sqrt(kcOf(s) * 200000 / 175);
    expect(m.capacity).toBeCloseTo((Mpl - (Mpl - Mr) * (250 / 19 - lp) / (lr - lp)) / 1.1, 6);
    expect(m.capacity).toBeCloseTo(359.37, -1);
  });

  it('FLT of D.2.8-a against the closed form with Cw and J written out', () => {
    const p = plateI(0.4, 0.18, 0.012, 0.008, { L: 9, Lb: 9 }), s = nbrSection(p, 'I')!;
    const Iy = s.Iy, Cw = Iy * 388 ** 2 / 4, J = (2 * 180 * 12 ** 3 + 388 * 8 ** 3) / 3;
    const Mcr = Math.PI ** 2 * 200000 * Iy / 9000 ** 2 * Math.sqrt(Cw / Iy * (1 + 0.039 * J * 9000 ** 2 / Cw));
    expect(elasticFlt(s, 9000, 1)).toBeCloseTo(Mcr, 0);
    expect(run(p, { Muz: 10 }).flexureStrong.capacity).toBeCloseTo(Mcr / 1.1 / 1e6, 6);
    const top = run({ ...p, loadPosition: 'topFlange' } as P, { Muz: 10 }).flexureStrong.capacity;
    expect(top * 1.4).toBeCloseTo(Mcr / 1.1 / 1e6, 6);
  });

  it('shear, 5.4.3.1: the three stretches of a web without stiffeners, kv = 5.34', () => {
    const lp = 1.1 * Math.sqrt(5.34 * 200000 / 345), cap = (tw: number) => run(plateI(0.6, 0.2, 0.0125, tw), { Vu: 1 }).shear.capacity;
    const Vpl = (tw: number) => 0.6 * 600 * tw * 1e3 * 345 / 1.1 / 1e3;
    expect(cap(0.0125)).toBeCloseTo(Vpl(0.0125), 6);
    expect(cap(0.0085)).toBeCloseTo(Vpl(0.0085) * lp / (575 / 8.5), 6);
    expect(cap(0.005)).toBeCloseTo(Vpl(0.005) * 1.24 * (lp / 115) ** 2, 6);
    expect(nbr8800WeakShear(plateI(0.6, 0.2, 0.0125, 0.008), 10)!.capacity).toBeCloseTo(0.6 * 2 * 200 * 12.5 * 345 / 1.1 / 1e3, 6);
  });

  it('a tube in torsion, 5.5.2.1: WT of the median line, and 5.5.2.2 past 20 %', () => {
    const p = tube(0.2, 0.1, 0.008), s = nbrSection(p, 'RHS')!;
    const WT = 2 * 92 * 192 * 8 - 4.5 * (4 - Math.PI) * 512, TRd = torsionStrength(p, s, [])!;
    expect(TRd).toBeCloseTo(WT * 0.6 * 300 / 1.1 / 1e6, 6);
    const small = run(p, { Muz: 10, Vu: 20, Tu: 0.1 * TRd }), big = run(p, { Muz: 10, Vu: 20, Tu: 0.5 * TRd });
    expect(small.interaction?.clause).toBe('5.5.2.1');
    expect(big.interaction!.ratio).toBeCloseTo(big.flexureStrong.ratio + (big.shear.ratio + 0.5) ** 2, 9);
    expect(run(p, { Tu: 1.2 * TRd }).pass).toBe(false);
  });

  it('5.5.1.2 on both sides of 0.2', () => {
    const p = plateI(0.3, 0.2, 0.012, 0.008), cap = run(p, { Nu: 1, Muz: 1, Muy: 1 });
    const at = (n: number) => run(p, { Nu: n * cap.compression!.capacity, Muz: 0.3 * cap.flexureStrong.capacity, Muy: 0.2 * cap.flexureWeak!.capacity }).interaction!;
    expect(at(0.4).ratio).toBeCloseTo(0.4 + 8 / 9 * 0.5, 9);
    expect(at(0.1).ratio).toBeCloseTo(0.05 + 0.5, 9);
  });

  it('5.2.5-d for a plate welded along both edges', () => {
    expect(weldedPlateLag(0.1, 0.1, 0.01)).toBeCloseTo(0.75 * 0.95, 12);
    expect(weldedPlateLag(10, 0.1, 0.01)).toBeGreaterThan(0.999);
  });
});

describe('soundness of the NBR 8800:2024 curves', () => {
  it('no jump where one stretch meets the next', () => {
    expect(chiOf(1.5 - 1e-9)).toBeCloseTo(chiOf(1.5 + 1e-9), 2);
    fc.assert(fc.property(fc.double({ min: 200, max: 500, noNaN: true }), fc.double({ min: 1.2, max: 30, noNaN: true }), (fy, kv) => {
      const lp = 1.1 * Math.sqrt(kv * 2e5 / fy), lr = 1.37 * Math.sqrt(kv * 2e5 / fy);
      for (const x of [lp, lr]) expect(shearFactor(x * (1 - 1e-9), kv, 2e5, fy)).toBeCloseTo(shearFactor(x * (1 + 1e-9), kv, 2e5, fy), 2);
      const r = Math.sqrt(2e5 / fy);
      for (const x of [0.54 * r, 0.91 * r]) expect(pairLegFactor(x * (1 - 1e-9), 2e5, fy) - pairLegFactor(x * (1 + 1e-9), 2e5, fy)).toBeLessThan(0.03);
    }), { numRuns: RUNS, seed: 8800 });
  });

  it('the elastic FLT moment meets Mr at the λr the annex prints, for any Cb', () => {
    fc.assert(fc.property(fc.double({ min: 0.2, max: 0.9, noNaN: true }), fc.double({ min: 0.1, max: 0.35, noNaN: true }), fc.double({ min: 1, max: 3, noNaN: true }), (d, bf, Cb) => {
      const p = plateI(d, bf, 0.016, 0.0125, { Cb }), s = nbrSection(p, 'I')!, f = flexureStrength(p, s, 'strong', []);
      if ('refused' in f) return;
      expect(elasticFlt(s, f.Lr * 1e3, Cb) / (0.7 * s.fy * s.Wx)).toBeCloseTo(1, 1);
    }), { numRuns: RUNS, seed: 8801 });
  });

  it('a longer, thinner or weaker member is never stronger, and no strength passes its plastic one', () => {
    const shape = fc.record({ d: fc.double({ min: 0.15, max: 1.2, noNaN: true }), bf: fc.double({ min: 0.08, max: 0.4, noNaN: true }), tf: fc.double({ min: 0.006, max: 0.03, noNaN: true }), tw: fc.double({ min: 0.005, max: 0.02, noNaN: true }), L: fc.double({ min: 0.5, max: 12, noNaN: true }), welded: fc.boolean() });
    fc.assert(fc.property(shape, ({ d, bf, tf, tw, L, welded }) => {
      fc.pre(d > 3 * tf && bf > 2 * tw);
      const f = { Nu: 1, Muz: 1, Muy: 1, Vu: 1 }, at = (o: Partial<P>) => run(plateI(d, bf, tf, tw, { L, Lb: L, builtUp: welded, ...o }), f);
      const a = at({}), long = at({ L: L * 1.1, Lb: L * 1.1 }), s = nbrSection(plateI(d, bf, tf, tw), 'I')!;
      for (const k of ['compression', 'flexureStrong', 'flexureWeak'] as const) {
        if (a[k]!.notEvaluated) { expect(a[k]!.pass).toBe(false); continue; }
        expect(long[k]!.capacity).toBeLessThanOrEqual(a[k]!.capacity * (1 + 1e-9));
        expect(a[k]!.capacity).toBeGreaterThan(0);
      }
      expect(a.compression!.capacity).toBeLessThanOrEqual(s.A * s.fy / 1.1 / 1e3 * (1 + 1e-9));
      expect(a.flexureStrong.capacity).toBeLessThanOrEqual(Math.min(s.Zx, 1.5 * s.Wx) * s.fy / 1.1 / 1e6 * (1 + 1e-9));
      expect(a.flexureWeak!.capacity).toBeLessThanOrEqual(1.5 * s.Wy * s.fy / 1.1 / 1e6 * (1 + 1e-9));
      expect(a.shear.capacity).toBeLessThanOrEqual(0.6 * s.d * s.tw * s.fy / 1.1 / 1e3 * (1 + 1e-9));
      const double = run(plateI(d, bf, tf, tw, { L, Lb: L, builtUp: welded }), { Nu: 2, Muz: 2, Muy: 2, Vu: 2 });
      expect(double.unityRatio).toBeGreaterThanOrEqual(a.unityRatio);
    }), { numRuns: RUNS, seed: 8802 });
  });

  it('tubes: no strength past the plastic one, none grows with the length, none is NaN', () => {
    fc.assert(fc.property(fc.double({ min: 0.05, max: 0.5, noNaN: true }), fc.double({ min: 0.05, max: 0.5, noNaN: true }), fc.double({ min: 0.002, max: 0.012, noNaN: true }), fc.double({ min: 0.5, max: 12, noNaN: true }), fc.boolean(), (h, b, t, L, round) => {
      const make = (l: number) => (round ? pipe(h, t, { L: l, Lb: l }) : tube(h, b, t, { L: l, Lb: l })), f = { Nu: 5, Muz: 1, Muy: 1, Vu: 1, Tu: 0.5 };
      const a = run(make(L), f), z = run(make(1.2 * L), f), s = nbrSection(make(L), round ? 'CHS' : 'RHS')!;
      for (const [k, Z] of [['flexureStrong', s.Zx], ['flexureWeak', s.Zy]] as const) {
        if (a[k]!.notEvaluated) continue;
        expect(a[k]!.capacity).toBeGreaterThan(0);
        expect(a[k]!.capacity).toBeLessThanOrEqual(Z * s.fy / 1.1 / 1e6 * (1 + 1e-9));
        expect(z[k]!.capacity).toBeLessThanOrEqual(a[k]!.capacity * (1 + 1e-9));
      }
      if (!a.compression!.notEvaluated) expect(z.compression!.capacity).toBeLessThanOrEqual(a.compression!.capacity * (1 + 1e-9));
      expect(Number.isNaN(a.unityRatio)).toBe(false);
    }), { numRuns: RUNS, seed: 8803 });
  });

  it('an effective width never exceeds the plate and falls with the slenderness', () => {
    fc.assert(fc.property(fc.double({ min: 5, max: 400, noNaN: true }), fc.double({ min: 0.05, max: 1, noNaN: true }), fc.constantFrom('AA', 'tube', 'AL') as fc.Arbitrary<'AA'>, (bt, chi, kind) => {
      const bef = effectiveWidth(bt, 1, 36, kind, chi), more = effectiveWidth(bt * 1.05, 1, 36, kind, chi);
      expect(bef).toBeLessThanOrEqual(bt); expect(bef).toBeGreaterThan(0);
      expect(more / (bt * 1.05)).toBeLessThanOrEqual(bef / bt + 1e-9);
    }), { numRuns: RUNS, seed: 8804 });
  });

  it('an effective channel or box modulus stays under the whole one', () => {
    const u = nbrSection({ ...plateI(0.2, 0.075, 0.01, 0.006), shape: 'U' } as P, 'U')!;
    expect(channelEffectiveRatio(u, u.h)).toBeCloseTo(1, 12);
    expect(channelEffectiveRatio(u, u.h / 2)).toBeLessThan(1);
    const s = nbrSection(tube(0.3, 0.3, 0.006), 'RHS')!, a = { flange: 276, tf: 6, depth: 300, I: s.Ix };
    expect(boxEffectiveModulus(a, s.A, 276)).toBeCloseTo(s.Ix / 150, 6);
    expect(boxEffectiveModulus(a, s.A, 200)).toBeLessThan(s.Ix / 150);
  });

  it('a stem in compression buckles below one in tension', () => {
    expect(teeElasticMoment(2e5, 2e6, 5e4, 150, 3000, -1)).toBeLessThan(teeElasticMoment(2e5, 2e6, 5e4, 150, 3000, 1));
    expect(branch(10, 5, 20, 100, 70, 1)).toBeCloseTo(90, 12);
  });
});

describe('what cannot be computed is held, never passed', () => {
  it('a missing dimension, an unknown family, demand that is not a number', () => {
    const p = plateI(0.3, 0.2, 0.012, 0.008);
    expect(run({ ...p, tf: 0 } as P, { Muz: 1 })).toMatchObject({ pass: false, unevaluated: expect.arrayContaining(['flexureStrong']) });
    expect(run({ ...p, shape: 'C' } as unknown as P, { Vu: 1 }).shear.notEvaluated?.key).toBe('nbr88.refuse.shape');
    expect(run(p, { Muz: NaN }).pass).toBe(false);
    expect(run({ ...p, tw: 0.001, h: 0.6 } as P, { Muz: 1 }).flexureStrong.notEvaluated?.key).toBe('nbr88.refuse.webTooSlender');
  });

  it('answers in the order asked and skips the trace when told to', () => {
    const p = { ...plateI(0.3, 0.2, 0.012, 0.008), elementId: 7 }, f = { elementId: 7, Nu: 10, Muz: 5, Muy: 0, Vu: 3 };
    const [a, b] = [checkNbr8800Members([p], [f]), checkNbr8800Members([p], [f], { steps: false })];
    expect(a[0]!.flexureStrong.steps.length).toBeGreaterThan(3);
    expect(b[0]!.flexureStrong.steps).toEqual([]);
    expect(b[0]!.unityRatio).toBe(a[0]!.unityRatio);
  });
});
