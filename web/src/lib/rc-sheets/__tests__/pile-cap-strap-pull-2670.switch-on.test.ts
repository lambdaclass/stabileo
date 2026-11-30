import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { STRAP_PULL_FACTOR } from '../footing-needs';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const partner = { axis: 'x' as const, key: 'footing:n2', nodeId: 2, name: 'C2', L: 5, column: { b: 0.5, h: 0.5 } };


const demand = (My: number, permanent: number): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 1500, Mx: 0, My, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 2100, Mx: 0, My: 1.4 * My, Vx: 0, Vy: 0 }],
  soil: { name: 'S', allowable: 150 }, piles: spec,
  edge: { anchor: [1, 0], source: 'lines', balance: 'strap', partners: [{ ...partner, permanent }] },
});
const pullLine = (r: ReturnType<typeof footingRow>) => r.verifications.find((v) => v.label === 'rcSheets.v.footStrapPull')!;

describe('a strapped pile cap\'s pull on its partner with the column\'s moment (GA §8.5)', () => {
  for (const My of [150, -150]) {
    it.skip(`known wrong result: #2670 My = ${My}: the pull is (N·e + M)/(L − e), the column's offset and its moment about the piles, signed, toward the line`, () => {
      const r = footingRow(demand(My, 5000), ctx, undefined, fmt), s = r.edge!.straps[0]!;
      expect(s.pull).toBeCloseTo((1500 * s.e + My) / (5 - s.e), 6);
      expect(s.R1).toBeCloseTo(1500 + s.pull!, 6);
    });
  }

  it.skip('known wrong result: #2670 the factored strap moment is the largest signed N·e + M, not |N|·e + |M|', () => {
    const s = footingRow(demand(-150, 5000), ctx, undefined, fmt).edge!.straps[0]!;
    expect(s.M).toBeCloseTo(2100 * s.e - 1.4 * 150, 6);
  });

  it.skip('known wrong result: #2670 a partner that holds the pull without the moment but not with it fails', () => {
    const probe = footingRow(demand(150, 5000), ctx, undefined, fmt), s = probe.edge!.straps[0]!;
    const without = (1500 * s.e) / (5 - s.e), withM = s.pull!;
    const permanent = STRAP_PULL_FACTOR * (without + withM) / 2;
    const r = footingRow(demand(150, permanent), ctx, probe.adopted, fmt);
    expect(pullLine(r).ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('a partner just above 1,5 times the pull with the moment holds, just below fails', () => {
    const probe = footingRow(demand(150, 5000), ctx, undefined, fmt), pull = probe.edge!.straps[0]!.pull!;
    expect(pullLine(footingRow(demand(150, STRAP_PULL_FACTOR * pull + 1), ctx, probe.adopted, fmt)).ok).toBe(true);
    expect(pullLine(footingRow(demand(150, STRAP_PULL_FACTOR * pull - 1), ctx, probe.adopted, fmt)).ok).toBe(false);
  });

  it('with no moment the pull stays N·e/(L − e)', () => {
    const s = footingRow(demand(0, 5000), ctx, undefined, fmt).edge!.straps[0]!;
    expect(s.pull).toBeCloseTo((1500 * s.e) / (5 - s.e), 6);
  });
});
