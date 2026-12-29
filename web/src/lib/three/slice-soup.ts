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

/** Triangles, three consecutive vertices each, cut where component `at` crosses each of the ascending `levels`. */
export function sliceTriangles(vertices: readonly number[][], at: number, levels: readonly number[]): number[][] {
  const out: number[][] = [];
  const emit = (poly: readonly number[][]) => {
    for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0]!, poly[k]!, poly[k + 1]!);
  };
  for (let i = 0; i + 2 < vertices.length; i += 3) {
    let rest: number[][] = [vertices[i]!, vertices[i + 1]!, vertices[i + 2]!];
    const lo = Math.min(rest[0]![at]!, rest[1]![at]!, rest[2]![at]!);
    const hi = Math.max(rest[0]![at]!, rest[1]![at]!, rest[2]![at]!);
    for (const level of levels) {
      if (level <= lo + EPS) continue;
      if (level >= hi - EPS) break;
      const { below, above } = splitPolygon(rest, at, level);
      emit(below);
      rest = above;
    }
    emit(rest);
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
