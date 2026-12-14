import { describe, it, expect } from 'vitest';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { scheduleElements } from '../schedule/pieces';
import { wallBars3d } from '../rebar-3d-plates';
import { bar3dLength, WORLD, type Frame, type Rebar3d } from '../rebar-3d-geometry';
import { developedLength } from '../shape';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';
import { wallJoint, wallJointCheck, wallMinClear, withWallJoint, type WallJoint } from '../wall-joint';

const f = makeFmt('.');
const R = rulesFor('cirsoc201-2025').bends;
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
const plan = { x1: 0, y1: 0, x2: 2.5, y2: 0 };
const combos = [{ combo: 'U', pu: 400, mu: 30, vu: 40, muV: 1, muH: 1 }];
const storey = (key: string, z: number): WallDemand => ({ key, name: key, length: 2.5, height: 3, thickness: 0.2, plan, z, combos });
const mesh = (s: number, curtains: 1 | 2 = 1): WallAdopted => ({ vertical: { diameter: 10, spacing: s }, horizontal: { diameter: 8, spacing: 0.2 }, curtains });
const opts = { code: 'cirsoc201-2025' as const, slabCover: 0.02, endZones: false };
const UP: Frame = { ...WORLD, o: [0, 0, 3] };

function pair(below: number, above: number, curtains: 1 | 2 = 1) {
  const lo = wallRow(storey('wall:1:0', 0), ctx, mesh(below, curtains), f);
  const hi = wallRow(storey('wall:2:0', 3), ctx, mesh(above, curtains), f);
  const rows: WallRow[] = [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key } }];
  return { lo: rows[0]!, hi: rows[1]!, rows };
}

const verticals = (bs: Rebar3d[]) => bs.filter((b) => b.kind === 'vertical');
const topEnd = (b: Rebar3d) => b.segments.at(-1)!.at(-1)!;
const bottom = (b: Rebar3d) => b.segments[0]![0]!;

function joint(below: number, above: number, curtains: 1 | 2 = 1) {
  const { lo, hi, rows } = pair(below, above, curtains);
  const lower = verticals(wallBars3d(rows, lo, WORLD, opts, R)), upper = verticals(wallBars3d(rows, hi, UP, opts, R));
  const reaching = lower.filter((b) => topEnd(b)[2] > 3 + 0.05);
  const tops = [...new Map(reaching.map((b) => [`${bottom(b)[0]}|${bottom(b)[1]}`, b])).values()].map(topEnd);
  return { lo, hi, rows, lower, upper, tops, bases: upper.filter((b) => Math.abs(bottom(b)[2] - 3) < 1e-9).map(bottom) };
}

const apart = (p: number[], q: number[]) => Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!);

describe('wall verticals at a joint where the storey above has its own spacing (M6)', () => {
  it('each upper bar laps one lower bar in contact beside it; no other bar is nearer than the minimum clear spacing; the rest stop under the floor', () => {
    const { tops, bases, lower } = joint(0.15, 0.325);
    expect(bases.length).toBeGreaterThan(0);
    expect(tops).toHaveLength(bases.length);
    for (const b of bases) {
      const d = tops.map((t) => apart(t, b)).sort((x, y) => x - y);
      expect(d[0]).toBeCloseTo(0.010, 9);
      expect(d[1]).toBeGreaterThanOrEqual(0.010 + 0.025 - 1e-9);
    }
    for (const t of tops) for (const b of bases) expect(apart(t, b)).toBeGreaterThanOrEqual(0.010 - 1e-9);
    const stopped = lower.filter((b) => topEnd(b)[2] <= 3 + 1e-9);
    for (const b of stopped) expect(topEnd(b)[0]).toBeCloseTo(bottom(b)[0], 9);
  });

  it('the schedule lists the lower storey\'s verticals as the 3D view lays them', () => {
    const { lo, rows, lower } = joint(0.15, 0.325);
    const listed = scheduleElements({ line: [], column: [], slab: [], wall: rows }, opts).find((e) => e.key === lo.key)!.pieces.filter((p) => p.kind === 'vertical')
      .flatMap((p) => Array.from({ length: p.count }, () => Math.round(developedLength(p.shape) * 1000))).sort((a, b) => a - b);
    expect(listed).toEqual(lower.map((b) => Math.round(bar3dLength(b) * 1000)).sort((a, b) => a - b));
  });

  it('with the same spacing above every lower bar laps the bar over it, cranked one diameter (single and double curtain)', () => {
    for (const curtains of [1, 2] as const) {
      const { tops, bases, lower } = joint(0.2, 0.2, curtains);
      expect(tops).toHaveLength(bases.length);
      expect(new Set(lower.map((b) => `${bottom(b)[0]}|${bottom(b)[1]}`)).size).toBe(bases.length);
      for (const b of bases) expect(Math.min(...tops.map((t) => apart(t, b)))).toBeCloseTo(0.010, 9);
    }
  });

  it('the lower row carries the joint check: it holds for M6, holds with dowels when bars above outnumber the bars below, and fails when a dowel stands closer than the minimum', () => {
    const ok = pair(0.15, 0.325), m6 = withWallJoint(ok.lo, ok.rows, 'cirsoc201-2025', f);
    const line = m6.verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!;
    expect(line.ok).toBe(true);
    expect(m6.status).toBe(ok.lo.status);
    const dense = pair(0.325, 0.15), doweled = withWallJoint(dense.lo, dense.rows, 'cirsoc201-2025', f);
    expect(wallJoint(dense.lo, dense.hi, 'cirsoc201-2025').dowels.length).toBeGreaterThan(0);
    expect(doweled.verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!.ok).toBe(true);
    const tight = pair(0.325, 0.04), jt = wallJoint(tight.lo, tight.hi, 'cirsoc201-2025'), short = withWallJoint(tight.lo, tight.rows, 'cirsoc201-2025', f);
    expect(jt.dowels.length).toBeGreaterThan(0);
    expect(jt.tightest!.clear).toBeLessThanOrEqual(0.04 - 0.010 - 0.010 + 1e-9);
    expect(short.verifications.find((v) => v.label === 'rcSheets.v.wallJoint')!.ok).toBe(false);
    expect(short.status).toBe('fail');
    expect(withWallJoint(ok.hi, ok.rows, 'cirsoc201-2025', f)).toBe(ok.hi);
  });

  it('the clear spacing at the joint fails below the code minimum and holds at it (CIRSOC 201-2025 §25.2.1: 25 mm for Ø10)', () => {
    const at = (clear: number): WallJoint => ({ bars: [], dowels: [], unlapped: 0, overlap: false, crank: 0.01, tightest: { clear, least: 0.025 } });
    expect(wallJointCheck(at(0.025), 'cirsoc201-2025', f).ok).toBe(true);
    expect(wallJointCheck(at(0.0249), 'cirsoc201-2025', f).ok).toBe(false);
    expect(wallJointCheck({ ...at(0.03), crank: 0.0751 }, 'cirsoc201-2025', f).ok).toBe(false);
    expect(wallMinClear('cirsoc201-2025', 10)).toBeCloseTo(0.025, 12);
    expect(wallMinClear('cirsoc201-2025', 32)).toBeCloseTo(0.032, 12);
    expect(wallMinClear('en1992-1-1', 10)).toBeCloseTo(0.025, 12);
    const m6 = pair(0.15, 0.325), j = wallJoint(m6.lo, m6.hi, 'cirsoc201-2025');
    expect(j.unlapped).toBe(0);
    expect(j.overlap).toBe(false);
    expect(j.tightest!.least).toBeCloseTo(0.025, 12);
    expect(j.tightest!.clear).toBeCloseTo((2.5 - 2 * 0.038) / 8 - 0.010 - 0.010 - 0.010, 9);
    expect(j.crank).toBeLessThan(0.075);
    expect(wallJointCheck({ ...at(0.03), overlap: true }, 'cirsoc201-2025', f).ok).toBe(false);
  });
});
