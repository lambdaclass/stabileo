import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import { computeWindPressures, flatRoofCp, freeRoofCnByDistance, G_RIGID, velocityPressure } from '../../codes/cirsoc102/wind';
import type { MemberRole } from '../../engine/generators/member-roles';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];
type XY = [number, number];

interface Geometry {
  tops: Array<{ p: P; area: number }>;
  members: Array<[P, P, MemberRole]>;
  width: number;
  length: number;
}

export interface SpaceGrid {
  pattern: 'square' | 'triangle';
  nx: number;
  ny: number;
  module: number;
  depth: number;
  height: number;
  /** Plan positions of the columns, each under a top node. */
  columns: XY[];
  enclosed: boolean;
  door?: boolean;
  profiles: { top: string; bottom: string; diagonal: string; column: string };
}

const EPS = 1e-6;
const key = (p: readonly number[]) => p.map((v) => v.toFixed(4)).join(',');

/** Square on square, offset: each bottom node under the centre of a top square, tied to its four corners. */
function squareGeometry(g: SpaceGrid): Geometry {
  const a = g.module, z = g.height, zb = z - g.depth;
  const top = (i: number, j: number): P => [i * a, j * a, z];
  const bot = (i: number, j: number): P => [(i + 0.5) * a, (j + 0.5) * a, zb];
  const members: Geometry['members'] = [];
  for (let i = 0; i <= g.nx; i++) for (let j = 0; j <= g.ny; j++) {
    if (i) members.push([top(i - 1, j), top(i, j), 'chord']);
    if (j) members.push([top(i, j - 1), top(i, j), 'chord']);
  }
  for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.ny; j++) {
    if (i) members.push([bot(i - 1, j), bot(i, j), 'post']);
    if (j) members.push([bot(i, j - 1), bot(i, j), 'post']);
    for (const [p, q] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const) members.push([bot(i, j), top(p, q), 'diagonal']);
  }
  const tops: Geometry['tops'] = [];
  for (let i = 0; i <= g.nx; i++) for (let j = 0; j <= g.ny; j++) {
    tops.push({ p: top(i, j), area: a * a * (i === 0 || i === g.nx ? 0.5 : 1) * (j === 0 || j === g.ny ? 0.5 : 1) });
  }
  return { tops, members, width: g.nx * a, length: g.ny * a };
}

/**
 * Triangle on triangle: a top grid of equilateral triangles in rows offset half a module, and a
 * bottom node under the centroid of every triangle standing on its lower row, tied to its three
 * corners and to the bottom nodes a module away. Each bottom node closes a tetrahedron, so the grid
 * is stable with pin-ended members.
 */
function triangleGeometry(g: SpaceGrid): Geometry {
  const a = g.module, h = (a * Math.sqrt(3)) / 2, z = g.height, zb = z - g.depth;
  const row = (j: number): P[] => Array.from({ length: j % 2 ? g.nx : g.nx + 1 }, (_, i) => [(i + (j % 2) / 2) * a, j * h, z]);
  const members: Geometry['members'] = [];
  const seen = new Set<string>();
  const edge = (p: P, q: P) => { const k = [key(p), key(q)].sort().join('|'); if (!seen.has(k)) { seen.add(k); members.push([p, q, 'chord']); } };
  const area = new Map<string, number>();
  const bottoms: P[] = [];
  const triangle = (t: [P, P, P], standing: boolean) => {
    edge(t[0], t[1]); edge(t[1], t[2]); edge(t[2], t[0]);
    for (const v of t) area.set(key(v), (area.get(key(v)) ?? 0) + (a * h) / 6);
    if (!standing) return;
    const c: P = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, zb];
    bottoms.push(c);
    for (const v of t) members.push([c, v, 'diagonal']);
  };
  for (let j = 0; j < g.ny; j++) {
    const lo = row(j), hi = row(j + 1);
    if (j % 2 === 0) {
      for (let i = 0; i + 1 < lo.length; i++) triangle([lo[i]!, lo[i + 1]!, hi[i]!], true);
      for (let i = 0; i + 1 < hi.length; i++) triangle([hi[i]!, hi[i + 1]!, lo[i + 1]!], false);
    } else {
      for (let i = 0; i + 1 < lo.length; i++) triangle([lo[i]!, lo[i + 1]!, hi[i + 1]!], true);
      for (let i = 0; i + 1 < hi.length; i++) triangle([hi[i]!, hi[i + 1]!, lo[Math.min(i, lo.length - 1)]!], false);
    }
  }
  for (let i = 0; i < bottoms.length; i++) for (let k = i + 1; k < bottoms.length; k++) {
    const [p, q] = [bottoms[i]!, bottoms[k]!];
    if (Math.abs(Math.hypot(p[0] - q[0], p[1] - q[1]) - a) < 1e-6) members.push([p, q, 'post']);
  }
  const tops = Array.from({ length: g.ny + 1 }, (_, j) => row(j)).flat().map((p) => ({ p, area: area.get(key(p)) ?? 0 }));
  return { tops, members, width: g.nx * a, length: g.ny * h };
}

/** Plan positions every `step` modules along the chosen edges of a square grid. */
export function edgeColumns(nx: number, ny: number, step: number, sides: Array<'x0' | 'x1' | 'y0' | 'y1'>, module = 3): XY[] {
  const out = new Map<string, XY>();
  const add = (i: number, j: number) => out.set(`${i},${j}`, [i * module, j * module]);
  for (let i = 0; i <= nx; i += step) { if (sides.includes('y0')) add(i, 0); if (sides.includes('y1')) add(i, ny); }
  for (let j = 0; j <= ny; j += step) { if (sides.includes('x0')) add(0, j); if (sides.includes('x1')) add(nx, j); }
  return [...out.values()];
}

/** Plan positions around a triangle grid: every other node of the end rows, and both ends of every even row. */
export function triangleEdgeColumns(nx: number, ny: number, module = 3): XY[] {
  const h = (module * Math.sqrt(3)) / 2, out = new Map<string, XY>();
  const add = (x: number, y: number) => out.set(key([x, y]), [x, y]);
  for (const j of [0, ny]) for (let i = 0; i <= nx - (j % 2); i += 2) add((i + (j % 2) / 2) * module, j * h);
  for (let j = 0; j <= ny; j += 2) { add(0, j * h); add(nx * module, j * h); }
  return [...out.values()];
}

/**
 * A double-layer space grid, all its members pin-ended, on fixed columns under the top nodes given.
 * Deck and roof live load on the top nodes; wind on a closed building's flat roof and walls, or the
 * net pressures of an open flat canopy.
 */
export function spaceGrid(g: SpaceGrid) {
  return (o: RecipeOptions): RecipeModel => {
    const geo = g.pattern === 'square' ? squareGeometry(g) : triangleGeometry(g);
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const z = g.height, W = geo.width, Lw = geo.length;
    for (const [p, q, role] of geo.members) b.member(p, q, role, true);
    const columns = g.columns.map(([x, y]) => { b.support([x, y, 0], 'fixed'); return { x, y, el: b.member([x, y, 0], [x, y, z], 'column') }; });

    const lr = roofLiveLoad({ weight: 'light', atM2: g.module * g.module, slopePercent: 0 }).lr;
    const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', meanRoofHeight: z, rigid: true, roofSlopeDeg: 0 } as const;
    const winds: Array<{ id: number; up: (p: P) => number }> = [];
    const name = (s: string) => `${o.names.wind ?? 'W'} ${s}`;
    if (g.enclosed) {
      for (const [axis, sign] of [['x', 1], ['x', -1], ['y', 1]] as const) {
        const res = computeWindPressures({ ...site, enclosure: 'enclosed', L: axis === 'x' ? W : Lw, B: axis === 'x' ? Lw : W });
        const plan = axis === 'x' ? W : Lw, q = res.qhNm2 / 1000, gcpi = res.factors.gcpi.value * q;
        const id = b.loadCase('W', name(`${axis}${sign < 0 ? ' (−GCpi)' : ''}`));
        const wall = (surface: string) => { const rows = res.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign); const at = rows.find((x) => x.zM >= z / 2) ?? rows[rows.length - 1]!; return at.pNm2 / 1000; };
        const across = (c: { x: number; y: number }) => (axis === 'x' ? c.x : c.y), along = (c: { x: number; y: number }) => (axis === 'x' ? c.y : c.x);
        const far = axis === 'x' ? W : Lw;
        for (const c of columns) {
          const at = across(c), windward = at < EPS, leeward = at > far - g.module / 2 - EPS;
          if (!windward && !leeward) continue;
          const mates = columns.filter((d) => (windward ? across(d) < EPS : across(d) > far - g.module / 2 - EPS)).map(along).sort((u, v) => u - v);
          const m = mates.indexOf(along(c));
          const trib = ((mates[m + 1] ?? mates[m]!) - (mates[m - 1] ?? mates[m]!)) / 2;
          const push = (windward ? wall('windwardWall') : -wall('leewardWall')) * trib;
          b.line(c.el, id, axis === 'x' ? { x: push } : { y: push });
        }
        if (g.door) {
          const pull = axis === 'y' ? wall('windwardWall') : -Math.abs(wall('sideWall'));
          const front = geo.tops.filter((t) => t.p[1] < EPS).sort((u, v) => u.p[0] - v.p[0]);
          front.forEach((t, k) => b.nodal(t.p, id, { y: pull * (z / 2) * (((front[k + 1]?.p[0] ?? t.p[0]) - (front[k - 1]?.p[0] ?? t.p[0])) / 2) }));
        }
        winds.push({ id, up: (p) => -(q * res.factors.G.value * flatRoofCp(z / plan, axis === 'x' ? p[0] : p[1], z).cp[0] - sign * gcpi) });
      }
    } else {
      const qh = velocityPressure(z, { ...site, enclosure: 'open', L: W, B: Lw }) / 1000;
      for (const axis of ['x', 'y'] as const) for (const c of ['A', 'B'] as const) {
        winds.push({ id: b.loadCase('W', name(`${axis} ${c}`)), up: (p) => -qh * G_RIGID * freeRoofCnByDistance(axis === 'x' ? p[0] : p[1], z, c, false).cn });
      }
    }
    for (const { p, area } of geo.tops) {
      b.nodal(p, D, { z: -0.3 * area });
      b.nodal(p, Lr, { z: -lr * area });
      for (const w of winds) b.nodal(p, w.id, { z: w.up(p) * area });
    }
    return [{ fragment: b.fragment({ chord: g.profiles.top, post: g.profiles.bottom, diagonal: g.profiles.diagonal, column: g.profiles.column }), at: [translation([0, 0, 0])] }];
  };
}
