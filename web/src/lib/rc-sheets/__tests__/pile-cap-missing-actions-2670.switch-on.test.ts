import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const service = { combo: 'D + L', N: 1000, Mx: 0, My: 0, Vx: 0, Vy: 0 };
const k1 = { combo: '1.2D+1.6L', N: 1400, Mx: 0, My: 0, Vx: 0, Vy: 0 }, k2 = { combo: '1.2D+E', N: 1200, Mx: 0, My: 0, Vx: 0, Vy: 0 };

const column = (name: string, x: number, over: Partial<FootingDemand> = {}): FootingDemand => ({
  key: `footing:${name}`, name, nodeId: x + 1, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service, lateralLeftOut: 0, combos: [k1, k2], soil: { name: 'S', allowable: 150 }, piles: spec, ...over,
});
const lines = (r: { verifications: { label: string; ok: boolean; demand?: string }[] }, label: string) => r.verifications.filter((v) => v.label === label);

describe('a pile cap whose actions are incomplete', () => {
  const single = footingRow(column('C1', 0), ctx, undefined, fmt)!;
  const combined = footingRow({ ...column('C1', 0), carried: column('C2', 1.5) }, ctx, undefined, fmt)!;

  it('verifies the complete single and combined caps with no line on missing actions', () => {
    for (const r of [single, combined]) {
      expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual(r.cap!.stm ? ['rcSheets.u.capStmStrut', 'rcSheets.u.capTie'] : ['rcSheets.u.capTie']);
      expect([...lines(r, 'rcSheets.v.footNoService'), ...lines(r, 'rcSheets.v.forcesMissing'), ...lines(r, 'rcSheets.v.noForceCombos')]).toEqual([]);
    }
  });

  it('fails an adopted single cap whose column has no service action', () => {
    const r = footingRow(column('C1', 0, { service: null }), ctx, single.adopted, fmt)!;
    expect(lines(r, 'rcSheets.v.footNoService')).toMatchObject([{ ok: false, demand: 'C1' }]);
    expect(r.status).toBe('fail');
  });

  it('fails an adopted combined cap whose carried column has no service action', () => {
    const r = footingRow({ ...column('C1', 0), carried: column('C2', 1.5, { service: null }) }, ctx, combined.adopted, fmt)!;
    expect(lines(r, 'rcSheets.v.footNoService')).toMatchObject([{ ok: false, demand: 'C2' }]);
    expect(r.status).toBe('fail');
  });

  it('fails a combined cap with a combination one column lacks, naming it', () => {
    const r = footingRow({ ...column('C1', 0), carried: column('C2', 1.5, { combos: [k1] }) }, ctx, combined.adopted, fmt)!;
    expect(lines(r, 'rcSheets.v.forcesMissing')).toMatchObject([{ ok: false, demand: '1.2D+E' }]);
    expect(r.status).toBe('fail');
  });

  it('fails a combined cap with a combination only the carried column has', () => {
    const r = footingRow({ ...column('C1', 0, { combos: [k1] }), carried: column('C2', 1.5) }, ctx, combined.adopted, fmt)!;
    expect(lines(r, 'rcSheets.v.forcesMissing')).toMatchObject([{ ok: false, demand: '1.2D+E' }]);
  });

  it('fails an adopted cap with no combination at all', () => {
    const r = footingRow(column('C1', 0, { combos: [] }), ctx, single.adopted, fmt)!;
    expect(lines(r, 'rcSheets.v.noForceCombos')).toMatchObject([{ ok: false }]);
    expect(r.status).toBe('fail');
  });
});
