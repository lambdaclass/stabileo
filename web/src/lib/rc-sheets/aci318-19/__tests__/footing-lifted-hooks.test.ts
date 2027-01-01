/**
 * The hooks of a footing's top bars by Table 25.4.3.2 of ACI 318-19, as those of its bottom mesh. Ø16, f'c 25, fy 420:
 * 420·1.25·(25/105 + 0.6)/(23·5)·16^1.5 = 244.9 mm with the bars 6db apart, and 1.6 times that, 391.8 mm, closer.
 */
import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import { makeFmt } from '../../format';
import type { FootingAction, FootingContext, FootingDemand } from '../../footing-types';

const fmt = makeFmt('.'), bars = { count: 8, dia: 16, tension: false };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: bars };
const act = (combo: string, N: number, My = 0): FootingAction => ({ combo, N, Mx: 0, My, Vx: 0, Vy: 0, dead: { least: 0.9, most: 0.9 } });
const demand: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 300, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 1, combos: [act('U', 420), act('0.9D+E', 60, 160)], soil: { name: 'S', allowable: 200 }, founding: -1.5,
};
const anchor = (spacing: number, B = 3) => rulesFor('aci318-19').footingRow(demand, ctx, { B, L: 3, h: 0.5, ex: 0, ey: 0, x: { dia: 16, spacing: 0.1 }, y: { dia: 16, spacing: 0.1 }, tops: { x: { dia: 16, spacing } }, dowels: { count: 8, dia: 16 } }, fmt)!.x!.lifted!.anchorage;

describe('the top bars of a footing that lifts, under ACI 318-19', () => {
  it('develop their hooks by their own spacing', () => {
    expect(anchor(0.15).ld).toBeCloseTo(0.2449, 4);
    expect(anchor(0.08).ld).toBeCloseTo(0.3918, 4);
  });

  it('are proposed with room for them', () => {
    const r = rulesFor('aci318-19').footingRow(demand, ctx, undefined, fmt)!;
    expect(r.adopted.tops?.x?.dia).toBeGreaterThan(0);
    expect(r.x!.lifted!.anchorage).toMatchObject({ ok: true, fits: true });
    expect(r.status).toBe('ok');
  });
});
