/** NBR 7190-1:2022 on hand values, its Tabela 8, and what more load, length or moisture does. */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { NBR7190_CLASSES, nbr7190Class, nbr7190Reference } from '../classes';
import { betaM, kc, kmod1, nbr7190Rows, type HumidityClass, type Nbr7190Demand } from '../member';
import { timberSection } from '../../../../design/materials/timber';

const c24 = nbr7190Reference(nbr7190Class('nbr7190-t3-c24')!);
const sec = timberSection({ b: 0.1, h: 0.2, a: 0.02 })!;
const dm = (o: Partial<Nbr7190Demand>, shares = [{ type: 'D', factor: 1.3 }, { type: 'L', factor: 1.5 }]): Nbr7190Demand =>
  ({ n: 0, vStrong: 0, vWeak: 0, mStrong: 0, mWeak: 0, comboName: 'U1', x: 0, caseTypes: [], shares, ...o });
const get = (rows: ReturnType<typeof nbr7190Rows>, key: string) => rows.find((r) => r.titleKey === `check.timber.${key}`)!;

describe('NBR 7190-1:2022', () => {
  it('kmod1 follows the leading variable action', () => {
    expect(kmod1([{ type: 'D', factor: 1.35 }])).toBe(0.6);
    expect(kmod1([{ type: 'D', factor: 1.35 }, { type: 'L', factor: 1.5 }, { type: 'W', factor: 0.84 }])).toBe(0.7);
    expect(kmod1([{ type: 'D', factor: 1.35 }, { type: 'L', factor: 0.75 }, { type: 'W', factor: 1.4 }])).toBe(0.9);
    expect(kmod1([{ type: 'D', factor: 1 }, { type: 'L', factor: 1 }, { type: 'W', factor: 1 }])).toBe(0.7);
    expect(kmod1([{ type: 'D', factor: 1.15 }, { type: 'E', factor: 1 }])).toBe(1.1);
  });

  it('βM is Tabela 8', () => {
    for (const [hb, v] of [[1, 6.0], [2, 8.8], [3, 12.3], [5, 19.5], [10, 37.6], [15, 55.8], [20, 74]] as const) expect(Math.abs(betaM(hb) - v)).toBeLessThan(0.11);
  });

  it('kc of a C24 column at λ = 100, by hand', () => {
    const rel = (100 / Math.PI) * Math.sqrt(21 / 7400);
    const k = 0.5 * (1 + 0.2 * (rel - 0.3) + rel ** 2);
    expect(rel).toBeCloseTo(1.6957, 3);
    expect(kc(100, 21, 7400, 'sawn').kc).toBeCloseTo(1 / (k + Math.sqrt(k ** 2 - rel ** 2)), 9);
    expect(kc(10, 21, 7400, 'sawn').kc).toBe(1);
  });

  it('bending, shear and tension of a braced 100 × 200, by hand', () => {
    const rows = nbr7190Rows(c24, sec, 1, { L: 3, Lb: 0 }, [dm({ mStrong: 5, vStrong: 6, n: 20 })]);
    expect(get(rows, 'bendingStrong').demand).toBeCloseTo(7.5, 6);
    expect(get(rows, 'bendingStrong').capacity).toBeCloseTo((0.7 * 24) / 1.4, 6);
    expect(get(rows, 'shear').demand).toBeCloseTo(0.45, 6);
    expect(get(rows, 'shear').capacity).toBeCloseTo((0.7 * 4) / 1.8, 3);
    expect(get(rows, 'tension').capacity).toBeCloseTo((0.7 * 14) / 1.4, 6);
    expect(get(rows, 'tensionBending').ratio).toBeCloseTo(1 / 7 + 7.5 / 12, 3);
  });

  it('a deep unbraced beam is limited by 6.5.6', () => {
    const deep = timberSection({ b: 0.05, h: 0.4, a: 0.02 })!;
    const r = get(nbr7190Rows(c24, deep, 1, { L: 6, Lb: 6 }, [dm({ mStrong: 5 })]), 'bendingStrong');
    expect(r.clause).toBe('6.5.6');
    expect(r.capacity).toBeCloseTo((0.7 * 11000) / (120 * betaM(8)), 3);
  });

  it('a stocky column adds the square of the compression; a slender one divides by kc', () => {
    const n = -60, m = 2;
    const short = get(nbr7190Rows(c24, sec, 1, { L: 0.3, Lb: 0 }, [dm({ n, mStrong: m })]), 'compressionBending');
    expect(short.clause).toBe('6.3.7');
    expect(short.ratio).toBeCloseTo((3 / 10.5) ** 2 + 3 / 12, 3);
    const tall = get(nbr7190Rows(c24, sec, 1, { L: 3, Lb: 0 }, [dm({ n, mStrong: m })]), 'compressionBending');
    const kcy = kc(3 / (0.1 / Math.sqrt(12)), 21, 7400, 'sawn').kc, kcx = kc(3 / (0.2 / Math.sqrt(12)), 21, 7400, 'sawn').kc;
    expect(tall.ratio).toBeCloseTo(Math.max(3 / (kcx * 10.5) + 0.25, 3 / (kcy * 10.5) + 0.7 * 0.25), 3);
  });

  it('a round section bends with its own modulus, not that of the square of equal area', () => {
    const round = timberSection({ h: 0.2, a: 0.0314, shape: 'circle' })!;
    const rows = nbr7190Rows(c24, round, 1, { L: 3, Lb: 3 }, [dm({ mStrong: 5, vStrong: 6 })]);
    expect(get(rows, 'bendingStrong').demand).toBeCloseTo(5 / ((Math.PI * 0.2 ** 3) / 32) / 1000, 3);
    expect(get(rows, 'shear').demand).toBeCloseTo(((4 / 3) * 6) / (Math.PI * 0.01) / 1000, 3);
  });

  it('Tabela 2 classes bend and pull at their compression strength', () => {
    const r = nbr7190Reference(nbr7190Class('nbr7190-t2-d40')!);
    expect([r.fb, r.ft, r.fc, r.fv, r.e, r.emin]).toEqual([40, 40, 40, 6, 14500, 10150]);
    expect(new Set(NBR7190_CLASSES.map((c) => c.id)).size).toBe(NBR7190_CLASSES.length);
  });

  it('more load, length or moisture never reads better', () => {
    const size = fc.double({ min: 0.04, max: 0.4, noNaN: true });
    const force = fc.double({ min: -80, max: 80, noNaN: true });
    fc.assert(fc.property(fc.constantFrom(...NBR7190_CLASSES), size, size, fc.double({ min: 0.2, max: 8, noNaN: true }), force, force, force, force, fc.constantFrom<HumidityClass>(1, 2, 3), fc.double({ min: 1.01, max: 3, noNaN: true }),
      (cls, b, h, L, n, m1, m2, v, hum, k) => {
        const ref = nbr7190Reference(cls), s = timberSection({ b, h, a: b * h })!;
        const at = (f: number, l: number, w: HumidityClass) => nbr7190Rows(ref, s, w, { L: l, Lb: l }, [dm({ n: f * n, mStrong: (f * m1) / 10, mWeak: (f * m2) / 20, vStrong: f * v })]);
        const now = at(1, L, hum);
        for (const worse of [at(k, L, hum), at(1, L * k, hum), at(1, L, (hum + 1) as HumidityClass)]) {
          for (const r of now.filter((x) => x.ratio! > 0)) expect(worse.find((x) => x.titleKey === r.titleKey)!.ratio!).toBeGreaterThanOrEqual(Math.min(1, r.ratio!) - 1.5e-3);
        }
      }), { numRuns: 300, seed: 7190 });
  });
});
