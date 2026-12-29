import { describe, it, expect } from 'vitest';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { wallDetail } from '../wall-detail';
import { wallJoint, withWallJoint } from '../wall-joint';
import { scheduleElements, wallVerticalLap } from '../schedule/pieces';
import { wallBars3d } from '../rebar-3d-plates';
import { wallElevationPrimitives } from '../plans/wall-detail';
import { bar3dLength, WORLD } from '../rebar-3d-geometry';
import { developedLength } from '../shape';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';
import type { Primitive } from '../../sheets/primitives';

const f = makeFmt('.');
const R = rulesFor('cirsoc201-2025').bends;
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const plan = { x1: 0, y1: 0, x2: 2.5, y2: 0 };
const combos = [{ combo: 'U', pu: 400, mu: 30, vu: 40, muV: 1, muH: 1 }];
const storey = (key: string, z: number): WallDemand => ({ key, name: key, length: 2.5, height: 3, thickness: 0.2, plan, z, combos });
const mesh = (s: number, dia = 10): WallAdopted => ({ vertical: { diameter: dia, spacing: s }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 1 });
const opts = { code: 'cirsoc201-2025' as const, slabCover: 0.02, endZones: false };
const C = 'cirsoc201-2025' as const;

function pair(below: number, above: number, aboveDia = 10) {
  const lo = wallRow(storey('wall:1:0', 0), ctx, mesh(below), f), hi = wallRow(storey('wall:2:0', 3), ctx, mesh(above, aboveDia), f);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, hi: rows[1]!, rows };
}

const upperAt = (lo: WallRow, hi: WallRow) => wallDetail(hi, C).verticals.map((v) => [v.x, v.y - hi.thickness / 2 + lo.thickness / 2] as const);

describe('#2670 dowels where the storey above has more verticals than the wall below can lap', () => {
  it('every upper bar no lower bar laps gets a dowel in contact beside it, and the joint then verifies', () => {
    const { lo, hi, rows } = pair(0.325, 0.15), j = wallJoint(lo, hi, C);
    const up = upperAt(lo, hi), free = up.length - j.bars.filter((b) => b.mate !== null).length;
    expect(free).toBeGreaterThan(0);
    expect(j.dowels).toHaveLength(free);
    expect(j.unlapped).toBe(0);
    for (const d of j.dowels) {
      expect(j.bars.some((b) => b.mate === d.mate)).toBe(false);
      const [x, y] = up[d.mate]!;
      expect(Math.hypot(d.at[0] - x, d.at[1] - y)).toBeCloseTo(0.010, 9);
      expect(d.dia).toBe(10);
    }
    const line = withWallJoint(lo, rows, C, f).verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!;
    expect(line.ok).toBe(true);
  });

  it('a lower bar a crank within the limit cannot bring beside an upper one stops, and the upper one takes a dowel', () => {
    const { lo, hi, rows } = pair(0.25, 0.2), j = wallJoint(lo, hi, C);
    expect(j.crank).toBeLessThanOrEqual(0.075 + 1e-9);
    expect(j.dowels.length).toBeGreaterThan(0);
    expect(j.unlapped).toBe(0);
    expect(withWallJoint(lo, rows, C, f).verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!.ok).toBe(true);
  });

  it('the clearance check covers the dowels: its tightest clear is no more than any dowel\'s clear to a bar it does not lap', () => {
    const { lo, hi } = pair(0.325, 0.15), j = wallJoint(lo, hi, C), up = upperAt(lo, hi);
    let least = Infinity;
    for (const d of j.dowels) up.forEach(([x, y], k) => { if (k !== d.mate) least = Math.min(least, Math.hypot(d.at[0] - x, d.at[1] - y) - 0.010); });
    expect(Number.isFinite(least)).toBe(true);
    expect(j.tightest!.clear).toBeLessThanOrEqual(least + 1e-12);
  });

  it('the schedule, the 3D view and the elevation carry the same dowels, each lapped both sides over the governing lap', () => {
    const { lo, hi, rows } = pair(0.325, 0.15), j = wallJoint(lo, hi, C);
    const lap = wallVerticalLap(lo, hi, 10, false, 8, 10);
    const listed = scheduleElements({ line: [], column: [], slab: [], wall: rows }, opts).find((e) => e.key === lo.key)!.pieces.filter((p) => p.kind === 'dowel');
    expect(listed.reduce((s, p) => s + p.count, 0)).toBe(j.dowels.length);
    for (const p of listed) expect(developedLength(p.shape)).toBeCloseTo(2 * lap, 9);
    const bars = wallBars3d(rows, lo, WORLD, opts, R).filter((b) => b.kind === 'dowel');
    expect(bars).toHaveLength(j.dowels.length);
    for (const b of bars) {
      expect(bar3dLength(b)).toBeCloseTo(2 * lap, 9);
      expect(Math.min(...b.segments.flat().map((p) => p[2]))).toBeCloseTo(3 - lap, 9);
    }
    const drawn = wallElevationPrimitives(lo, { scale: 25, fmt: f, tr: (k: string) => k, code: C, group: 'g' } as never, rows)
      .filter((p): p is Primitive & { a: { x: number; y: number }; b: { x: number; y: number } } => p.kind === 'line' && p.layer.startsWith('ST-ARM-LONG') && (p as { a: { y: number } }).a.y > 0);
    expect(drawn).toHaveLength(j.dowels.length);
    for (const d of j.dowels) expect(drawn.some((l) => Math.abs(l.a.x - d.at[0] * 1000) < 1e-6 && Math.abs(l.a.y - (3 - lap) * 1000) < 1e-6 && Math.abs(l.b.y - (3 + lap) * 1000) < 1e-6)).toBe(true);
  });

  it('negative: with as many bars below as above there are no dowels', () => {
    const { lo, hi, rows } = pair(0.15, 0.325);
    expect(wallJoint(lo, hi, C).dowels).toEqual([]);
    expect(scheduleElements({ line: [], column: [], slab: [], wall: rows }, opts).find((e) => e.key === lo.key)!.pieces.some((p) => p.kind === 'dowel')).toBe(false);
  });
});
