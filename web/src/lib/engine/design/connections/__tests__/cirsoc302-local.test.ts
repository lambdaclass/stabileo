import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { tubeLocalForceRows, type LocalForceInput } from '../cirsoc302-local';

/** Expected values: the expressions of chapter 8 evaluated apart, in the text's cm, MPa and kN. */
const tube = { B: 200, H: 150, t: 6, Fy: 250 }, f = 100;
const across = (p: Partial<LocalForceInput>): LocalForceInput => ({ kind: 'transverse', shape: 'rect', tube, seamed: true, P: 40, t1: 10, N: 10, Fy1: 250, b1: 120, ...p });
const caps = (i: LocalForceInput) => tubeLocalForceRows(i).map((r) => [r.clause!.replace(/.*\(|\)/g, ''), r.capacity!]);
const expectCaps = (i: LocalForceInput, want: ReadonlyArray<readonly [string, number]>) => {
  const got = caps(i);
  expect(got.map((g) => g[0])).toEqual(want.map((w) => w[0]));
  got.forEach((g, n) => expect(g[1]).toBeCloseTo(want[n]![1], 2));
};

describe('CIRSOC 302-2005, chapter 8', () => {
  it('a plate across a rectangular tube, by its width', () => {
    expectCaps(across({}), [['8.1.2', 51.3]]);
    expectCaps(across({ b1: 180 }), [['8.1.2', 76.95], ['8.1.5', 109.44]]);
    expectCaps(across({ b1: 200, opposed: true }), [['8.1.2', 85.5], ['8.1.3', 156.75], ['8.1.4', 349.9021], ['8.1.6', 472.0902]]);
  });

  it('a pull leaves out crippling and buckling, and a seamless tube takes the full φ', () => {
    expectCaps(across({ b1: 200, opposed: true, P: -40, seamed: false }), [['8.1.2', 90], ['8.1.3', 165]]);
  });

  it('a plate along the face, a cap plate and the round tube', () => {
    expectCaps({ kind: 'longitudinal', shape: 'rect', tube, seamed: true, P: 20, t1: 10, N: 150, f }, [['8.2.2', 40.4256]]);
    const cap: LocalForceInput = { kind: 'cap', shape: 'rect', tube, seamed: true, P: 300, t1: 12, N: 100, walls: 2 };
    expectCaps(cap, [['8.3.1', 228], ['8.3.2', 415.4291]]);
    expect(tubeLocalForceRows(cap)[0]!.demand).toBe(150);
    const pipe = { shape: 'round' as const, tube: { D: 168.3, t: 8, Fy: 250 }, seamed: true, P: 20, t1: 10, f };
    expectCaps({ ...pipe, kind: 'transverse', b1: 100 }, [['8.1.1', 128.3167]]);
    expectCaps({ ...pipe, kind: 'longitudinal', N: 150 }, [['8.2.1', 81.3907]]);
  });

  it('refuses what the chapter does not read', () => {
    for (const i of [across({ b1: 210 }), { ...across({}), shape: 'round' as const, kind: 'cap' as const, tube: { D: 168.3, t: 8, Fy: 250 } }, { ...across({}), kind: 'longitudinal' as const, t1: 200 }]) {
      expect(tubeLocalForceRows(i).map((r) => r.status)).toEqual(['unsupported']);
    }
  });

  it('strengths are finite and positive, never grow with the tube’s compression, and never exceed the seamless ones', () => {
    const any = fc.record({ kind: fc.constantFrom('transverse' as const, 'longitudinal' as const, 'cap' as const), b: fc.double({ min: 0.1, max: 1, noNaN: true }), t: fc.double({ min: 2, max: 16, noNaN: true }), N: fc.double({ min: 1, max: 300, noNaN: true }), f: fc.double({ min: 0, max: 250, noNaN: true }), P: fc.double({ min: -500, max: 500, noNaN: true }) });
    fc.assert(fc.property(any, (v) => {
      const at = (stress: number, seamed = true) => tubeLocalForceRows({ kind: v.kind, shape: 'rect', tube: { ...tube, t: v.t }, seamed, P: v.P, b1: v.b * 200, t1: 10, N: v.N, f: stress, opposed: true }).map((r) => r.capacity!);
      const here = at(v.f), relaxed = at(0), seamless = at(v.f, false);
      here.forEach((c, n) => { expect(c).toBeGreaterThan(0); expect(Number.isFinite(c)).toBe(true); expect(c).toBeLessThanOrEqual(relaxed[n]!); expect(c).toBeLessThanOrEqual(seamless[n]!); });
    }), { seed: 302, numRuns: 500 });
  });
});
