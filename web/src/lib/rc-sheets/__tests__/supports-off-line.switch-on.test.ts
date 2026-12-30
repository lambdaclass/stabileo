/**
 * Members standing off the line they are modelled on: the faces a beam or a slab reads from them,
 * a wall's bars where its storeys do not stand over each other or end within the lap, and a
 * footing read from where its column stands.
 */
import { describe, it, expect } from 'vitest';
import { extentOf, facesAt, holds, outerOf } from '../support-end';
import { coverOf, faceOf, reachFrom } from '../plan-support';
import { topHookWay } from '../rebar-3d-columns';
import { wallRow, type WallDemand, type WallRow } from '../wall-row';
import { wallBars3d } from '../rebar-3d-plates';
import { scheduleElements } from '../schedule/pieces';
import { WORLD, bar3dLength, type Frame, type Rebar3d } from '../rebar-3d-geometry';
import { developedLength } from '../shape';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { WallAdopted } from '../types';
import { footingDemands, type FootingDemandInput, type FootingRecord } from '../footing-demands';

describe('a support off its line', () => {
  it('a beam\'s end holds from the near face to the far one, the same either side when the member stands on its node', () => {
    expect([outerOf({ half: 0.2 }), extentOf({ half: 0.2 })]).toEqual([0.2, 0.4]);
    expect(extentOf({ half: 0.4, outer: 0 })).toBe(0.4);
    expect([{ half: 0, outer: 0.4 }, { half: 0.4, outer: 0 }, { half: 0.2 }, { half: 0 }].map(holds)).toEqual([true, true, true, false]);
    expect(facesAt({ supportWidths: [0.3, 0.4] }, 1)).toEqual([0.2, 0.2]);
    expect(facesAt({ supportWidths: [0.3, 0.4], supportFaces: [[0, 0.3], [0.2, 0.2]] }, 0)).toEqual([0, 0.3]);
  });

  it('a slab\'s support moved 0.1 m reaches 0.1 m less on one side, its middle where it stands', () => {
    const s = { at: 5, half: 0.1, shift: 0.1 };
    expect([reachFrom(s, 1), reachFrom(s, -1)]).toEqual([0.2, 0]);
    expect([faceOf(s, 1), faceOf(s, -1)]).toEqual([5.2, 5]);
  });

  it('several supports on one line are covered from their furthest faces', () => {
    expect(coverOf([])).toEqual({ half: 0 });
    expect(coverOf([{ half: 0.1 }, { half: 0.2 }])).toEqual({ half: 0.2 });
    const c = coverOf([{ half: 0.1, shift: 0.1 }, { half: 0.15 }]);
    expect([reachFrom(c, 1), reachFrom(c, -1)]).toEqual([expect.closeTo(0.2, 9), expect.closeTo(0.15, 9)]);
  });
});

describe('the way a column bar\'s top hook turns', () => {
  const d = { b: 0.2, h: 0.7 };
  it('toward the middle where the hook fits, along the longer side where it would come out of the far face', () => {
    expect(topHookWay({ x: 0.15, y: 0.15 }, 0.2, { b: 0.4, h: 0.4 })).toEqual([expect.closeTo(-Math.SQRT1_2, 9), expect.closeTo(-Math.SQRT1_2, 9)]);
    expect(topHookWay({ x: 0.06, y: 0 }, 0.25, d)).toEqual([0, 1]);
    expect(topHookWay({ x: 0.06, y: 0.02 }, 0.25, d)).toEqual([0, -1]);
  });

  it('keeps every hook that some way holds inside the section', () => {
    for (const x of [-0.06, 0.06]) for (const y of [-0.31, -0.1, 0, 0.1, 0.31]) for (const reach of [0.1, 0.2, 0.3]) {
      const [dx, dy] = topHookWay({ x, y }, reach, d);
      expect(Math.abs(x + dx * reach)).toBeLessThanOrEqual(d.b / 2 + 1e-9);
      expect(Math.abs(y + dy * reach)).toBeLessThanOrEqual(d.h / 2 + 1e-9);
    }
  });
});

describe('a wall\'s bars where the storeys differ', () => {
  const fmt = makeFmt('.'), R = rulesFor('cirsoc201-2025').bends;
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.025, barDia: 10, diameters: [10, 12, 16, 20, 25] };
  const opts = { code: 'cirsoc201-2025' as const, slabCover: 0.02, endZones: false };
  const mesh: WallAdopted = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 8, spacing: 0.2 }, curtains: 1 };
  const storey = (key: string, z: number, height: number, y = 0): WallDemand =>
    ({ key, name: key, length: 2.5, height, thickness: 0.15, plan: { x1: 0, y1: y, x2: 2.5, y2: y }, z, combos: [{ combo: 'U', pu: 100, mu: 10, vu: 10, muV: 1, muH: 1 }] });
  const frame = (r: WallRow): Frame => ({ ...WORLD, o: [0, r.demand.plan!.y1, r.demand.z!] });
  const stackOf = (upper: number, y = 0, over = false) => {
    const lo = wallRow(storey('wall:1:0', 0, 3), ctx, mesh, fmt), hi = wallRow(storey('wall:2:0', 3, upper, y), ctx, mesh, fmt);
    return [{ ...lo, stack: { above: hi.key } }, { ...hi, stack: { below: lo.key, ...(over ? { above: 'wall:3:0' } : {}) } }] as WallRow[];
  };
  const barsOf = (rows: WallRow[], r: WallRow) => wallBars3d(rows, r, frame(r), opts, R);
  const pts = (bs: Rebar3d[]) => bs.flatMap((b) => b.segments.flat());
  const upright = (bs: Rebar3d[]) => bs.filter((b) => b.kind === 'vertical');

  it('laps over the whole lap where the storey above is taller than it', () => {
    const rows = stackOf(3), lap = rows[0]!.vLaps!.find((x) => x.dia === 10)!.lap;
    expect(Math.max(...pts(upright(barsOf(rows, rows[0]!))).map((p) => p[2]))).toBeCloseTo(3 + lap, 9);
  });

  it('stops under the top of a last storey shorter than the lap, and the schedule cuts the same bar', () => {
    const rows = stackOf(0.3), low = upright(barsOf(rows, rows[0]!));
    expect(rows[0]!.vLaps!.find((x) => x.dia === 10)!.lap).toBeGreaterThan(0.3);
    expect(Math.max(...pts(low).map((p) => p[2]))).toBeCloseTo(3.3 - 0.025, 9);
    const cut = scheduleElements({ line: [], column: [], slab: [], wall: rows }, opts).find((e) => e.key === 'wall:1:0')!.pieces.filter((p) => p.kind === 'vertical');
    expect(cut.flatMap((p) => Array.from({ length: p.count }, () => Math.round(developedLength(p.shape) * 1000))).sort((a, b) => a - b))
      .toEqual(low.map((b) => Math.round(bar3dLength(b) * 1000)).sort((a, b) => a - b));
  });

  it('keeps the whole lap through a short storey with another over it', () => {
    const rows = stackOf(0.3, 0, true), lap = rows[0]!.vLaps!.find((x) => x.dia === 10)!.lap;
    expect(Math.max(...pts(upright(barsOf(rows, rows[0]!))).map((p) => p[2]))).toBeCloseTo(3 + lap, 9);
  });

  it('reads the storey above where it stands: 20 mm across, each bar cranks to it; 90 mm across, past the crank limit, dowels lap it', () => {
    const near = stackOf(3, 0.02), up = pts(upright(barsOf(near, near[0]!))).filter((p) => p[2] > 3.01);
    expect(up.length).toBeGreaterThan(0);
    for (const p of up) expect(Math.abs(p[1] - 0.02)).toBeLessThanOrEqual(0.0105);
    const far = stackOf(3, 0.09), bars = barsOf(far, far[0]!), dowels = bars.filter((b) => b.kind === 'dowel');
    expect(dowels.length).toBeGreaterThan(0);
    for (const p of pts(dowels)) expect(Math.abs(p[1] - 0.09)).toBeLessThan(0.075);
  });

  it('turns every hook of a storey the same way: up under another storey, down in the last one', () => {
    const rows = stackOf(3);
    const turns = (r: WallRow) => new Set(barsOf(rows, r).filter((b) => b.kind === 'horizontal').map((b) => { const p = b.segments[0]!; return Math.sign(p[0]![2] - p[1]![2]); }));
    expect([turns(rows[0]!), turns(rows[1]!)]).toEqual([new Set([1]), new Set([-1])]);
    expect(Math.max(...pts(barsOf(rows, rows[1]!)).map((p) => p[2]))).toBeLessThanOrEqual(6);
  });

  it('turns the hooks of the top horizontals down where a wall alone ends', () => {
    for (const h of [0.7, 1.2, 2.1, 2.8, 3]) {
      const [r] = [wallRow(storey('wall:9:0', 0, h), ctx, mesh, fmt)];
      const zs = pts(barsOf([r!], r!).filter((b) => b.kind === 'horizontal')).map((p) => p[2]);
      expect(zs.length).toBeGreaterThan(0);
      expect(Math.max(...zs), `${h} m`).toBeLessThanOrEqual(h);
      expect(Math.min(...zs), `${h} m`).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('a footing under a column that stands off its node', () => {
  const soilOf = () => ({ name: 'S', allowable: 200 });
  const input = (off: readonly [number, number] | undefined, footings: FootingRecord[] = []): FootingDemandInput => ({
    supportNodes: [1], nodes: new Map([[1, { x: 2, y: 3, z: 0 }]]), footings, soilOf,
    columnAt: () => ({ b: 0.2, h: 0.7, name: 'C1', ...(off ? { off } : {}) }),
    sets: [{ name: 'U', result: { reactions: [{ nodeId: 1, fx: 5, fy: 7, fz: 900, mx: 11, my: 13, mz: 0 }] } }],
    cases: [{ type: 'D', result: { reactions: [{ nodeId: 1, fx: 0, fy: 0, fz: 400, mx: 0, my: 0, mz: 0 }] } }],
  });
  const modelled: FootingRecord = { id: 7, name: 'Z7', nodeId: 1, kind: 'isolated', B: 2, L: 2.4, thickness: 0.5, rotationDeg: 0, eccentricityB: 0.3, eccentricityL: -0.1, cover: 0.05, foundingElevation: -1, soilProfileId: null };

  it('is under the column, and takes the reaction with the moments it makes about there', () => {
    const [on] = footingDemands(input(undefined)), [off] = footingDemands(input([0.1, 0.25]));
    expect(on!.at).toEqual({ x: 2, y: 3, z: 0 });
    expect(off!.at).toEqual({ x: 2.1, y: 3.25, z: 0 });
    const a = on!.combos[0]!, b = off!.combos[0]!;
    expect([b.N, b.Vx, b.Vy]).toEqual([a.N, a.Vx, a.Vy]);
    expect(-b.Mx).toBeCloseTo(11 - 0.25 * 900, 9);
    expect(-b.My).toBeCloseTo(13 + 0.1 * 900, 9);
  });

  it('leaves a footing the model holds where it is', () => {
    const centre = (off: readonly [number, number] | undefined) => { const [d] = footingDemands(input(off, [modelled])); return [d!.at.x + d!.footing!.ex, d!.at.y + d!.footing!.ey]; };
    expect(centre(undefined)).toEqual([expect.closeTo(2.3, 9), expect.closeTo(2.9, 9)]);
    expect(centre([0.1, 0.25])).toEqual([expect.closeTo(2.3, 9), expect.closeTo(2.9, 9)]);
  });
});
