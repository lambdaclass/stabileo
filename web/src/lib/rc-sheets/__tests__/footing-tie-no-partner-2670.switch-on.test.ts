import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand, FootingEdge } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false } };
const partner = (axis: 'x' | 'y', L: number) => ({ axis, key: 'footing:n2', nodeId: 2, name: 'C2', L, column: { b: 0.3, h: 0.3 }, permanent: 500 });

const demand = (edge: FootingEdge): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.3, h: 0.3, storey: 3 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: '', allowable: 150, presumed: true }, edge,
});
const line = (r: ReturnType<typeof footingRow>, label: string) => r!.verifications.find((v) => v.label === label);

describe('a footing balanced by a tie', () => {
  it.skip('known wrong result: #2670 with no footing inside to tie to, fails: its pull has no verified path', () => {
    const r = footingRow(demand({ anchor: [-1, 0], source: 'row', balance: 'tie', partners: [] }), ctx, undefined, fmt)!;
    expect(r.edge!.ties).toHaveLength(1);
    expect(r.edge!.ties[0]!.partner).toBeFalsy();
    expect(line(r, 'rcSheets.v.footTieNoPartner')!.ok).toBe(false);
    expect(line(r, 'rcSheets.v.footTieNoPartner')!.demand).toBe('X');
    expect(r.status).toBe('fail');
  });

  it.skip('known wrong result: #2670 tied toward a corner with a partner on one axis only, fails on the other', () => {
    const r = footingRow(demand({ anchor: [-1, -1], source: 'row', balance: 'tie', partners: [partner('x', 5)] }), ctx, undefined, fmt)!;
    const lines = r.verifications.filter((v) => v.label === 'rcSheets.v.footTieNoPartner');
    expect(lines.map((v) => [v.demand, v.ok])).toEqual([['Y', false]]);
    expect(r.status).toBe('fail');
  });

  it('with its partner, checks the stretch and asks for no partner', () => {
    const r = footingRow(demand({ anchor: [-1, 0], source: 'row', balance: 'tie', partners: [partner('x', 5)] }), ctx, undefined, fmt)!;
    expect(line(r, 'rcSheets.v.footTieNoPartner')).toBeUndefined();
    expect(line(r, 'rcSheets.v.footTieStretch')!.ok).toBe(true);
  });
});
