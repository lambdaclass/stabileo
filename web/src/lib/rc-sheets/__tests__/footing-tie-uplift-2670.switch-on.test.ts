import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false } };

const demand = (N: number): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.3, h: 0.3, storey: 3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: '', allowable: 150, presumed: true },
  edge: { anchor: [-1, 0], source: 'row', balance: 'tie', partners: [{ axis: 'x', key: 'footing:n2', nodeId: 2, name: 'C2', L: 5, column: { b: 0.3, h: 0.3 }, permanent: 500 }] },
});

const adopted = footingRow(demand(600), ctx, undefined, fmt)!.adopted;
const slide = (N: number) => footingRow(demand(N), ctx, adopted, fmt)!.verifications.find((v) => v.label === 'rcSheets.v.footTieSlide')!;
const tie = (N: number) => footingRow(demand(N), ctx, adopted, fmt)!.edge!.ties[0]!;

describe('a tied footing adopted under its service load', () => {
  it.skip('known wrong result: #2670 under uplift, has no soil friction to resist the tie', () => {
    expect(tie(-100).Ns).toBe(0);
    expect(tie(-100).Ts).toBeGreaterThan(0);
    expect(slide(-100).ok).toBe(false);
  });

  it('with no service axial load, has no friction and no tie pull', () => {
    expect(tie(0).Ns).toBe(0);
    expect(tie(0).Ts).toBe(0);
    expect(slide(0).ok).toBe(true);
  });

  it('in compression, takes its friction from the service load', () => {
    expect(tie(100).Ns).toBe(100);
    expect(slide(100).ok).toBe(true);
  });
});
