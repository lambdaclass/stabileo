import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupMoments } from '../pile-cap';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const demand = (My: number): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 700, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 980, Mx: 0, My, Vx: 0, Vy: 0 }],
  soil: { name: 'S', allowable: 150 }, piles: spec,
});
const base = footingRow(demand(0), ctx, undefined, fmt).adopted;
const diagonal = { ...base, B: 2.6, L: 2.6, h: 1, ex: 0, ey: 0, x: { dia: 20, spacing: 0.1 }, y: { dia: 20, spacing: 0.1 }, piles: { ...base.piles!, at: [[-0.75, -0.75], [0.75, 0.75]] as Array<[number, number]> } };
const moments = (at: Array<[number, number]>, Sx: number, Sy: number) => {
  const g = groupMoments(at, Sx, Sy), R = at.map((p) => g.a * p[0] + g.b * p[1]);
  return { ...g, mx: R.reduce((t, r, i) => t + r * at[i]![0], 0), my: R.reduce((t, r, i) => t + r * at[i]![1], 0) };
};

describe('a pile group\'s moments with Σxy', () => {
  it('an irregular group\'s loads give back both moments', () => {
    const at: Array<[number, number]> = [[-4 / 3, -2 / 3], [2 / 3, -2 / 3], [2 / 3, 4 / 3]];
    const m = moments(at, 100, -40);
    expect(m.unheld).toBe(0);
    expect(m.mx).toBeCloseTo(100, 9);
    expect(m.my).toBeCloseTo(-40, 9);
  });

  it('two piles on a diagonal take only the moment along their line and leave the rest unheld', () => {
    const m = moments([[-1, -1], [1, 1]], 100, 0);
    expect(m.mx).toBeCloseTo(50, 9);
    expect(m.my).toBeCloseTo(50, 9);
    expect(m.unheld).toBeCloseTo(100 / Math.SQRT2, 9);
  });

  it('a square group (Σxy = 0) reads each moment over its own Σx², as before', () => {
    const at: Array<[number, number]> = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const g = groupMoments(at, 80, 20);
    expect(g.a).toBeCloseTo(80 / 4, 9);
    expect(g.b).toBeCloseTo(20 / 4, 9);
    expect(g.unheld).toBe(0);
  });

  it('a cap on two diagonal piles under My fails its line-of-piles check', () => {
    const r = footingRow(demand(50), ctx, diagonal, fmt);
    const line = r.verifications.find((v) => v.label === 'rcSheets.v.pileLine');
    expect(line?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('the same cap with no moment has no line-of-piles failure', () => {
    const r = footingRow(demand(0), ctx, diagonal, fmt);
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.pileLine')).toBeUndefined();
  });
});
