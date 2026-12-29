type Split = { below: number[][]; above: number[][] };

const EPS = 1e-7;

function mix(a: readonly number[], b: readonly number[], t: number): number[] {
  return a.map((v, i) => v + (b[i]! - v) * t);
}

function splitPolygon(poly: readonly number[][], at: number, level: number): Split {
  const below: number[][] = [], above: number[][] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
    const da = a[at]! - level, db = b[at]! - level;
    if (da <= EPS) below.push(a);
    if (da >= -EPS) above.push(a);
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) {
      // Always from below: the triangle across this edge walks it the other way and has to land on the same number.
      const p = da < 0 ? mix(a, b, da / (da - db)) : mix(b, a, db / (db - da));
      below.push(p);
      above.push(p);
    }
  }
  return { below, above };
}

/** Whether three points of the same flat piece are on one line. */
function inLine(a: readonly number[], b: readonly number[], c: readonly number[]): boolean {
  let uu = 0, vv = 0, uv = 0;
  for (let i = 0; i < a.length; i++) { const u = b[i]! - a[i]!, v = c[i]! - a[i]!; uu += u * u; vv += v * v; uv += u * v; }
  return uu * vv - uv * uv <= 1e-12 * uu * vv;
}

/** A convex polygon as triangles, none of them three points of one side: bent, such a triangle stands on edge and is lit from behind. */
function triangulate(poly: readonly number[][], out: number[][]): void {
  const n = poly.length, at = (i: number) => poly[i % n]!;
  for (let s = 0; s < n; s++) {
    let whole = true;
    for (let k = 1; whole && k + 1 < n; k++) whole = !inLine(at(s), at(s + k), at(s + k + 1));
    if (!whole) continue;
    for (let k = 1; k + 1 < n; k++) out.push(at(s), at(s + k), at(s + k + 1));
    return;
  }
  if (n < 4) return;
  const middle = poly[0]!.map((_, i) => poly.reduce((sum, p) => sum + p[i]!, 0) / n);
  for (let k = 0; k < n; k++) if (!inLine(middle, at(k), at(k + 1))) out.push(middle, at(k), at(k + 1));
}

export interface Cuts { at: number; levels: readonly number[] }

/** Triangles, three consecutive vertices each, cut where a component of theirs crosses each of its ascending levels, for every one of `cuts`. */
export function sliceTriangles(vertices: readonly number[][], ...cuts: readonly Cuts[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i + 2 < vertices.length; i += 3) {
    let pieces: number[][][] = [[vertices[i]!, vertices[i + 1]!, vertices[i + 2]!]];
    for (const { at, levels } of cuts) {
      const next: number[][][] = [];
      for (let rest of pieces) {
        let lo = Infinity, hi = -Infinity;
        for (const v of rest) { lo = Math.min(lo, v[at]!); hi = Math.max(hi, v[at]!); }
        for (const level of levels) {
          if (level <= lo + EPS) continue;
          if (level >= hi - EPS) break;
          const { below, above } = splitPolygon(rest, at, level);
          next.push(below);
          rest = above;
        }
        next.push(rest);
      }
      pieces = next;
    }
    for (const p of pieces) triangulate(p, out);
  }
  return out;
}

/** Line segments, two consecutive vertices each, cut the same way. */
export function sliceSegments(vertices: readonly number[][], at: number, levels: readonly number[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i + 1 < vertices.length; i += 2) {
    const a = vertices[i]!, b = vertices[i + 1]!, d = b[at]! - a[at]!;
    const cuts = levels.map((l) => (Math.abs(d) < EPS ? -1 : (l - a[at]!) / d)).filter((t) => t > EPS && t < 1 - EPS).sort((x, y) => x - y);
    let from = a;
    for (const t of cuts) { const p = mix(a, b, t); out.push(from, p); from = p; }
    out.push(from, b);
  }
  return out;
}

/** The levels that cut 0…1 into `pieces` equal parts. */
export const evenLevels = (pieces: number): number[] => Array.from({ length: Math.max(0, pieces - 1) }, (_, i) => (i + 1) / pieces);
