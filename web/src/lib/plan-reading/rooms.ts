/**
 * Rooms as the faces the walls enclose: doors bridged, ends met, walls cut where they cross, then
 * every face of the planar graph but the outside one. Computed, never asked of the AI. Pure.
 */
import { area, dist, signedArea } from './geometry';
import type { Pt } from './types';

export interface RoomTolerances {
  /** An end this close to a wall meets it, sheet units. */
  snap: number;
  /** A gap this wide between walls on one line is a door and is closed, sheet units. */
  gap: number;
  /** Faces smaller than this are shafts or drawing slips, square sheet units. */
  minArea: number;
}

type Seg = [Pt, Pt];

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];

/** Segments on one line with a gap no wider than `gap` between them, joined into one. */
function bridgeGaps(segs: Seg[], gap: number, snap: number): Seg[] {
  const out = segs.map((s) => [s[0], s[1]] as Seg);
  for (let changed = true; changed;) {
    changed = false;
    outer: for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = out[i]!, [c, d] = out[j]!;
        const L = dist(a, b);
        if (L === 0) continue;
        const u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
        const off = (p: Pt) => Math.abs(cross(u, sub(p, a)));
        if (off(c) > snap || off(d) > snap) continue;
        const t = (p: Pt) => dot(sub(p, a), u);
        const [lo2, hi2] = [t(c), t(d)].sort((x, y) => x - y) as [number, number];
        if (lo2 > L + gap || hi2 < -gap) continue;
        const lo = Math.min(0, lo2), hi = Math.max(L, hi2);
        out[i] = [[a[0] + lo * u[0], a[1] + lo * u[1]], [a[0] + hi * u[0], a[1] + hi * u[1]]];
        out.splice(j, 1);
        changed = true;
        break outer;
      }
    }
  }
  return out;
}

/** Each end that stops short of a wall (or runs past it by a little) set on that wall. */
function meetEnds(segs: Seg[], snap: number): Seg[] {
  return segs.map((s, i) => s.map((p, end) => {
    const other = s[1 - end]!;
    let best: Pt | null = null, bestD = snap;
    for (let j = 0; j < segs.length; j++) {
      if (j === i) continue;
      const [c, d] = segs[j]!;
      const dir = sub(other, p), e = sub(d, c);
      const denom = cross(dir, e);
      if (Math.abs(denom) < 1e-12) continue;
      // The point on segment j along this segment's own line.
      const tSeg = cross(sub(c, p), e) / denom;
      const tOther = cross(sub(c, p), dir) / denom;
      const slack = snap / (Math.hypot(e[0], e[1]) || 1);
      if (tOther < -slack || tOther > 1 + slack) continue;
      const hit: Pt = [p[0] + tSeg * dir[0], p[1] + tSeg * dir[1]];
      const dd = dist(hit, p);
      if (dd <= bestD && tSeg < 0.5) { best = hit; bestD = dd; }
    }
    return best ?? p;
  }) as Seg);
}

/** All segments cut at every crossing. */
function splitAtCrossings(segs: Seg[]): Seg[] {
  const cuts = segs.map(() => [0, 1] as number[]);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const [a, b] = segs[i]!, [c, d] = segs[j]!;
      const r = sub(b, a), s = sub(d, c);
      const denom = cross(r, s);
      if (Math.abs(denom) < 1e-12) continue;
      const t = cross(sub(c, a), s) / denom, u = cross(sub(c, a), r) / denom;
      if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) continue;
      cuts[i]!.push(Math.min(1, Math.max(0, t)));
      cuts[j]!.push(Math.min(1, Math.max(0, u)));
    }
  }
  const out: Seg[] = [];
  segs.forEach(([a, b], i) => {
    const ts = [...new Set(cuts[i]!.map((t) => Math.round(t * 1e9) / 1e9))].sort((x, y) => x - y);
    for (let k = 0; k + 1 < ts.length; k++) {
      const p: Pt = [a[0] + ts[k]! * (b[0] - a[0]), a[1] + ts[k]! * (b[1] - a[1])];
      const q: Pt = [a[0] + ts[k + 1]! * (b[0] - a[0]), a[1] + ts[k + 1]! * (b[1] - a[1])];
      if (dist(p, q) > 1e-9) out.push([p, q]);
    }
  });
  return out;
}

/** The faces of the planar graph the segments draw, as polygons, the outside one left out. */
function faces(segs: Seg[], snap: number): Pt[][] {
  const key = (p: Pt) => `${Math.round(p[0] / (snap / 2))},${Math.round(p[1] / (snap / 2))}`;
  const nodes = new Map<string, { p: Pt; out: number[] }>();
  const edges: Array<{ from: string; to: string }> = [];
  const nodeOf = (p: Pt) => { const k = key(p); if (!nodes.has(k)) nodes.set(k, { p, out: [] }); return k; };
  const seen = new Set<string>();
  for (const [a, b] of segs) {
    const ka = nodeOf(a), kb = nodeOf(b);
    if (ka === kb || seen.has(`${ka}|${kb}`)) continue;
    seen.add(`${ka}|${kb}`); seen.add(`${kb}|${ka}`);
    nodes.get(ka)!.out.push(edges.length); edges.push({ from: ka, to: kb });
    nodes.get(kb)!.out.push(edges.length); edges.push({ from: kb, to: ka });
  }
  const angle = (e: number) => { const a = nodes.get(edges[e]!.from)!.p, b = nodes.get(edges[e]!.to)!.p; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  for (const n of nodes.values()) n.out.sort((x, y) => angle(x) - angle(y));
  const twin = (e: number) => (e % 2 === 0 ? e + 1 : e - 1);
  const used = new Set<number>();
  const polys: Pt[][] = [];
  for (let e0 = 0; e0 < edges.length; e0++) {
    if (used.has(e0)) continue;
    const poly: Pt[] = [];
    let e = e0;
    for (let guard = 0; guard < edges.length + 1; guard++) {
      used.add(e);
      poly.push(nodes.get(edges[e]!.from)!.p);
      // Next edge: at the far node, the one clockwise just after the way back.
      const at = nodes.get(edges[e]!.to)!;
      const back = twin(e);
      const k = at.out.indexOf(back);
      e = at.out[(k - 1 + at.out.length) % at.out.length]!;
      if (e === e0) break;
    }
    polys.push(poly);
  }
  return polys;
}

/** Room outlines the walls enclose, counterclockwise in the sheet's own frame. */
export function roomsFromWalls(walls: ReadonlyArray<{ a: Pt; b: Pt }>, tol: RoomTolerances): Pt[][] {
  const segs = splitAtCrossings(meetEnds(bridgeGaps(walls.map((w) => [w.a, w.b] as Seg), tol.gap, tol.snap), tol.snap));
  const all = faces(segs, tol.snap);
  const sized = all.map((p) => ({ p, s: signedArea(p) }));
  const outsideSign = Math.sign(sized.reduce((m, f) => (Math.abs(f.s) > Math.abs(m.s) ? f : m), { p: [] as Pt[], s: 0 }).s);
  // The outside face of each connected piece runs the other way round from the rooms.
  return sized.filter((f) => Math.sign(f.s) === -outsideSign && Math.abs(f.s) >= tol.minArea).map((f) => (f.s < 0 ? [...f.p].reverse() : f.p)).filter((p) => area(p) >= tol.minArea);
}
