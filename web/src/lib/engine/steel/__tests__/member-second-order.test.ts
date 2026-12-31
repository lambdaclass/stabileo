import { describe, expect, it } from 'vitest';
import { addedMoment, bendingStiffness, eulerRatio, type MomentStation } from '../member-second-order';

const EI = 9300, L = 8, EULER = (Math.PI ** 2 * EI) / L ** 2;
const grid = (n: number, m: (x: number) => number, v: (x: number) => number): MomentStation[] =>
  Array.from({ length: n + 1 }, (_, i) => ({ t: i / n, m: m((i / n) * L), slope: v((i / n) * L) }));
const uniform = (q: number, n = 10) => grid(n, (x) => (q * x * (L - x)) / 2, (x) => q * (L / 2 - x));
const ends = (a: number, b: number, n = 10) => grid(n, (x) => a + ((b - a) * x) / L, () => (b - a) / L);

describe('the moment a compressed member adds with its own deflection', () => {
  it.each([0.02, 0.1, 0.326, 0.6, 0.9])('is the closed form of a pinned member under uniform load, at %f of its Euler load', (ratio) => {
    const q = 11.89, first = (q * L * L) / 8, u = (Math.PI / 2) * Math.sqrt(ratio);
    for (const n of [1, 2, 10, 20]) {
      const s = uniform(q, n), at = addedMoment(s, ratio * EULER, L, EI)!;
      expect(first + at(0.5)).toBeCloseTo((first * 2 * (1 / Math.cos(u) - 1)) / u ** 2, 8);
      expect(at(0)).toBeCloseTo(0, 10);
      expect(at(1)).toBeCloseTo(0, 8);
    }
  });

  it('is the secant formula under equal end moments, and the general one under any two', () => {
    for (const ratio of [0.1, 0.326, 0.8]) for (const [a, b] of [[95, 95], [95, 0], [95, -95], [-40, 70]] as const) {
      const k = Math.sqrt((ratio * EULER) / EI), at = addedMoment(ends(a, b, 1), ratio * EULER, L, EI)!;
      for (const t of [0.1, 0.37, 0.5, 0.93]) {
        const exact = (a * Math.sin(k * L * (1 - t)) + b * Math.sin(k * L * t)) / Math.sin(k * L);
        expect(a + (b - a) * t + at(t)).toBeCloseTo(exact, 8);
      }
    }
  });

  it('takes a load at a point and a moment at a point by their jumps', () => {
    const P = 60, a = 3, N = 0.4 * EULER, k = Math.sqrt(N / EI);
    const load: MomentStation[] = [
      { t: 0, m: 0, slope: (P * (L - a)) / L }, { t: a / L, m: (P * a * (L - a)) / L, slope: (P * (L - a)) / L },
      { t: a / L, m: (P * a * (L - a)) / L, slope: (-P * a) / L }, { t: 1, m: 0, slope: (-P * a) / L },
    ];
    const under = (P * Math.sin(k * a) * Math.sin(k * (L - a))) / (k * Math.sin(k * L));
    expect(load[1]!.m + addedMoment(load, N, L, EI)!(a / L)).toBeCloseTo(under, 8);
    const C = 50;
    const couple: MomentStation[] = [{ t: 0, m: 0, slope: C / L }, { t: a / L, m: (C * a) / L, slope: C / L }, { t: a / L, m: (C * a) / L - C, slope: C / L }, { t: 1, m: 0, slope: C / L }];
    expect(couple[1]!.m + addedMoment(couple, N, L, EI)!(a / L)).toBeCloseTo((C * Math.sin(k * a) * Math.cos(k * (L - a))) / Math.sin(k * L), 8);
  });

  it('adds nothing twice: a member cut in the model has the same moment in its pieces', () => {
    const q = 11.89, N = 0.326 * EULER, whole = addedMoment(uniform(q), N, L, EI)!;
    const m2 = (x: number) => (q * x * (L - x)) / 2 + whole(x / L), half = L / 2;
    const piece: MomentStation[] = Array.from({ length: 6 }, (_, i) => {
      const x = (i / 5) * half, straight = (q * x * (half - x)) / 2 + (m2(half) * x) / half;
      return { t: i / 5, m: straight, slope: q * (half / 2 - x) + m2(half) / half };
    });
    const at = addedMoment(piece, N, half, EI)!;
    for (const i of [1, 2, 3, 4]) expect(piece[i]!.m + at(i / 5)).toBeCloseTo(m2((i / 5) * half), 8);
  });

  it('is held at the supports the member declares, each part as a member of its own', () => {
    const N = 2 * EULER, at = addedMoment(uniform(10), N, L, EI, [0, 0.5, 1])!;
    expect(at(0.5)).toBeCloseTo(0, 8);
    const half = uniform(10).slice(0, 6).map((s) => ({ ...s, t: s.t * 2 })), own = addedMoment(half, N, L / 2, EI)!;
    for (const t of [0.1, 0.25, 0.4]) { expect(at(t)).toBeCloseTo(own(2 * t), 8); expect(at(1 - t)).toBeCloseTo(at(t), 8); }
    const thirds = addedMoment(uniform(10), N, L, EI, [0, 1 / 3, 2 / 3, 1])!;
    for (const t of [1 / 3, 2 / 3]) expect(thirds(t)).toBeCloseTo(0, 8);
  });

  it('reads an angle and a Z by their least inertia, and any other section by its own axes', () => {
    const L100 = { shape: 'L', h: 0.1, b: 0.1, t: 0.01, a: 19.2e-4, iy: 177e-8, iz: 177e-8 };
    expect(bendingStiffness(L100, 200000).weak / 200e6 / 1e-8).toBeCloseTo(73, -1);
    expect(bendingStiffness(L100, 200000).strong).toBe(bendingStiffness(L100, 200000).weak);
    const z = bendingStiffness({ shape: 'Z', h: 0.2, b: 0.07, c: 0.02, t: 0.002, iy: 446e-8, iz: 81e-8 }, 200000);
    expect(z.strong).toBe(z.weak);
    expect(z.weak / 200e6).toBeLessThan(81e-8);
    expect(z.weak).toBeGreaterThan(0);
    expect(bendingStiffness({ shape: 'I', iy: 5696e-8, iz: 2003e-8 }, 200000, 0.8)).toEqual({ strong: 0.8 * 200e6 * 5696e-8, weak: 0.8 * 200e6 * 2003e-8 });
  });

  it('has no answer at the Euler load or past it', () => {
    expect(eulerRatio(EULER, L, EI)).toBeCloseTo(1, 12);
    expect(addedMoment(uniform(1), EULER * 1.0001, L, EI)).toBeNull();
    expect(addedMoment(uniform(1), EULER * 4, L, EI)).toBeNull();
  });
});
