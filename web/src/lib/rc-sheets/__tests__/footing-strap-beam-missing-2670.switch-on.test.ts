import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { withStrapBeams } from '../footing-strap';
import type { FootingContext, FootingDemand, FootingRow } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false } };

const demand = (balance: 'strap' | 'eccentric'): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.3, h: 0.3, storey: 3 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }],
  soil: { name: '', allowable: 150, presumed: true },
  edge: { anchor: [-1, 0], source: 'row', balance, partners: [{ axis: 'x', key: 'footing:n2', nodeId: 2, name: 'C2', L: 5.5, column: { b: 0.3, h: 0.3 }, permanent: 5000 }] },
});
const lines = (r: FootingRow) => r.verifications.filter((v) => v.label === 'rcSheets.v.footStrapBeam');

describe('a strapped footing given its strap beams', () => {
  it.skip('known wrong result: #2670 fails a strap whose beam was not designed, instead of leaving it out', () => {
    const row = footingRow(demand('strap'), ctx, undefined, fmt)!;
    expect(row.edge!.straps).toHaveLength(1);
    const r = withStrapBeams(row, new Map(), () => 'missing');
    expect(lines(r).map((v) => v.ok)).toEqual([false]);
    expect(r.status).toBe('fail');
  });

  it('leaves a footing with no strap as it was', () => {
    const row = footingRow(demand('eccentric'), ctx, undefined, fmt)!;
    expect(row.edge?.straps ?? []).toHaveLength(0);
    expect(withStrapBeams(row, new Map(), () => 'missing')).toBe(row);
  });
});
