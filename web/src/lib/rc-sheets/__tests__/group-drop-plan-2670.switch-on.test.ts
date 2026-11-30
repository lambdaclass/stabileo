import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import { groupDetail } from '../footing-group-detail';
import { footingPlans } from '../plans/footing-detail';
import type { FootingContext, FootingDemand, FootingGroup, FootingRow } from '../footing-types';

const fmt = makeFmt('.');
const tr = (k: string) => k;
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const o = { scale: 20, fmt, tr, code: 'cirsoc201-2025' as const, group: 'F' };
const column = (n: number, x: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, level: 'N0', at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 },
} as FootingDemand);
const strip: FootingGroup = { kind: 'strip', members: [column(1, 0), column(2, 4), column(3, 8)], axis: 'x', reason: 'overlap' };
const base = rulesFor('cirsoc201-2025').footingRow(groupDemand(strip), ctx, undefined, fmt)!;
const withDrop = (r: FootingRow): FootingRow => ({ ...r, adopted: { ...r.adopted, punching: { [r.group!.columns[1]!.key]: { drop: { w: 0.5, hd: 0.3 } } } } });
const bars = (r: FootingRow) => footingPlans(r, o).find((d) => d.key === `${r.key}:plan`)!.primitives.filter((p) => /ST-ARM-INF[XY]/.test(p.layer));

describe('a strip\'s drop in plan', () => {
  it.skip('known wrong result: #2670 draws the drop\'s own mesh at the positions and extents the section and the schedule use', () => {
    const r = withDrop(base), det = groupDetail(r, rulesFor('cirsoc201-2025').bends);
    const own = det.drops.flatMap((d) => d.layers);
    expect(own.length).toBeGreaterThan(0);
    const main = det.layers.filter((l) => l.face === 'bottom').reduce((t, l) => t + l.positions.length, 0);
    const extra = own.reduce((t, l) => t + l.positions.length, 0);
    expect(bars(r)).toHaveLength(main + extra);
    const segs = bars(r).flatMap((p) => (p.kind === 'line' ? [p] : []));
    for (const l of own) for (const q of l.positions) {
      const hit = segs.filter((s) => (l.dir === 'x' ? Math.abs(s.a.y - q * 1000) < 1e-6 && Math.abs(s.a.x - l.from * 1000) < 1e-6 && Math.abs(s.b.x - l.to * 1000) < 1e-6 : Math.abs(s.a.x - q * 1000) < 1e-6 && Math.abs(s.a.y - l.from * 1000) < 1e-6 && Math.abs(s.b.y - l.to * 1000) < 1e-6));
      expect(hit, `${l.set} at ${q}`).toHaveLength(1);
    }
  });

  it('draws only the strip\'s own bars where there is no drop', () => {
    const det = groupDetail(base, rulesFor('cirsoc201-2025').bends);
    expect(det.drops).toEqual([]);
    expect(bars(base)).toHaveLength(det.layers.filter((l) => l.face === 'bottom').reduce((t, l) => t + l.positions.length, 0));
  });
});
