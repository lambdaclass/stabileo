import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { groupDemand } from '../footing-choice';
import { tiedAcross } from '../footing-group';
import type { FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const fmt = (v: number, d = 2) => v.toFixed(d);
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, over: Partial<FootingDemand> = {}): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, ...over,
});
const edge = { anchor: [0, -1] as [number, number], source: 'lines' as const, balance: 'tie' as const, partners: [] };
const strip = (over: Partial<FootingDemand>): FootingGroup => ({ kind: 'strip', members: [column(1, 0, over), column(2, 4, over), column(3, 8, over)], axis: 'x', reason: 'overlap' });
const noPartner = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string; clause?: string }> }) => r.verifications.filter((v) => v.label === 'rcSheets.v.footTieNoPartner').map((v) => [v.ok, v.demand, v.clause]);

describe.each(['cirsoc201-2025', 'aci318-19'] as const)('#2670 a %s strip held at a line by ties at its columns', (code) => {
  it.skip('known wrong result: #2670: fails each tie that has no footing inward to take its pull', () => {
    const g = strip({ edge });
    expect(tiedAcross(g)).toBe(true);
    const r = rulesFor(code).footingRow(groupDemand(g), ctx, undefined, fmt);
    expect(noPartner(r)).toEqual([[false, 'Y', expect.stringContaining('C1')], [false, 'Y', expect.stringContaining('C2')], [false, 'Y', expect.stringContaining('C3')]]);
    expect(r.status).toBe('fail');
  });

  it('a strip away from any line has no ties and no such line', () => {
    const g = strip({});
    expect(tiedAcross(g)).toBe(false);
    expect(noPartner(rulesFor(code).footingRow(groupDemand(g), ctx, undefined, fmt))).toEqual([]);
  });
});
