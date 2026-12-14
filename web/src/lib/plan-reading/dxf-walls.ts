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
