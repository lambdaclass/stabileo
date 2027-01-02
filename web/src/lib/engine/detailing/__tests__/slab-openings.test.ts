import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { sidesOutside, sweepOf, type PlanPoint } from '../punching-cut';
import { criticalGeometry, eccentricShear } from '../punching-moment';
import { alphaOver, checkPunchingShear } from '../punching-shear';
import { slabContour } from '../slab-free-edge';
import { cuttingOpenings, gapTo, holeLoops, openArea, openingsAt, withinReach, withSlabOpenings } from '../slab-openings';
import { checkSlabJointPunching, jointPosition, withEverySide, withSlabEdges, type SlabColumnJoint } from '../slab-punching';

const box = (x0: number, y0: number, x1: number, y1: number): PlanPoint[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const degrees = (s: ReturnType<typeof sweepOf>) => s && [s.from, s.width].map((v) => +((v * 180) / Math.PI).toFixed(3));
const turned = (p: PlanPoint, quarter: number): PlanPoint => (quarter % 4 === 0 ? p : turned({ x: -p.y, y: p.x }, quarter - 1));

describe('the part of a control section an opening hides from the column', () => {
  it('lies between the lines from the centre tangent to it, wherever the centre stands', () => {
    expect(degrees(sweepOf(box(1, -1, 2, 1)))).toEqual([-45, 90]);
    expect(degrees(sweepOf(box(-1, 0, 1, 1)))).toEqual([0, 180]);
    expect(degrees(sweepOf([{ x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }]))).toEqual([0, 90]);
    expect(degrees(sweepOf(box(-1, -1, 1, 1)))).toEqual([0, 360]);
  });

  it('is what a ray from the centre through the side meets, for openings of any shape', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const meets = (p: PlanPoint, hole: PlanPoint[]) => hole.some((a, i) => {
      const b = hole[(i + 1) % hole.length]!, dx = b.x - a.x, dy = b.y - a.y, det = p.y * dx - p.x * dy;
      if (Math.abs(det) < 1e-12) return false;
      const along = (a.y * dx - a.x * dy) / det, at = (p.x * a.y - p.y * a.x) / det;
      return along > 0 && at >= 0 && at <= 1;
    });
    for (let k = 0; k < 400; k++) {
      const n = 3 + Math.floor(random() * 5), far = 0.6 + random(), way = random() * 2 * Math.PI, size = 0.55 * far * random() + 0.02;
      const hole = Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n, r = size * (0.4 + 0.6 * random()); return { x: far * Math.cos(way) + r * Math.cos(a), y: far * Math.sin(way) + r * Math.sin(a) }; });
      const sides = criticalGeometry(0.3 + random() * 0.3, 0.3 + random() * 0.3, 0.16, 'interior').sides, left = sidesOutside(sides, [hole]);
      const long = (all: typeof sides) => all.reduce((s, e) => s + Math.hypot(e.x1 - e.x0, e.y1 - e.y0), 0), N = 2000;
      const seen = sides.reduce((s, e) => { let hit = 0; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N; if (!meets({ x: e.x0 + (e.x1 - e.x0) * t, y: e.y0 + (e.y1 - e.y0) * t }, hole)) hit++; } return s + (hit / N) * Math.hypot(e.x1 - e.x0, e.y1 - e.y0); }, 0);
      expect(Math.abs(long(left) - seen), `hole ${k}`).toBeLessThan(3e-3);
    }
  });
});

describe('the stress on what the openings leave', () => {
  const at = (openings: PlanPoint[][], o: { b?: number; h?: number; x?: number; y?: number } = {}) => eccentricShear({ b: o.b ?? 0.4, h: o.h ?? 0.3, d: 0.16, position: 'interior', Vu: 300, Mx: 0, My: 0, resultant: { x: 300 * (o.x ?? 0), y: 300 * (o.y ?? 0), inside: 0 }, openings });

  it('is the section’s own, by hand: 0.30 m off the right side of a square one', () => {
    // b + d = h + d = 0.56 m. The opening 0.30 wide from x = 0.56 hides y = ±0.075 of the right side: bo = 2.24 − 0.15 = 2.09 m.
    const g = criticalGeometry(0.4, 0.4, 0.16, 'interior', 'x', undefined, undefined, [box(0.56, -0.15, 0.9, 0.15)]);
    expect(g.lost).toBeCloseTo(0.15, 9);
    expect(g.bo).toBeCloseTo(2.09, 9);
    expect(g.cx).toBeCloseTo((-0.15 * 0.28) / 2.09, 9);
    expect(g.left).toEqual({ x: 2, y: 2 });
  });

  it('turns with the joint: the same opening on any side gives the same stress', () => {
    for (const hole of [box(0.35, -0.2, 0.8, 0.15), box(0.3, 0.3, 0.9, 0.7), box(0.35, -0.6, 0.9, 0.6)]) {
      const first = at([hole], { b: 0.4, h: 0.3, x: 0.2, y: 0.1 }).vu;
      for (const quarter of [1, 2, 3]) {
        const e = turned({ x: 0.2, y: 0.1 }, quarter);
        expect(at([hole.map((p) => turned(p, quarter))], { b: quarter % 2 ? 0.3 : 0.4, h: quarter % 2 ? 0.4 : 0.3, x: e.x, y: e.y }).vu, `quarter ${quarter}`).toBeCloseTo(first, 9);
      }
    }
  });

  it('is never less than with the perimeter alone taken off, for a load at the centre, and grows with the opening', () => {
    let last = at([]).vu;
    for (const half of [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6]) {
      const r = at([box(0.35, -half, 0.8, half)]), g = r.geometry;
      expect(r.vu).toBeGreaterThan(last);
      expect(r.vu).toBeGreaterThanOrEqual((300 / (g.bo * 0.16) / 1000) * (1 - 1e-9));
      last = r.vu;
    }
  });
});

it('takes the strength from the whole section or from what is left, whichever gives less', () => {
  expect(alphaOver(4, 'interior')).toEqual({ alphaS: 40, bo: 4 });
  expect(alphaOver(4, 'interior', { position: 'edge', bo: 3.5 })).toEqual({ alphaS: 30, bo: 3.5 });
  expect(alphaOver(4, 'interior', { position: 'edge', bo: 2.5 })).toEqual({ alphaS: 40, bo: 4 });
});

it('designs no stirrups for a section with openings, whose lines would cross them', () => {
  const o = { fc: 25, columnB: 0.4, columnH: 0.4, d: 0.2, position: 'interior' as const, fyt: 420, demand: { supportReaction: 800, loadInsidePerimeter: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 } };
  expect(checkPunchingShear({ ...o, demand: { ...o.demand, unbalancedMomentY: 60 } }).eccentric).toBeDefined();
  const r = checkPunchingShear({ ...o, openings: [box(0.45, -0.2, 0.9, 0.2)] });
  expect(r.openingLoss).toBeGreaterThan(0);
  expect(r.status).toBe('FAIL');
  expect(r).not.toHaveProperty('reinforcement');
});

describe('the load inside the control section', () => {
  it('is none over an opening, whose part inside the section counts alone', () => {
    expect(openArea([box(0.1, -0.1, 0.9, 0.1)], 0.6, 0.6)).toBeCloseTo(0.2 * 0.2, 12);
    expect(openArea([box(0.1, -0.1, 0.9, 0.1), box(-0.3, -0.3, -0.2, 0.3)], 0.6, 0.6)).toBeCloseTo(0.04 + 0.06, 12);
    expect(openArea([box(0.31, -0.1, 0.9, 0.1)], 0.6, 0.6)).toBe(0);
    expect(openArea([box(-5, -5, 5, 5)], 0.6, 0.6, { px: 0.2 })).toBeCloseTo(0.5 * 0.6, 12);
    expect(openArea(undefined, 0.6, 0.6)).toBe(0);
  });

  it('matches the area counted over a fine grid, for any triangle', () => {
    const at = fc.double({ min: -0.6, max: 0.6, noNaN: true });
    fc.assert(fc.property(fc.array(fc.record({ x: at, y: at }), { minLength: 3, maxLength: 3 }), (t) => {
      const n = 120, side = (a: PlanPoint, b: PlanPoint, x: number, y: number) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
      let inside = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = -0.3 + ((i + 0.5) * 0.6) / n, y = -0.25 + ((j + 0.5) * 0.5) / n, s = [0, 1, 2].map((k) => side(t[k]!, t[(k + 1) % 3]!, x, y));
        if (s.every((v) => v > 0) || s.every((v) => v < 0)) inside++;
      }
      expect(Math.abs(openArea([t], 0.6, 0.5) - (inside * 0.3) / (n * n))).toBeLessThan(0.006);
    }), { numRuns: 60 });
  });

  it('leaves the joint the shear that load would have taken off', () => {
    const hole = box(0.05, -0.15, 0.6, 0.15), d = 0.22 - 0.025 - 0.012, side = 0.4 + d;
    const Vu = (qu: number, openings?: PlanPoint[][]) => checkSlabJointPunching({
      panelId: 'P1', thickness: 0.22, cover: 0.025, topBarDiameterMm: 12, fc: 25, qu, staleAnalysis: false,
      position: { position: 'interior', coverageDeg: 360, runs: 1, truncatedSides: 0, openBearingDeg: null, ...(openings ? { openings } : {}) },
      joint: { nodeId: 1, columnElementId: 2, at: { x: 0, y: 0 }, b: 0.4, h: 0.4, elementBelow: 2, elementAbove: 3, forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 900, axialAbove: 600, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
    }).Vu;
    expect(Vu(0, [hole])).toBeCloseTo(300, 9);
    expect(Vu(12)).toBeCloseTo(300 - 12 * side * side, 9);
    expect(Vu(12, [hole])).toBeCloseTo(300 - 12 * (side * side - (side / 2 - 0.05) * 0.3), 9);
  });
});

/** A slab 10 m square in cells of half a metre with a hole, and a column at a node of it. */
function slab(hole: (x: number, y: number) => boolean, at: PlanPoint = { x: 5, y: 5 }, extra: Partial<SlabColumnJoint> = {}) {
  const s = 0.5, shells = Array.from({ length: 400 }, (_, k) => [Math.floor(k / 20) * s, (k % 20) * s] as const).filter(([x, y]) => !hole(x + s / 2, y + s / 2)).map(([x, y], i) => {
    const points = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]].map(([px, py]) => ({ id: Math.round(px! / s) * 100 + Math.round(py! / s), x: px!, y: py!, z: 3 }));
    return { elementId: i + 1, nodeIds: points.map((p) => p.id), points };
  });
  const nodeId = Math.round(at.x / s) * 100 + Math.round(at.y / s), contour = slabContour(shells.map((k) => k.points));
  const columns = [0, 5, 10].flatMap((x) => [0, 5, 10].map((y) => ({ x, y })));
  const joint = withSlabOpenings(withSlabEdges({ nodeId, at, columnElementId: 1, b: 0.4, h: 0.4, elementBelow: 1, elementAbove: null, forces: [], ...extra }, contour, 0.2, 3), contour, { z: 3, columns });
  return { joint, loops: holeLoops(contour), position: jointPosition(joint, shells.filter((k) => k.nodeIds.includes(nodeId)), 0.08) };
}

describe('the openings of a slab at one of its joints', () => {
  it('reads each hole of the mesh once, not the rim', () => {
    expect(slab(() => false).joint).not.toHaveProperty('openings');
    const { joint, loops } = slab((x, y) => (x > 5.5 && x < 6.5 && y > 5 && y < 6) || (x > 2 && x < 3 && y > 2 && y < 3));
    expect(loops).toHaveLength(2);
    expect(joint.openings!.map((k) => +gapTo(0.4, 0.4, k.outline).toFixed(3)).sort()).toEqual([0.3, 2.546]);
  });

  it('keeps those within a code’s reach, and those in the column strips only where it counts them', () => {
    const inStrip = slab((x, y) => x > 8 && x < 9 && y > 5 && y < 6).joint, outside = slab((x, y) => x > 7 && x < 8 && y > 7 && y < 8).joint;
    expect(withinReach(inStrip, 0.8)).not.toHaveProperty('openings');
    expect(withinReach(inStrip, 0.8, true).openings).toHaveLength(1);
    expect(withinReach(outside, 2, true)).not.toHaveProperty('openings');
    expect(withinReach(outside, 2.6, true).openings).toHaveLength(1);
    expect(withinReach({ ...outside, b: 2.4, h: 2.4 }, 2).openings, 'a wider column is nearer it').toHaveLength(1);
  });

  it('ends the strip at the next column, along it and across it', () => {
    const at = { x: 0, y: 0 }, columns = [at, { x: 6, y: 0 }, { x: 0, y: 4 }], box = (x: number, y: number, side = 0.4) => ({ outline: [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }], z: [] });
    const counted = (...b: Parameters<typeof box>) => openingsAt({ at, b: 0.4, h: 0.4 }, [box(...b)], { columns })[0]!.inStrip;
    expect([counted(5, 0.9), counted(5, 1.1), counted(5.9, 0), counted(6.1, 0), counted(0.9, 3), counted(1.1, 3), counted(0, 4.1)]).toEqual([true, false, true, false, true, false, false]);
    expect([counted(6, 0), counted(2, 1), counted(1, 4)], 'one that only touches it').toEqual([false, false, false]);
    expect(counted(2, -2, 4), 'one the strip crosses from side to side').toBe(true);
    expect(counted(2, -0.2), 'one inside it').toBe(true);
  });

  const square = (x: number, y: number, side = 0.4) => ({ outline: [{ x, y }, { x: x + side, y }, { x: x + side, y: y + side }, { x, y: y + side }], z: [] });
  const stripped = (columns: Array<{ x: number; y: number }>, hole: ReturnType<typeof square>, at = { x: 0, y: 0 }) => openingsAt({ at, b: 0.4, h: 0.4 }, [hole], { columns })[0]!.inStrip;

  it('runs the strip to the next column of the line past one that stands off it', () => {
    const grid = [-6, 0, 6].flatMap((x) => [-6, 0, 6].map((y) => ({ x, y })));
    for (const extra of [[], [{ x: 3, y: 1.5 }], [{ x: 4, y: -2.5 }], [{ x: 2, y: 2 }]]) expect(stripped([...grid, ...extra], square(4.5, -0.2)), JSON.stringify(extra)).toBe(true);
    expect(stripped([...grid, { x: 4, y: 0.3 }], square(4.5, -0.2)), 'one within a tenth of the span stands on the line').toBe(false);
  });

  it('takes no strip across a panel, and the width of each from its own span', () => {
    const grid = [-9, 0, 6].flatMap((x) => [-6, 0, 6].map((y) => ({ x, y })));
    expect(stripped(grid, square(2.8, 2.8))).toBe(false);
    expect([stripped(grid, square(3, 1.4)), stripped(grid, square(3, 1.6)), stripped(grid, square(-5, 1.4)), stripped(grid, square(-5, 1.6))]).toEqual([true, false, true, false]);
    const wide = [-9, 0, 6].flatMap((x) => [-9, 0, 9].map((y) => ({ x, y })));
    expect([stripped(wide, square(3, 1.6)), stripped(wide, square(-5, 1.6)), stripped(wide, square(-5, 2.3))]).toEqual([false, true, false]);
  });

  it('on any grid, however turned, counts what reaches a quarter of the lesser span from its lines and nothing else, and keeps it with a column more off them', () => {
    const num = (min: number, max: number) => fc.double({ min, max, noNaN: true });
    fc.assert(fc.property(num(4, 9), num(4, 9), num(4, 9), num(4, 9), num(0, 90), num(-8, 8), num(-8, 8), num(0.15, 0.85), num(0.15, 0.85), (r, l, u, d, turn, x, y, px, py) => {
      const c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180), put = (p: { x: number; y: number }) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
      const grid = [-l, 0, r].flatMap((gx) => [-d, 0, u].map((gy) => ({ x: gx, y: gy }))), hole = { outline: square(x, y, 0.3).outline.map(put), z: [] };
      const reaches = ([a, b]: readonly [number, number], [p, q]: readonly [number, number]) => b > p + 0.002 && a < q - 0.002, clear = ([a, b]: readonly [number, number], [p, q]: readonly [number, number]) => b < p - 0.002 || a > q + 0.002;
      const X = [x, x + 0.3] as const, Y = [y, y + 0.3] as const, over = { x: Math.max(u, d), y: Math.max(l, r) };
      const strips = [[[0, r], Math.min(r, over.x)], [[-l, 0], Math.min(l, over.x)]].map(([to, w]) => [to, [-w! / 4, +w! / 4]] as unknown as [[number, number], [number, number]])
        .concat([[[0, u], Math.min(u, over.y)], [[-d, 0], Math.min(d, over.y)]].map(([to, w]) => [[-w! / 4, +w! / 4], to] as unknown as [[number, number], [number, number]]));
      const want = strips.some(([a, b]) => reaches(X, a) && reaches(Y, b)), never = strips.every(([a, b]) => clear(X, a) || clear(Y, b));
      const got = stripped(grid.map(put), hole);
      if (want) expect(got).toBe(true);
      if (never) expect(got).toBe(false);
      if (want && py * u > 0.11 * r && px * r > 0.11 * u) expect(stripped([...grid, { x: px * r, y: py * u }].map(put), hole), 'with one more in the panel').toBe(true);
    }), { numRuns: 400 });
  });

  it('carries the section out to an opening as wide as it that the joint stands on, as to a free edge', () => {
    const r = slab((x, y) => x > 5 && x < 8 && y > 3 && y < 7);
    expect(r.position).toMatchObject({ position: 'edge', open: { px: 0 } });
    expect(cuttingOpenings(r.joint.openings, r.position.open!, 0.4, 0.4, 0.08)).toEqual([]);
    expect(r.position.openings ?? []).toEqual([]);
  });

  it('gives no position where no two sides square to each other are left', () => {
    const both = slab((x, y) => (x > 5.5 && x < 6.5 || x > 3.5 && x < 4.5) && y > 4 && y < 6);
    expect(both.position).toMatchObject({ position: null, pattern: 'openingSide' });
  });

  it('counts a side wholly taken, and refuses it where the code’s own coefficients are by position', () => {
    const r = slab((x, y) => x > 5.5 && x < 6.5 && y > 4.5 && y < 5.5);
    expect(r.position).toMatchObject({ position: 'interior', left: { position: 'edge' } });
    expect(withEverySide(r.position)).toMatchObject({ position: null, pattern: 'openingSide' });
    const beside = slab((x, y) => x > 6 && x < 7 && y > 4.5 && y < 5.5).position;
    expect(beside).not.toHaveProperty('left');
    expect(withEverySide(beside)).toBe(beside);
  });

  it('sees them from a turned column’s own axes', () => {
    const hole = (x: number, y: number) => x > 6 && x < 7 && y > 5 && y < 6, straight = slab(hole).joint.openings![0]!.outline, seen = slab(hole, { x: 5, y: 5 }, { turn: 30 }).joint.openings![0]!.outline;
    const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
    straight.forEach((p, i) => { expect(seen[i]!.x).toBeCloseTo(p.x * c + p.y * s, 9); expect(seen[i]!.y).toBeCloseTo(-p.x * s + p.y * c, 9); });
  });

  it('leaves those of another floor to it', () => {
    const { joint } = slab((x, y) => x > 5.5 && x < 6.5 && y > 5 && y < 6), contour = slabContour([box(0, 0, 1, 1).map((p) => ({ ...p, z: 3 }))]);
    expect(withSlabOpenings(joint, contour, { z: 6 }).openings).toBe(joint.openings);
  });
});
