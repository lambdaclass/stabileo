import type { Pt } from './types';

export interface FaceSeg { a: Pt; b: Pt }
export interface FaceWall { a: Pt; b: Pt; thicknessM: number }

export interface FaceOptions { minGap: number; maxGap: number; angleTol: number; minPiece: number }
export const FACE_DEFAULTS: FaceOptions = { minGap: 0.05, maxGap: 0.5, angleTol: 0.035, minPiece: 0.05 };

type Span = [number, number];

interface Frame { a: Pt; u: Pt; n: Pt; len: number; angle: number }

const frameOf = (s: FaceSeg): Frame => {
  const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1];
  const len = Math.hypot(dx, dy);
  const u: Pt = len > 0 ? [dx / len, dy / len] : [1, 0];
  let angle = Math.atan2(u[1], u[0]);
  if (angle < 0) angle += Math.PI;
  if (angle >= Math.PI) angle -= Math.PI;
  return { a: s.a, u, n: [-u[1], u[0]], len, angle };
};

const along = (f: Frame, p: Pt) => (p[0] - f.a[0]) * f.u[0] + (p[1] - f.a[1]) * f.u[1];
const across = (f: Frame, p: Pt) => (p[0] - f.a[0]) * f.n[0] + (p[1] - f.a[1]) * f.n[1];
const at = (f: Frame, t: number, o = 0): Pt => [f.a[0] + f.u[0] * t + f.n[0] * o, f.a[1] + f.u[1] * t + f.n[1] * o];

function minus(span: Span, covered: readonly Span[]): Span[] {
  let out: Span[] = [span];
  for (const [c0, c1] of covered) {
    out = out.flatMap(([s0, s1]) => (c1 <= s0 || c0 >= s1 ? [[s0, s1] as Span] : [...(c0 > s0 ? [[s0, c0] as Span] : []), ...(c1 < s1 ? [[c1, s1] as Span] : [])]));
  }
  return out;
}

/**
 * Walls drawn by their two faces, as centrelines: each stretch of a face is paired with the nearest
 * parallel face across a wall's thickness, however many pieces either face is cut into (at every
 * junction, door and window), nearest pairs first. What no face stands opposite is left over.
 */
export function wallsFromFaces(segs: readonly FaceSeg[], o: FaceOptions = FACE_DEFAULTS): { walls: FaceWall[]; leftover: FaceSeg[]; pairedShare: number } {
  const fr = segs.map(frameOf);
  const order = fr.map((_, k) => k).filter((k) => fr[k]!.len > 0 && Number.isFinite(fr[k]!.len)).sort((x, y) => fr[x]!.angle - fr[y]!.angle);
  const cands: Array<{ i: number; j: number; gap: number; off: number; t0: number; t1: number }> = [];
  const near = (x: number, y: number) => { const d = Math.abs(fr[x]!.angle - fr[y]!.angle); return Math.min(d, Math.PI - d) <= o.angleTol; };
  for (let p = 0; p < order.length; p++) {
    const i = order[p]!, fi = fr[i]!;
    const others: number[] = [];
    for (let q = p + 1; q < order.length && fr[order[q]!]!.angle - fi.angle <= o.angleTol; q++) others.push(order[q]!);
    if (fi.angle < o.angleTol) for (let q = order.length - 1; q > p && Math.PI - fr[order[q]!]!.angle + fi.angle <= o.angleTol; q--) others.push(order[q]!);
    for (const j of others) {
      if (!near(i, j)) continue;
      const s = segs[j]!;
      const oa = across(fi, s.a), ob = across(fi, s.b);
      const gap = Math.abs((oa + ob) / 2);
      if (gap < o.minGap || gap > o.maxGap || Math.abs(oa - ob) > o.minGap) continue;
      const ta = along(fi, s.a), tb = along(fi, s.b);
      const t0 = Math.max(0, Math.min(ta, tb)), t1 = Math.min(fi.len, Math.max(ta, tb));
      if (t1 - t0 < o.minPiece) continue;
      cands.push({ i, j, gap, off: (oa + ob) / 2, t0, t1 });
    }
  }
  cands.sort((x, y) => x.gap - y.gap);
  const covered: Span[][] = segs.map(() => []);
  const walls: FaceWall[] = [];
  for (const c of cands) {
    const fi = fr[c.i]!, fj = fr[c.j]!;
    for (const [s0, s1] of minus([c.t0, c.t1], covered[c.i]!)) {
      const u0 = along(fj, at(fi, s0, c.off)), u1 = along(fj, at(fi, s1, c.off));
      for (const [v0, v1] of minus([Math.min(u0, u1), Math.max(u0, u1)], covered[c.j]!)) {
        const w0 = along(fi, at(fj, v0)), w1 = along(fi, at(fj, v1));
        const [a, b] = [Math.min(w0, w1), Math.max(w0, w1)];
        if (b - a < o.minPiece) continue;
        walls.push({ a: at(fi, a, c.off / 2), b: at(fi, b, c.off / 2), thicknessM: c.gap });
        covered[c.i]!.push([a, b]);
        covered[c.j]!.push([v0, v1]);
      }
    }
  }
  const leftover: FaceSeg[] = [];
  let total = 0, pairedLen = 0;
  fr.forEach((f, k) => {
    if (!(f.len > 0) || !Number.isFinite(f.len)) return;
    total += f.len;
    const free = minus([0, f.len], covered[k]!);
    pairedLen += f.len - free.reduce((s, [a, b]) => s + b - a, 0);
    for (const [a, b] of free) if (b - a >= o.minPiece) leftover.push({ a: at(f, a), b: at(f, b) });
  });
  return { walls, leftover, pairedShare: total > 0 ? pairedLen / total : 0 };
}

export interface GapOpening { a: Pt; b: Pt; kind: 'door' | 'window'; certainty: 'read' | 'inferred' | 'uncertain' }

const OPENING_MIN_M = 0.5;
const OPENING_MAX_M = 3.5;
const LINE_TOL_M = 0.05;
const ARC_FIT_M = 0.25;
const EDGE_M = 0.6;
const SWING_TOL_DEG = 25;

const segDist = (p: Pt, a: Pt, b: Pt): number => {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/**
 * The openings a drawing leaves as gaps in a wall line, whatever layer their symbol is on: between
 * two pieces of one wall, a door where a swing arc of the gap's width starts at one side, a window on
 * the outline of the building, and an opening of unknown kind, to check, inside it.
 */
export function gapOpenings(walls: ReadonlyArray<{ a: Pt; b: Pt }>, arcs: ReadonlyArray<{ c: Pt; r: number; sweepDeg: number }>): GapOpening[] {
  const lines = new Map<string, Array<{ u: Pt; o: number; lo: number; hi: number }>>();
  for (const w of walls) {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (L < 1e-6) continue;
    let u: Pt = [(w.b[0] - w.a[0]) / L, (w.b[1] - w.a[1]) / L];
    if (u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && u[1] < 0)) u = [-u[0], -u[1]];
    const o = -u[1] * w.a[0] + u[0] * w.a[1];
    const key = `${Math.round((Math.atan2(u[1], u[0]) * 180) / Math.PI)}|${Math.round(o / LINE_TOL_M)}`;
    const ta = u[0] * w.a[0] + u[1] * w.a[1], tb = u[0] * w.b[0] + u[1] * w.b[1];
    (lines.get(key) ?? lines.set(key, []).get(key)!).push({ u, o, lo: Math.min(ta, tb), hi: Math.max(ta, tb) });
  }
  const whole: Array<{ a: Pt; b: Pt }> = [];
  for (const runs of lines.values()) {
    runs.sort((p, q) => p.lo - q.lo);
    let cur = { ...runs[0]! };
    const push = () => whole.push({ a: [cur.u[0] * cur.lo - cur.u[1] * cur.o, cur.u[1] * cur.lo + cur.u[0] * cur.o], b: [cur.u[0] * cur.hi - cur.u[1] * cur.o, cur.u[1] * cur.hi + cur.u[0] * cur.o] });
    for (const r of runs.slice(1)) {
      if (r.lo - cur.hi <= OPENING_MAX_M) cur.hi = Math.max(cur.hi, r.hi);
      else { push(); cur = { ...r }; }
    }
    push();
  }
  const hits = (from: Pt, dir: Pt) => whole.some((w) => {
    const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1];
    const den = dir[0] * ey - dir[1] * ex;
    if (Math.abs(den) < 1e-9) return false;
    const qx = w.a[0] - from[0], qy = w.a[1] - from[1];
    const t = (qx * ey - qy * ex) / den, u = (qx * dir[1] - qy * dir[0]) / den;
    return t > EDGE_M && u >= 0 && u <= 1;
  });
  const out: GapOpening[] = [];
  for (const runs of lines.values()) {
    runs.sort((p, q) => p.lo - q.lo);
    let reach = runs[0]!;
    for (const r of runs.slice(1)) {
      const gap = r.lo - reach.hi;
      if (gap >= OPENING_MIN_M && gap <= OPENING_MAX_M) {
        const at = (t: number): Pt => [r.u[0] * t - r.u[1] * r.o, r.u[1] * t + r.u[0] * r.o];
        const a = at(reach.hi), b = at(r.lo);
        const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const crossed = walls.some((w) => segDist(mid, w.a, w.b) < gap / 2 - 1e-6);
        if (!crossed) {
          const swing = arcs.some((c) => Math.abs(c.r - gap) <= ARC_FIT_M && Math.abs(c.sweepDeg - 90) <= SWING_TOL_DEG && Math.min(Math.hypot(c.c[0] - a[0], c.c[1] - a[1]), Math.hypot(c.c[0] - b[0], c.c[1] - b[1])) <= ARC_FIT_M);
          const n: Pt = [-r.u[1], r.u[0]];
          const facade = !hits(mid, n) || !hits(mid, [-n[0], -n[1]]);
          out.push(swing ? { a, b, kind: 'door', certainty: 'read' } : facade ? { a, b, kind: 'window', certainty: 'inferred' } : { a, b, kind: 'door', certainty: 'uncertain' });
        }
      }
      if (r.hi > reach.hi) reach = r;
    }
  }
  return out;
}
