import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import { strapPullChecks } from '../footing-needs';
import type { FootingContext, FootingDemand, FootingGroup, StrapResult } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };

const column = (n: number, x: number, permanent: number | undefined): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 },
  edge: { anchor: [0, -1], source: 'lines', balance: 'strap', partners: [{ axis: 'y', key: `footing:p${n}`, nodeId: 10 + n, name: `P${n}`, L: 5, column: { b: 0.4, h: 0.4 }, ...(permanent !== undefined ? { permanent } : {}) }] },
});
const strip = (permanent: number | undefined): FootingGroup => ({ kind: 'strip', members: [column(1, 0, permanent), column(2, 4, permanent), column(3, 8, permanent)], axis: 'x', reason: 'overlap' });
const pulls = (permanent: number | undefined) => footingRow(groupDemand(strip(permanent)), ctx, undefined, fmt)!.verifications.filter((v) => v.label === 'rcSheets.v.footStrapPull');

describe('a strip strapped across at each column', () => {
  it.skip('known wrong result: #2670 checks each strap\'s pull against its partner\'s permanent load', () => {
    const r = footingRow(groupDemand(strip(2000)), ctx, undefined, fmt)!;
    expect(r.group!.straps).toHaveLength(3);
    expect(r.group!.straps.every((s) => s.pull! > 0 && s.partnerPermanent === 2000)).toBe(true);
    expect(pulls(2000).map((v) => v.ok)).toEqual([true, true, true]);
  });

  it.skip('known wrong result: #2670 fails a strap whose partner\'s permanent load does not hold its pull, or is unknown', () => {
    const r = footingRow(groupDemand(strip(1)), ctx, undefined, fmt)!;
    expect(pulls(1).map((v) => v.ok)).toEqual([false, false, false]);
    expect(r.status).toBe('fail');
    expect(pulls(undefined).map((v) => v.ok)).toEqual([false, false, false]);
  });
});

describe('a strap\'s pull line', () => {
  it.skip('known wrong result: #2670 fails, rather than disappears, when the pull is unknown', () => {
    const s = { partner: 'P1', partnerPermanent: 500 } as StrapResult;
    const v = strapPullChecks([s], fmt);
    expect(v).toHaveLength(1);
    expect(v[0]!.ok).toBe(false);
  });
});
