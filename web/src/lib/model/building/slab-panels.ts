/**
 * The panels of a storey's ceiling, as CYPECAD finds them: every contour closed by the beams,
 * walls and boundaries on that level, read as the faces of the plan graph their axes make. A click inside one
 * gives the slab its exact outline. Where no contour closes, the open panel does: its open sides run
 * between aligned columns and loose ends, or along another slab's free side, and the slab takes them
 * as free sides.
 */
import { modelStore } from '../../store/model.svelte';
import { boundedFaces } from '../edit/construct';
import { wallsAtLevel } from './plan-supports';
import { boundariesAt } from './boundary-on-plan';
import { columnsAtLevel, framesLevel, type P2, nodeZ } from './draw-on-plan';

const onLevel = (id: number, z: number) => Math.abs(nodeZ(id) - z) < 1e-6;
type Adj = Map<number, number[]>;

function link(adj: Adj, a: number, b: number) {
  if (a === b) return;
  const la = adj.get(a) ?? [], lb = adj.get(b) ?? [];
  if (!la.includes(b)) la.push(b);
  if (!lb.includes(a)) lb.push(a);
  adj.set(a, la); adj.set(b, lb);
}

/** What on level `z` closes a panel: the bars, the boundaries, the walls along their top, and a wall's tie to the column it stands in. */
function framingGraph(z: number): Adj {
  const adj: Adj = new Map();
  for (const e of modelStore.elements.values()) if (framesLevel(e) && onLevel(e.nodeI, z) && onLevel(e.nodeJ, z)) link(adj, e.nodeI, e.nodeJ);
  for (const b of boundariesAt(z)) link(adj, b.nodes[0], b.nodes[1]);
  for (const w of wallsAtLevel(z)) {
    const L = Math.hypot(w.B.x - w.A.x, w.B.y - w.A.y) || 1;
    const along = (id: number) => { const n = modelStore.nodes.get(id)!; return ((n.x - w.A.x) * (w.B.x - w.A.x) + (n.y - w.A.y) * (w.B.y - w.A.y)) / L; };
    const sorted = [...w.nodes].sort((p, q) => along(p) - along(q));
    for (let i = 0; i + 1 < sorted.length; i++) link(adj, sorted[i]!, sorted[i + 1]!);
  }
  for (const c of modelStore.constraints) {
    if (c.type !== 'rigidLink' || !onLevel(c.masterNode, z) || !onLevel(c.slaveNode, z)) continue;
    if (adj.has(c.slaveNode)) link(adj, c.masterNode, c.slaveNode);
  }
  return adj;
}

function faces(adj: Adj): number[][] {
  // Leaves hanging off a contour do not bound anything: pruned so the faces are the panels.
  let pruned = true;
  while (pruned) {
    pruned = false;
    for (const [n, ns] of adj) if (ns.length < 2) {
      for (const m of ns) adj.set(m, (adj.get(m) ?? []).filter((x) => x !== n));
      adj.delete(n); pruned = true;
    }
  }
  const uv = new Map<number, [number, number]>();
  for (const n of adj.keys()) { const p = modelStore.nodes.get(n)!; uv.set(n, [p.x, p.y]); }
  return boundedFaces(adj, uv);
}

/** The closed panels on level `z`, each its outline of nodes, counter-clockwise. */
export function panelsAt(z: number): number[][] {
  return faces(framingGraph(z));
}

const xy = (id: number): P2 => { const n = modelStore.nodes.get(id)!; return { x: n.x, y: n.y }; };

/** Whether the segments `a`–`b` and `c`–`d` cross away from their ends. */
function cross(a: P2, b: P2, c: P2, d: P2): boolean {
  const o = (p: P2, q: P2, r: P2) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const eps = 1e-9;
  return o(a, b, c) * o(a, b, d) < -eps && o(c, d, a) * o(c, d, b) < -eps;
}

/** Whether a node of the framing lies on `a`–`b` between its ends: the side runs along a beam or a wall already there. */
function throughNode(a: P2, b: P2, real: Adj): boolean {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  for (const n of real.keys()) {
    const p = xy(n), u = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (L * L);
    if (u <= 1e-6 || u >= 1 - 1e-6) continue;
    if (Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / L < 0.01) return true;
  }
  return false;
}

/** How far off its line an open side may run between two columns: a column set a little off the axis, or a rotated one. */
const ALIGN_M = 0.3;

/**
 * The open sides on level `z`: from each column and each loose end of a beam or wall, to the nearest
 * other one along the plan's axes and along the directions the beams and walls run, where nothing
 * frames them already and no beam or wall is crossed.
 */
function openSides(z: number, real: Adj): Array<[number, number]> {
  const ends = new Set<number>(columnsAtLevel(z).map((c) => c.node));
  for (const [n, ns] of real) if (ns.length === 1) ends.add(n);
  const pts = [...ends].filter((id) => modelStore.nodes.has(id));
  const dirs: P2[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }];
  for (const [n, ns] of real) for (const m of ns) {
    if (m < n) continue;
    const a = xy(n), b = xy(m), L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-6) continue;
    let d = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    if (d.x < -1e-9 || (Math.abs(d.x) < 1e-9 && d.y < 0)) d = { x: -d.x, y: -d.y };
    if (!dirs.some((e) => Math.abs(e.x * d.y - e.y * d.x) < Math.sin(Math.PI / 180))) dirs.push(d);
  }
  const realSegs: Array<[P2, P2]> = [];
  for (const [n, ns] of real) for (const m of ns) if (m > n) realSegs.push([xy(n), xy(m)]);
  const found = new Map<string, { a: number; b: number; L: number }>();
  for (const p of pts) {
    const P = xy(p);
    for (const d0 of dirs) for (const sgn of [1, -1]) {
      const d = { x: d0.x * sgn, y: d0.y * sgn };
      let best: { q: number; s: number } | null = null;
      for (const q of pts) {
        if (q === p) continue;
        const Q = xy(q), s = (Q.x - P.x) * d.x + (Q.y - P.y) * d.y;
        if (s < 0.05) continue;
        if (Math.abs((Q.x - P.x) * d.y - (Q.y - P.y) * d.x) > ALIGN_M) continue;
        if (!best || s < best.s) best = { q, s };
      }
      if (!best || (real.get(p) ?? []).includes(best.q)) continue;
      const key = p < best.q ? `${p}-${best.q}` : `${best.q}-${p}`;
      const Q = xy(best.q);
      if (realSegs.some(([c, e]) => cross(P, Q, c, e)) || throughNode(P, Q, real)) continue;
      found.set(key, { a: p, b: best.q, L: Math.hypot(Q.x - P.x, Q.y - P.y) });
    }
  }
  // Two open sides that cross: the shorter one closes the panel.
  const list = [...found.values()].sort((u, v) => u.L - v.L);
  const kept: typeof list = [];
  for (const s of list) if (!kept.some((k) => cross(xy(s.a), xy(s.b), xy(k.a), xy(k.b)))) kept.push(s);
  return kept.map((s) => [s.a, s.b]);
}

/** The node at a point on level `z`, if one is there. */
function nodeOn(p: P2, z: number): number | undefined {
  for (const [id, n] of modelStore.nodes) if (Math.abs((n.z ?? 0) - z) < 1e-6 && Math.abs(n.x - p.x) < 1e-6 && Math.abs(n.y - p.y) < 1e-6) return id;
  return undefined;
}

/**
 * The panels on level `z` with their open sides closed: between aligned columns and loose ends,
 * and along the free sides of the slabs already there (`freeSides`). A slab placed in one rests
 * on what frames it and is free on the rest.
 */
export function openPanelsAt(z: number, freeSides: ReadonlyArray<[P2, P2]> = []): number[][] {
  const real = framingGraph(z);
  const adj: Adj = new Map([...real].map(([n, ns]) => [n, [...ns]]));
  for (const [a, b] of openSides(z, real)) link(adj, a, b);
  for (const [p, q] of freeSides) {
    const a = nodeOn(p, z), b = nodeOn(q, z);
    if (a !== undefined && b !== undefined) link(adj, a, b);
  }
  return faces(adj);
}

const area = (poly: readonly P2[]) => poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]!; return s + p.x * q.y - q.x * p.y; }, 0) / 2;

export function insidePolygon(p: P2, poly: readonly P2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The smallest panel on level `z` with `p` inside, as its outline in plan, or null. */
export function panelAround(p: P2, z: number, panels: number[][] = panelsAt(z)): P2[] | null {
  let best: P2[] | null = null, bestA = Infinity;
  for (const face of panels) {
    const poly = face.map((id) => { const n = modelStore.nodes.get(id)!; return { x: n.x, y: n.y }; });
    if (!insidePolygon(p, poly)) continue;
    const a = Math.abs(area(poly));
    if (a < bestA) { bestA = a; best = poly; }
  }
  return best;
}
