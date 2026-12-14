import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const demand: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 700, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 980, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: 'S', allowable: 150 }, piles: spec,
};

const base = footingRow(demand, ctx, undefined, fmt).adopted;
const two = { ...base, B: 3.2, L: 1.1, h: 1, ex: 0, ey: 0, x: { dia: 20, spacing: 0.075 }, y: { dia: 16, spacing: 0.075 }, piles: { ...base.piles!, at: [[-0.75, 0], [0.75, 0]] as Array<[number, number]> } };
const proposed = footingRow(demand, ctx, two, fmt);
const outer = 0.75 + spec.diameter / 2;
const anchorX = (r: ReturnType<typeof footingRow>) => r.verifications.find((v) => v.label === 'rcSheets.v.footAnchorX');
const withB = (B: number) => footingRow(demand, ctx, { ...two, B }, fmt);

describe('a deep pile cap\'s tie anchored past its piles (§23.8.3)', () => {
  it('a two-pile cap with room past its piles shows its anchorage line and holds it', () => {
    expect(proposed.cap!.deep).toBe(true);
    expect(anchorX(proposed)?.ok).toBe(true);
    expect(proposed.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(proposed.cap!.stm ? ['rcSheets.u.capStmStrut', 'rcSheets.u.capTie'] : ['rcSheets.u.capTie']);
  });

  it('a cap cut back to the piles\' outer faces leaves no room for the tie\'s hook and fails', () => {
    const r = withB(2 * outer);
    expect(r.cap!.deep).toBe(true);
    expect(anchorX(r)?.ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('the anchorage is measured from the pile\'s outer face: a little more than ldh passes, a little less fails', () => {
    const ldh = proposed.x!.anchorage.ld;
    const edge = (B: number) => B / 2 - outer - proposed.cover;
    const over = withB(2 * (outer + proposed.cover + ldh + 0.01)), under = withB(2 * (outer + proposed.cover + ldh - 0.01));
    expect(edge(over.B)).toBeCloseTo(ldh + 0.01, 9);
    expect(over.x!.anchorage.available).toBeCloseTo(ldh + 0.01, 9);
    expect(anchorX(over)?.ok).toBe(true);
    expect(under.x!.anchorage.available).toBeCloseTo(ldh - 0.01, 9);
    expect(anchorX(under)?.ok).toBe(false);
  });

  it('a direction no pile stands past the column in needs no anchorage length', () => {
    expect(new Set(proposed.adopted.piles!.at.map((p) => p[1])).size).toBe(1);
    expect(proposed.y!.anchorage.ok).toBe(true);
  });
});

describe('a proposed deep pile cap carried out past its piles for the tie\'s hook', () => {
  for (const My of [0, 120, -120]) {
    it(`My = ${My}: the proposed cap holds its anchorage line, with ldh of room past the outermost pile's face`, () => {
      const r = footingRow({ ...demand, combos: [{ ...demand.combos[0]!, My }] }, ctx, undefined, fmt);
      expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(r.cap!.stm ? ['rcSheets.u.capStmStrut', 'rcSheets.u.capTie'] : ['rcSheets.u.capTie']);
      for (const dir of ['x', 'y'] as const) {
        const k = (dir === 'x' ? r.x : r.y)!;
        expect(r.verifications.find((v) => v.label === `rcSheets.v.footAnchor${dir.toUpperCase()}`)?.ok).toBe(true);
        if (!r.cap!.deep || !Number.isFinite(k.anchorage.available)) continue;
        const S = dir === 'x' ? r.B : r.L, far = Math.max(...r.adopted.piles!.at.map((p) => Math.abs(p[dir === 'x' ? 0 : 1])));
        expect(S / 2 - far - spec.diameter / 2 - r.cover).toBeGreaterThanOrEqual(k.anchorage.ld - 1e-9);
      }
    });
  }
});
