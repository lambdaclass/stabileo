import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { perimeterAt, slabContour } from '../slab-free-edge';
import { checkSlabJointPunching, jointPosition, withSlabEdges, type SlabColumnJoint } from '../slab-punching';
import { eccentricShear } from '../punching-moment';

type P = { x: number; y: number };
type Side = readonly [P, P];
const RAD = Math.PI / 180;
const spin = (p: P, deg: number): P => ({ x: p.x * Math.cos(deg * RAD) - p.y * Math.sin(deg * RAD), y: p.x * Math.sin(deg * RAD) + p.y * Math.cos(deg * RAD) });
const plus = (p: P, q: P): P => ({ x: p.x + q.x, y: p.y + q.y });

interface Case { /** The slab's angle at the node, 180 on a straight edge. */ wedge: number; grid: number; turn: number; b: number; h: number; d: number; /** The column set inside the slab, or on its node. */ inside: boolean; n: number; at: P }

/** The slab as shells in plan, the column's centre, and the slab's two edges as directions from the node. */
function build(c: Case) {
  const L = 8, ray = (r: number, t: number) => plus(c.at, spin({ x: r, y: 0 }, t + c.grid));
  const shells = Array.from({ length: c.n }, (_, k) => {
    const r0 = (L * k) / c.n, r1 = (L * (k + 1)) / c.n, mid = c.wedge / 2;
    return [[0, mid], [mid, c.wedge]].map(([t0, t1]) => (k === 0 ? [c.at, ray(r1, t0!), ray(r1, t1!)] : [ray(r0, t0!), ray(r1, t0!), ray(r1, t1!), ray(r0, t1!)]));
  }).flat();
  const normals = [spin({ x: 0, y: -1 }, c.grid), ...(c.wedge === 180 ? [] : [spin({ x: 0, y: 1 }, c.wedge + c.grid)])];
  const reach = (m: P) => { const k = spin(m, -(c.turn + c.grid)); return (Math.abs(k.x) * c.b + Math.abs(k.y) * c.h) / 2; };
  const [m1, m2] = normals as [P, P | undefined];
  const centre = !c.inside ? c.at : !m2 ? plus(c.at, { x: -m1.x * reach(m1), y: -m1.y * reach(m1) }) : (() => {
    const D = m1.x * m2.y - m1.y * m2.x, p = -reach(m1), q = -reach(m2);
    return plus(c.at, { x: (p * m2.y - q * m1.y) / D, y: (q * m1.x - p * m2.x) / D });
  })();
  return { shells, centre, normals };
}

/** What of the closed section lies on the slab, in the column's axes: cut by the slab's edges one at a time. */
function onSlab(c: Case): (Side & { side: string })[] {
  const { centre, normals } = build(c), X = (c.b + c.d) / 2, Y = (c.h + c.d) / 2, v = [{ x: -X, y: -Y }, { x: X, y: -Y }, { x: X, y: Y }, { x: -X, y: Y }];
  return v.flatMap((p, i) => {
    let a = p, b = v[(i + 1) % 4]!;
    for (const m of normals) {
      const past = (q: P) => { const g = plus(centre, spin(q, c.turn + c.grid)); return (g.x - c.at.x) * m.x + (g.y - c.at.y) * m.y; };
      const fa = past(a), fb = past(b);
      if (fa >= 0 && fb >= 0) return [];
      const cut = { x: a.x + ((b.x - a.x) * fa) / (fa - fb), y: a.y + ((b.y - a.y) * fa) / (fa - fb) };
      if (fa > 0) a = cut; else if (fb > 0) b = cut;
    }
    return [Object.assign([a, b] as const, { side: ['ny', 'px', 'py', 'nx'][i]! })];
  });
}
const long = ([a, b]: Side) => Math.hypot(b.x - a.x, b.y - a.y);
const lengthOf = (sides: readonly Side[]) => sides.reduce((t, s) => t + long(s), 0);

/** The largest stress of V acting at `e` from the column's centre, summed over slices of the section along its principal axes, MPa. */
function stressOf(sides: readonly Side[], d: number, V: number, e: P): number {
  const slices = sides.flatMap(([a, b]) => Array.from({ length: 400 }, (_, k) => ({ x: a.x + ((b.x - a.x) * (k + 0.5)) / 400, y: a.y + ((b.y - a.y) * (k + 0.5)) / 400, l: long([a, b]) / 400, flat: Math.abs(b.y - a.y) < Math.abs(b.x - a.x) })));
  const bo = lengthOf(sides), c = { x: slices.reduce((t, s) => t + s.x * s.l, 0) / bo, y: slices.reduce((t, s) => t + s.y * s.l, 0) / bo };
  const ends = sides.flat(), wide = Math.max(...ends.map((p) => p.x)) - Math.min(...ends.map((p) => p.x)), deep = Math.max(...ends.map((p) => p.y)) - Math.min(...ends.map((p) => p.y));
  const share = (along: number, across: number) => 1 - 1 / (1 + (2 / 3) * Math.sqrt(along / across));
  const m = { x: share(wide, deep) * V * (e.x - c.x), y: share(deep, wide) * V * (e.y - c.y) };
  const xx = slices.reduce((t, s) => t + d * s.l * (s.x - c.x) ** 2 + (s.flat ? (s.l * d ** 3) / 12 : 0), 0), yy = slices.reduce((t, s) => t + d * s.l * (s.y - c.y) ** 2 + (s.flat ? 0 : (s.l * d ** 3) / 12), 0), xy = slices.reduce((t, s) => t + d * s.l * (s.x - c.x) * (s.y - c.y), 0);
  const t = Math.atan2(2 * xy, xx - yy) / 2, mean = (xx + yy) / 2, half = Math.hypot((xx - yy) / 2, xy), u = { x: Math.cos(t), y: Math.sin(t) }, w = { x: -u.y, y: u.x }, dot = (p: P, q: P) => p.x * q.x + p.y * q.y;
  return Math.max(...ends.map((p) => { const r = { x: p.x - c.x, y: p.y - c.y }; return Math.abs(V / (bo * d) + (dot(m, u) * dot(r, u)) / (mean + half) + (dot(m, w) * dot(r, w)) / (mean - half)); })) / 1000;
}

function read(c: Case) {
  const { shells, centre } = build(c), ids = new Map<string, number>(), id = (p: P) => { const k = `${p.x.toFixed(6)},${p.y.toFixed(6)}`; if (!ids.has(k)) ids.set(k, ids.size + 1); return ids.get(k)!; };
  const adjoining = shells.map((points, elementId) => ({ elementId, nodeIds: points.map(id), points })).filter((s) => s.nodeIds.includes(id(c.at)));
  const joint = withSlabEdges<SlabColumnJoint>({ nodeId: id(c.at), at: c.at, centre, turn: c.turn + c.grid, b: c.b, h: c.h, columnElementId: 1, elementBelow: 1, elementAbove: null, forces: [] }, slabContour(shells), c.d + 0.035);
  return { joint, position: jointPosition(joint, adjoining, c.d / 2) };
}

const size = fc.constantFrom([0.35, 0.35], [0.25, 0.5], [0.5, 0.25], [0.25, 0.75], [0.75, 0.25], [0.2, 1], [1, 0.2]);
const turns = fc.oneof(fc.double({ min: 0, max: 90, noNaN: true }), fc.integer({ min: 0, max: 90 }), fc.constantFrom(45, 45 - 1e-9, 45 + 1e-9, 0, 1e-9, 90 - 1e-9, 90));
const cases = (turn: fc.Arbitrary<number>, wedge: fc.Arbitrary<number>): fc.Arbitrary<Case> => fc.record({
  wedge, turn, grid: fc.constantFrom(0, 17, 30, 45, 90, 213), size, d: fc.constantFrom(0.12, 0.165, 0.25), inside: fc.boolean(), n: fc.integer({ min: 1, max: 24 }),
  at: fc.record({ x: fc.double({ min: -50, max: 50, noNaN: true }), y: fc.double({ min: -50, max: 50, noNaN: true }) }),
}).map(({ size: [b, h], ...c }) => ({ ...c, b: b!, h: h! }));
const load = fc.record({ away: fc.constantFrom(0, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 3), way: fc.integer({ min: 0, max: 359 }) }).map(({ away, way }) => spin({ x: away, y: 0 }, way));

describe('a slab edge askew of the column', () => {
  it('never counts more perimeter than the slab leaves, whatever the turn, the shape and the corner', () => {
    let readable = 0;
    fc.assert(fc.property(cases(turns, fc.constantFrom(76, 85, 88, 89, 90, 91, 92, 95, 104, 180)), (c) => {
      const { position } = read(c);
      if (!position.position) return;
      readable++;
      expect(perimeterAt(c.b, c.h, c.d / 2, position.open ?? {})).toBeLessThanOrEqual(lengthOf(onSlab(c)) * (1 + 1e-6));
    }), { numRuns: 3000, seed: 20270101 });
    expect(readable).toBeGreaterThan(150);
  });

  it('gives the stress of the section the slab leaves, along the column and up to 2° askew of it', () => {
    const near = fc.oneof(fc.constantFrom(0, 90), fc.double({ min: 0, max: 2, noNaN: true }), fc.double({ min: 88, max: 90, noNaN: true }));
    fc.assert(fc.property(cases(near, fc.constantFrom(90, 180)), load, (c, e) => {
      const { position } = read(c), open = position.open!;
      expect(position.position).toBe(c.wedge === 180 ? 'edge' : 'corner');
      const real = stressOf(onSlab(c).filter((s) => !(s.side in open)), c.d, 100, e), o = { b: c.b, h: c.h, d: c.d, position: position.position!, open, ...(position.ends ? { ends: position.ends } : {}), Vu: 100, Mx: 100 * e.y, My: 100 * e.x };
      const sensed = eccentricShear({ ...o, resultant: { x: 100 * e.x, y: 100 * e.y, inside: 0 } }).vu, added = eccentricShear(o).vu;
      expect(sensed).toBeGreaterThanOrEqual(real * (1 - 1e-5));
      expect(sensed).toBeLessThanOrEqual(real * (1 + 1e-5));
      expect(added).toBeGreaterThanOrEqual(real * (1 - 1e-5));
    }), { numRuns: 1500, seed: 20270101 });
  });

  it('gives no verdict past 2°, and says which reason it has', () => {
    const base = { wedge: 180, grid: 17, b: 0.25, h: 0.75, d: 0.165, inside: false, n: 6, at: { x: 7.3, y: 12.1 } };
    for (const wedge of [90, 180]) for (const turn of [0, 1, 1.99, 88.01, 89, 90]) expect(read({ ...base, wedge, turn }).position.position, `${wedge} ${turn}`).toBe(wedge === 180 ? 'edge' : 'corner');
    for (const wedge of [90, 180]) for (const turn of [2.01, 5, 30, 45 - 1e-9, 45, 45 + 1e-9, 60, 87.99]) {
      const { joint, position } = read({ ...base, wedge, turn });
      expect(position, `${wedge} ${turn}`).toMatchObject({ position: null, pattern: 'askewEdge' });
      const r = checkSlabJointPunching({ panelId: 'L1', joint, position, thickness: 0.2, cover: 0.023, topBarDiameterMm: 12, fc: 30, fy: 420, qu: 0, staleAnalysis: false });
      expect(r.status).toBe('UNSUPPORTED');
      expect(r.unsupported.map((m) => m.key)).toEqual(['detailing.slabPunching.askewEdge']);
    }
  });

  it('leaves out an edge askew that stands clear of the perimeter', () => {
    const c: Case = { wedge: 180, grid: 0, turn: 30, b: 0.35, h: 0.35, d: 0.165, inside: false, n: 1, at: { x: 0, y: 0 } };
    const far = [{ x: -8, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 8 }, { x: -8, y: 8 }], node = { x: 0, y: 3 };
    const joint = withSlabEdges<SlabColumnJoint>({ nodeId: 9, at: node, turn: 30, b: c.b, h: c.h, columnElementId: 1, elementBelow: 1, elementAbove: null, forces: [] }, slabContour([far]), 0.2);
    const quarters = [[8, 8], [-8, 8], [-8, -3], [8, -3]].map(([x, y], i, all) => { const [u, v] = all[(i + 1) % 4]!; return { elementId: i, nodeIds: [9, 20 + i, 20 + ((i + 1) % 4)], points: [node, { x: x!, y: node.y + y! }, { x: u!, y: node.y + v! }] }; });
    expect(jointPosition(joint, quarters, c.d / 2)).toMatchObject({ position: 'interior', open: {} });
  });
});

it('bends the section of a corner about both axes at once', () => {
  const o = { b: 0.35, h: 0.35, d: 0.165, position: 'corner' as const, open: { nx: 0, ny: 0 }, Vu: 100, Mx: 0, My: 0 };
  const L = 0.2575, c = (L + L / 2) / 2, J = 0.165 * (2 * L * (L - c) ** 2 + L ** 3 / 12) + (L * 0.165 ** 3) / 12, Jxy = -0.165 * 2 * L * (L - c) ** 2;
  const tip = 100 / (2 * L * 0.165) + ((0.4 * 100 * c) / (J + Jxy)) * (c - (L - c));
  expect(tip / 1000).toBeCloseTo(4.18, 2);
  expect(eccentricShear({ ...o, resultant: { x: 0, y: 0, inside: 0 } }).vu).toBeCloseTo(tip / 1000, 9);
});
