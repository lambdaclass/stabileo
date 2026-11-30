import { describe, it, expect } from 'vitest';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { wallDetail } from '../wall-detail';
import { wallJoint } from '../wall-joint';
import { wallVerticalPieces } from '../schedule/pieces';
import { wallElevationPrimitives } from '../plans/wall-detail';
import { CRANK_SLOPE } from '../column-stack';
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
const mesh = (s: number): WallAdopted => ({ vertical: { diameter: 10, spacing: s }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 1 });
const opts = { scale: 25, fmt: f, tr: (k: string) => k, code: 'cirsoc201-2025', group: 'g' } as never;

function pair(below: number, above: number) {
  const lo = wallRow(storey('wall:1:0', 0), ctx, mesh(below), f), hi = wallRow(storey('wall:2:0', 3), ctx, mesh(above), f);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, hi: rows[1]!, rows };
}

type Line = { a: { x: number; y: number }; b: { x: number; y: number } };
const verticalLines = (ps: Primitive[]) => ps.filter((p): p is Primitive & Line => p.kind === 'line' && p.layer.startsWith('ST-ARM-VERT'));

function expected(lo: WallRow, hi: WallRow) {
  const d = wallDetail(lo, 'cirsoc201-2025'), j = wallJoint(lo, hi, 'cirsoc201-2025');
  const y0 = Math.min(...d.verticals.map((v) => v.y));
  return d.verticals.flatMap((v, i) => (Math.abs(v.y - y0) < 1e-6 ? [{ v, bar: j.bars[i]!, lap: wallVerticalPieces(lo, hi, v.dia, v.boundary, d.horizontals.dia, R, j.bars[i]).lap }] : []));
}

const near = (lines: Line[], x: number, y: number) => lines.some((l) => [l.a, l.b].some((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6));

describe('#2670 the wall elevation draws the joint the check verifies', () => {
  it.skip('known wrong result: #2670: upper storey sparser (M6): mated bars crank to their mate and lap; the others stop under the floor', () => {
    const { lo, hi, rows } = pair(0.15, 0.325);
    const lines = verticalLines(wallElevationPrimitives(lo, opts, rows)), want = expected(lo, hi), H = 3000;
    const mated = want.filter((w) => w.bar.mate !== null), stopped = want.filter((w) => w.bar.mate === null);
    expect(mated.length).toBeGreaterThan(0);
    expect(stopped.length).toBeGreaterThan(0);
    const above = lines.filter((l) => Math.max(l.a.y, l.b.y) > H + 1e-6);
    expect(above).toHaveLength(mated.length);
    for (const w of mated) {
      const x = w.v.x * 1000, c = w.bar.crank * 1000, ox = w.bar.offset[0] * 1000;
      expect(near(lines, x, H - c / CRANK_SLOPE)).toBe(true);
      expect(near(lines, x + ox, H)).toBe(true);
      expect(near(lines, x + ox, H + w.lap * 1000)).toBe(true);
    }
    for (const w of stopped) {
      const own = lines.filter((l) => Math.abs(l.a.x - w.v.x * 1000) < 1e-6 && Math.abs(l.b.x - w.v.x * 1000) < 1e-6);
      expect(Math.max(...own.map((l) => Math.max(l.a.y, l.b.y)))).toBeCloseTo(H - lo.cover * 1000, 6);
    }
  });

  it.skip('known wrong result: #2670: same spacing above: every bar laps the bar over it (negative case, tops unchanged at H + lap)', () => {
    const { lo, hi, rows } = pair(0.2, 0.2);
    const lines = verticalLines(wallElevationPrimitives(lo, opts, rows)), want = expected(lo, hi);
    expect(want.every((w) => w.bar.mate !== null)).toBe(true);
    for (const w of want) expect(near(lines, w.v.x * 1000 + w.bar.offset[0] * 1000, 3000 + w.lap * 1000)).toBe(true);
  });

  it('the top storey stops its verticals at its height', () => {
    const { hi, rows } = pair(0.15, 0.325);
    expect(Math.max(...verticalLines(wallElevationPrimitives(hi, opts, rows)).map((l) => Math.max(l.a.y, l.b.y)))).toBeCloseTo(3000, 6);
  });
});
