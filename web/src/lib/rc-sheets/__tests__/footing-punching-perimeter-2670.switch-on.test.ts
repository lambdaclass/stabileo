import { describe, it, expect } from 'vitest';
import type { PressureField } from '../../engine/foundation/pressure-field';
import { footingPunching } from '../footing-mechanics';
import { punchingReading, type PunchingSite } from '../footing-punching';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';

const uniform = (q: number): PressureField => ({ at: () => q, qMax: q, contact: 1, plane: { a: 0, b: 0, c: q } } as unknown as PressureField);
const act = (N: number) => ({ combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 });
const root25 = 5;

describe('#2670 a footing column punches along the sides its critical section has inside the footing', () => {
  it.skip('known wrong result: #2670: a footing 0,8 m wide cut on both sides by the section keeps only the two 0,8 m sides: bo = 1,6 m, αs = 20', () => {
    const plan = { B: 0.8, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(1.6, 9);
    expect(r.Vu).toBeCloseTo(400 - 200 * 0.8 * 0.9, 9);
    expect(r.vu).toBeCloseTo(256 / (1.6 * 0.5) / 1000, 9);
    expect(r.phiVc).toBeCloseTo(0.75 * Math.min(0.33, 0.17 * 3, 0.083 * (2 + (20 * 0.5) / 1.6)) * root25, 9);
  });

  it.skip('known wrong result: #2670: the same column through the mat reading keeps those two sides', () => {
    const site: PunchingSite = { plan: { B: 0.8, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, d: 0.5, stub: 0, fc: 25, fy: 420, h: 0.6, cover: 0.05, reach: 1 };
    const r = punchingReading([{ f: uniform(200), a: act(400), combo: 'U' }], site)!;
    expect(r.bo).toBeCloseTo(1.6, 9);
    expect(r.vu).toBeCloseTo(256 / (1.6 * 0.5) / 1000, 9);
  });

  it.skip('known wrong result: #2670: a column 0,1 m in from an edge runs its two side faces to that edge: bo = 0,9 + 2 × 0,75 m', () => {
    const plan = { B: 3, L: 3, xc: 1.2, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(0.9 + 2 * 0.75, 9);
    expect(r.position).toBe('edge');
    expect(r.Vu).toBeCloseTo(400 - 200 * 0.75 * 0.9, 9);
    expect(r.vu).toBeGreaterThan(r.Vu / (r.bo * 0.5) / 1000);
  });

  it('a column flush with an edge keeps the three-sided section it had: bo = 0,9 + 2 × 0,65 m', () => {
    const plan = { B: 3, L: 3, xc: 1.3, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(0.9 + 2 * 0.65, 9);
    expect(r.position).toBe('edge');
  });

  it.skip('known wrong result: #2670: a column whose section clears the edge by a millimetre punches on all four sides; one 1 mm short, on three', () => {
    const clear = footingPunching(uniform(200), { B: 3, L: 3, xc: 1.5 - 0.2 - 0.251, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(clear.bo).toBeCloseTo(4 * 0.9, 9);
    expect(clear.position).toBe('interior');
    const short = footingPunching(uniform(200), { B: 3, L: 3, xc: 1.5 - 0.2 - 0.249, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(short.bo).toBeCloseTo(0.9 + 2 * (0.9 + 0.249 - 0.25), 9);
    expect(short.position).toBe('edge');
  });

  it('an interior column keeps bo = 4 × 0,9 m and vu = Vu/(bo·d) (negative case)', () => {
    const r = footingPunching(uniform(200), { B: 3, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(3.6, 9);
    expect(r.vu).toBeCloseTo((400 - 200 * 0.81) / (3.6 * 0.5) / 1000, 9);
  });

  it.skip('known wrong result: #2670: a combined footing 0,6 m wide punches each column on the two sides across its width: bo = 2 × 0,6 m', () => {
    const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
    const col = (key: string, name: string, x: number, N: number): FootingDemand => ({
      key, name, nodeId: Number(key.slice(9)), at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
      service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
      combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true },
    });
    const pair: FootingDemand = { ...col('footing:n1', 'C1', 0, 400), carried: col('footing:n2', 'C2', 3, 600) };
    const B = 3 + 0.3 + 2;
    const a: FootingAdopted = { B, L: 0.6, h: 0.6, ex: B / 2 - 0.15 - 1, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 12, spacing: 0.2 } };
    const r = analyseCombined(pair, ctx, a, { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE });
    expect(r.punching.map((p) => p.bo)).toEqual([expect.closeTo(1.2, 9), expect.closeTo(1.2, 9)]);
  });
});
