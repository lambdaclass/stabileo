import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingAdopted, FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };

const column = (Mx: number, My: number): FootingDemand => ({
  key: 'footing:C1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 500, Mx: Mx / 1.4, My: My / 1.4, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 700, Mx, My, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
});
const proposed = footingRow(column(0, 0), ctx, undefined, fmt)!.adopted as FootingAdopted & { piles: { at: [number, number][] } };
const withPiles = (at: [number, number][]) => ({ ...proposed, piles: { ...proposed.piles, at } });
const lines = (r: { verifications: { label: string; ok: boolean; demand?: string }[] }, label: string) => r.verifications.filter((v) => v.label === label);

describe('a moment across a line of piles is never read as rounding (GA §8.3)', () => {
  const pair = withPiles([[-0.75, 0], [0.75, 0]]);

  it('0,3 kN·m across a two-pile line fails the pile-line check', () => {
    const r = footingRow(column(0.3, 0), ctx, pair, fmt)!;
    expect(lines(r, 'rcSheets.v.pileLine')).toMatchObject([{ ok: false }]);
    expect(r.status).toBe('fail');
  });

  it('0,01 kN·m across it fails too', () => {
    expect(lines(footingRow(column(0.01, 0), ctx, pair, fmt)!, 'rcSheets.v.pileLine')).toMatchObject([{ ok: false }]);
  });

  it('with no moment across the line there is no pile-line check and the cap holds', () => {
    const r = footingRow(column(0, 0), ctx, pair, fmt)!;
    expect(lines(r, 'rcSheets.v.pileLine')).toHaveLength(0);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(r.cap!.stm ? ['rcSheets.u.capStmStrut', 'rcSheets.u.capTie'] : ['rcSheets.u.capTie']);
  });
});

describe('a top moment under 1 kN·m still asks for top bars (§13.2.7.1)', () => {
  const square = withPiles([[-0.75, -0.75], [-0.75, 0.75], [0.75, -0.75], [0.75, 0.75]]);
  const top = (My: number) => lines(footingRow(column(0, My), ctx, square, fmt)!, 'rcSheets.v.capTopX');
  const read = (My: number) => Number(top(My)[0]!.demand!.split(' ')[0]);

  it('past uplift the top moment at a column face grows by a third of My: the two piles beyond lose My·0,75/2,25 each, 0,5 m from the face', () => {
    expect(read(1000) - read(900)).toBeCloseTo(100 / 3, 0);
  });

  it('with no moment the top line still reads the cap\'s own weight beyond the outer pile line, by hand 1,2·25·L·h·(B/2 − 0,75)²/2', () => {
    const len = proposed.B / 2 - 0.75;
    expect(read(0)).toBeCloseTo(1.2 * 25 * proposed.L * proposed.h * len * len / 2, 0);
  });
});
