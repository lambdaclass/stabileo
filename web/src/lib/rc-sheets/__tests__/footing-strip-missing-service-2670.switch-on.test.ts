import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import type { FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, loaded = true): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: loaded ? { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 } : undefined, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 },
});
const strip = (loaded: boolean): FootingGroup => ({ kind: 'strip', members: [column(1, 0), column(2, 2, loaded), column(3, 4)], axis: 'x', reason: 'overlap' });
const noService = (r: { verifications: { label: string; ok: boolean; demand?: string }[] }) => r.verifications.filter((v) => v.label === 'rcSheets.v.footNoService');

describe('a strip whose member has no service action', () => {
  const full = footingRow(groupDemand(strip(true)), ctx, undefined, fmt)!;

  it('carries no line on a missing service action when every member has one', () => {
    expect(noService(full)).toEqual([]);
  });

  it('fails, naming the member, adopted or proposed', () => {
    for (const r of [footingRow(groupDemand(strip(false)), ctx, full.adopted, fmt)!, footingRow(groupDemand(strip(false)), ctx, undefined, fmt)!]) {
      expect(noService(r).some((v) => !v.ok)).toBe(true);
      expect(r.status === 'fail' || r.status === 'none').toBe(true);
      expect(r.status === 'ok').toBe(false);
    }
  });
});
