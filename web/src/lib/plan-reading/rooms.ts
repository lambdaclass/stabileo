import { area, dist, signedArea } from './geometry';
import type { Pt } from './types';

export interface RoomTolerances {
  snap: number;
  gap: number;
  minArea: number;
}

type Seg = [Pt, Pt];

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const cross = (a: Pt, b: Pt) => a[0] * b[1] - a[1] * b[0];
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];

function bridgeGaps(segs: Seg[], gap: number, snap: number): Seg[] {
  const lines = new Map<string, Array<{ u: Pt; o: Pt; lo: number; hi: number }>>();
  for (const [a, b] of segs) {
    const L = dist(a, b);
    if (L === 0) continue;
    let u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    if (u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && u[1] < 0)) u = [-u[0], -u[1]];
    const n: Pt = [-u[1], u[0]];
    const off = dot(n, a);
    const key = `${Math.round(Math.atan2(u[1], u[0]) * 180 / Math.PI)}|${Math.round(off / snap)}`;
    const ta = dot(u, a), tb = dot(u, b);
    const o: Pt = [n[0] * off, n[1] * off];
    (lines.get(key) ?? lines.set(key, []).get(key)!).push({ u, o, lo: Math.min(ta, tb), hi: Math.max(ta, tb) });
  }
  const out: Seg[] = [];
  for (const runs of lines.values()) {
    runs.sort((p, q) => p.lo - q.lo);
    let cur = { ...runs[0]! };
    const flush = () => out.push([[cur.o[0] + cur.lo * cur.u[0], cur.o[1] + cur.lo * cur.u[1]], [cur.o[0] + cur.hi * cur.u[0], cur.o[1] + cur.hi * cur.u[1]]]);
    for (const r of runs.slice(1)) {
      if (r.lo <= cur.hi + gap) cur.hi = Math.max(cur.hi, r.hi);
      else { flush(); cur = { ...r }; }
    }
    flush();
  }
  return out;
}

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

/**
 * Short pieces that tie each loose end to the wall it nearly touches, closing the slits a drawing
 * leaves at its T junctions (a wall stopping a few centimetres short of another, or on a stub of
 * its own): a room would leak through them into the next one.
 */
function tieLooseEnds(segs: Seg[], snap: number): Seg[] {
  const key = (p: Pt) => `${Math.round(p[0] / (snap / 2))},${Math.round(p[1] / (snap / 2))}`;
  const degree = new Map<string, number>();
  for (const [a, b] of segs) for (const p of [a, b]) degree.set(key(p), (degree.get(key(p)) ?? 0) + 1);
  const ties: Seg[] = [];
  segs.forEach((s, i) => {
    const own = new Set(s.map(key));
    for (const p of s) {
      if (degree.get(key(p)) !== 1) continue;
      let best: Pt | null = null, bestD = snap;
      segs.forEach(([c, d], j) => {
        if (j === i || own.has(key(c)) || own.has(key(d))) return;
        const e = sub(d, c), L2 = dot(e, e);
        if (L2 < 1e-12) return;
        const t = Math.min(1, Math.max(0, dot(sub(p, c), e) / L2));
        const q: Pt = [c[0] + t * e[0], c[1] + t * e[1]];
        const dd = dist(p, q);
        if (dd > 1e-9 && dd <= bestD) { best = q; bestD = dd; }
      });
      if (best) ties.push([p, best]);
    }
  });
  return ties;
}

export function roomsFromWalls(walls: ReadonlyArray<{ a: Pt; b: Pt }>, tol: RoomTolerances): Pt[][] {
  const met = splitAtCrossings(meetEnds(bridgeGaps(walls.map((w) => [w.a, w.b] as Seg), tol.gap, tol.snap), tol.snap));
  const segs = splitAtCrossings([...met, ...tieLooseEnds(met, tol.snap)]);
  const all = faces(segs, tol.snap);
  const sized = all.map((p) => ({ p, s: signedArea(p) }));
  const outsideSign = Math.sign(sized.reduce((m, f) => (Math.abs(f.s) > Math.abs(m.s) ? f : m), { p: [] as Pt[], s: 0 }).s);
  // The outside face of each connected piece runs the other way round from the rooms.
  return sized.filter((f) => Math.sign(f.s) === -outsideSign && Math.abs(f.s) >= tol.minArea).map((f) => (f.s < 0 ? [...f.p].reverse() : f.p)).filter((p) => area(p) >= tol.minArea);
}
