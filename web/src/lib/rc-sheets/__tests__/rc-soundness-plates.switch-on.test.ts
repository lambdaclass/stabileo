import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { PunchingDemand } from '../punching-row';
import type { WallDemand } from '../wall-row';
import type { FootingContext, FootingDemand } from '../footing-types';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { SHEET_CODE_LIST, verifies, type SheetCode } from '../types';
import { barsArea, nominalMoment } from './nominal-section';

const fmt = makeFmt('.');
const RUNS = { seed: 2219, numRuns: Number(process.env.SOUNDNESS_RUNS ?? 12) };
const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const STEEL: Partial<Record<SheetCode, number>> = { 'en1992-1-1': 500, 'bs-en1992-1-1': 500, 'ce2021-concrete': 500, 'ntc2018-concrete': 450, 'nbr6118-2023': 500, 'is456-2000': 415, 'tcvn5574-2018': 400 };
const matOf = (code: SheetCode, concrete: number) => ({ fc: concrete, fy: STEEL[code] ?? 420 });
const said = <T>(x: T, run: () => void) => { try { run(); } catch (e) { throw new Error(`${JSON.stringify(x)}\n${(e as Error).message}`); } };

interface Joint { t: number; c: number; fc: number; tau: number }
const joint: fc.Arbitrary<Joint> = fc.record({ t: fc.constantFrom(0.18, 0.22, 0.28), c: fc.constantFrom(0.3, 0.4, 0.5), fc: fc.constantFrom(25, 30), tau: num(0.3, 1) });
/** A 3 m bay each way around an interior column; `tau`, the shear over ACI's 0.33·√f'c at d/2 with no factor. */
function punching(x: Joint, k = 1, thickness = x.t): PunchingDemand {
  const xy = [0, 3, 6].flatMap((py) => [0, 3, 6].map((px) => ({ x: px, y: py, z: 3 })));
  const shell = (id: number, nodes: number[]) => ({ elementId: id, nodeIds: nodes, points: nodes.map((n) => xy[n - 1]!) });
  const d = x.t - 0.03, v = k * x.tau * 0.33 * Math.sqrt(x.fc) * 1000 * 4 * (x.c + d) * d;
  return {
    key: 'punch:5', name: 'N5', thickness, adjoining: [shell(1, [1, 2, 5, 4]), shell(2, [2, 3, 6, 5]), shell(3, [5, 6, 9, 8]), shell(4, [4, 5, 8, 7])],
    joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: x.c, h: x.c, elementBelow: 101, elementAbove: 102,
      forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 400 + v, axialAbove: 400, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
  } as unknown as PunchingDemand;
}

describe.each(SHEET_CODE_LIST)('%s: punching', (code) => {
  const read = (x: Joint, k?: number, t?: number) => rulesFor(code).punchingRow(punching(x, k, t), { ...matOf(code, x.fc), cover: 0.02, topBarDia: 10 }, fmt);

  it('its stress stands within what separates the codes from 0.33·√f\'c on d/2, and past its strength the slab fails or takes studs', () => {
    for (const x of fc.sample(joint, RUNS)) said(x, () => {
      const r = read(x), stress = r.vu / r.phiVc;
      expect(stress / x.tau).toBeGreaterThan(1);
      expect(stress / x.tau).toBeLessThan(3.5);
      expect(verifies(r.status)).toBe(r.verifications.every((v) => v.ok));
      if (stress > 1.001) expect(r.verifications.length > 1 || !verifies(r.status)).toBe(true);
    });
  });

  it('grows with the load and falls with the slab\'s thickness, and four times the load fails', () => {
    const stress = (x: Joint, k?: number, t?: number) => { const r = read(x, k, t); return r.vu / r.phiVc; };
    for (const x of fc.sample(joint, RUNS)) said(x, () => {
      const u = stress(x);
      expect(stress(x, 1.2)).toBeGreaterThan(u - 1e-9);
      expect(stress(x, 1, x.t + 0.05)).toBeLessThan(u + 1e-9);
      expect(read(x, 4 / x.tau).status).toBe('fail');
    });
  });
});

interface Wall { l: number; t: number; fc: number; n: number; m: number; v: number }
const wall: fc.Arbitrary<Wall> = fc.record({ l: fc.constantFrom(2, 3, 5), t: fc.constantFrom(0.2, 0.25, 0.3), fc: fc.constantFrom(25, 30), n: num(0.02, 0.15), m: num(0.005, 0.05), v: num(0.1, 0.7) });
const wallDemand = (x: Wall, k = 1): WallDemand => {
  const a = x.fc * 1000 * x.l * x.t;
  return { key: 'wall:1', name: 'T1', length: x.l, height: 3, thickness: x.t, combos: [{ combo: 'U', pu: k * x.n * a, mu: k * x.m * a * x.l, vu: k * x.v * 1000 * x.l * x.t, muV: k * 2, muH: k * 2 }] };
};

describe.each(SHEET_CODE_LIST)('%s: walls', (code) => {
  const ctx = (x: Wall) => ({ mat: matOf(code, x.fc), cover: 0.02, barDia: 10, diameters: [8, 10, 12, 16, 20, 25] });

  it('the bars proposed verify, inside what equilibrium gives them', () => {
    for (const x of fc.sample(wall, RUNS)) said(x, () => {
      const r = rulesFor(code).wallRow(wallDemand(x), ctx(x), undefined, fmt);
      // No bars at all hold some of these 20 cm walls under EN 1992 without the links 9.6.4 asks for past 2 %.
      const short = r.verifications.filter((v) => !v.ok && v.label !== 'rcSheets.ec2.v.wallLinks').map((v) => v.label);
      // 12.2: under seven times its thickness TS 500 has no wall but a column.
      expect(short).toEqual(code === 'ts500-2000' && x.l < 7 * x.t - 1e-9 ? ['rcSheets.ts500.v.wallAspect'] : []);
      expect(verifies(r.status)).toBe(r.verifications.every((v) => v.ok));
      const a = r.adopted, m = wallDemand(x).combos[0]!, n = Math.floor(x.l / a.vertical.spacing);
      const layers = Array.from({ length: n + 1 }, (_, i) => ({ depth: Math.min(x.l - 0.03, 0.03 + i * (x.l - 0.06) / n), area: barsArea(a.curtains, a.vertical.diameter) }));
      const ends = a.boundary ? [0.1, x.l - 0.1].map((depth) => ({ depth, area: barsArea(a.boundary!.count, a.boundary!.diameter) })) : [];
      expect(m.mu / nominalMoment(x.t, x.l, [...layers, ...ends], x.fc, matOf(code, x.fc).fy, m.pu)!).toBeLessThan(1);
    });
  });

  it('a load that fails the bars fails them however much it grows', () => {
    for (const x of fc.sample(wall, RUNS)) said(x, () => {
      const bars = rulesFor(code).wallRow(wallDemand(x), ctx(x), undefined, fmt).adopted;
      const u = [1, 1.3, 1.8, 2.6, 4, 40].map((k) => rulesFor(code).wallRow(wallDemand(x, k), ctx(x), bars, fmt).utilization);
      expect(u.every((r, i) => i === 0 || u[i - 1]! <= 1.0001 || r > 1), u.join(' ')).toBe(true);
      expect(u[5]).toBeGreaterThan(1);
    });
  });
});

/** The codes whose sheets read a footing; the others say so and give no verdict. */
const WITH_FOOTINGS: readonly SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
/** `share`: the axial load over 0.35·f'c·c², which its column carries. */
interface Footing { share: number; ex: number; q: number; c: number; fc: number }
const footing: fc.Arbitrary<Footing> = fc.record({ share: num(0.15, 1), ex: num(0, 0.15), q: num(120, 400), c: fc.constantFrom(0.3, 0.4, 0.5), fc: fc.constantFrom(20, 25, 30) });
const loadOf = (x: Footing) => 0.35 * x.fc * 1000 * x.c * x.c * x.share;
const footingDemand = (x: Footing, k = 1): FootingDemand => {
  const at = (f: number, combo: string) => ({ combo, N: k * f * loadOf(x), Mx: 0, My: k * f * loadOf(x) * x.ex, Vx: 0, Vy: 0 });
  return { key: 'footing:n1', name: 'B1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: x.c, h: x.c }, service: at(1, 'D + L'), lateralLeftOut: 0, combos: [at(1.4, 'U')], soil: { name: 'S', allowable: x.q } };
};

describe.each(WITH_FOOTINGS)('%s: footings', (code) => {
  const ctx = (x: Footing): FootingContext => ({ ...matOf(code, x.fc), cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] });

  it('the footing proposed verifies, and its area carries the load by hand under the allowable pressure', () => {
    for (const x of fc.sample(footing, RUNS)) said(x, () => {
      const r = rulesFor(code).footingRow(footingDemand(x), ctx(x), undefined, fmt);
      expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
      expect(loadOf(x) / (r.B * r.L)).toBeLessThanOrEqual(x.q * 1.001);
      const kern = Math.max(r.B, r.L) / 6;
      if (x.ex < kern) expect(loadOf(x) / (r.B * r.L) * (1 + x.ex / kern)).toBeLessThanOrEqual(x.q * 1.34);
      expect(r.h).toBeGreaterThanOrEqual(0.2);
    });
  });

  it('three times the load on the same footing fails, and more load never reads less', () => {
    for (const x of fc.sample(footing, RUNS)) said(x, () => {
      const r = rulesFor(code).footingRow(footingDemand(x), ctx(x), undefined, fmt);
      const at = (k: number) => rulesFor(code).footingRow(footingDemand(x, k), ctx(x), r.adopted, fmt);
      expect(at(1.2).utilization).toBeGreaterThanOrEqual(r.utilization - 1e-9);
      expect(at(3).status).toBe('fail');
    });
  });
});

describe.each(SHEET_CODE_LIST.filter((c) => !WITH_FOOTINGS.includes(c)))('%s: footings', (code) => {
  it('gives no verdict: it says the code\'s footing is not read', () => {
    const [x] = fc.sample(footing, { seed: 1, numRuns: 1 });
    const r = rulesFor(code).footingRow(footingDemand(x!), { ...matOf(code, x!.fc), cover: 0.05, sizing: 'minimum', diameters: [12, 16] }, undefined, fmt);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.footCodeOut')?.ok).toBe(false);
    expect(verifies(r.status)).toBe(false);
  });
});
