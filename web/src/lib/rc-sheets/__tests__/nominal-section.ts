/** Sections by strain compatibility and equilibrium alone, with no safety factor and none of the sheets' code: what no design strength may pass. */
export interface Layer { depth: number; area: number }

const STRAIN = 0.0035, ES = 200000;

/** Axial force (+ compression, kN) and moment about mid-depth (kN·m) with the neutral axis at `c`; b, h, depths in m, areas in m², MPa. */
function at(c: number, b: number, h: number, layers: readonly Layer[], fc: number, fy: number): { n: number; m: number } {
  const a = Math.min(h, 0.85 * c);
  let n = 0.85 * fc * a * b * 1000, m = n * (h / 2 - a / 2);
  for (const l of layers) {
    const s = Math.max(-fy, Math.min(fy, ES * STRAIN * (c - l.depth) / c));
    const f = (s - (l.depth < a ? 0.85 * fc : 0)) * l.area * 1000;
    n += f; m += f * (h / 2 - l.depth);
  }
  return { n, m };
}

/** The moment the section carries with an axial force `n`, kN·m; null when it cannot carry `n`. */
export function nominalMoment(b: number, h: number, layers: readonly Layer[], fc: number, fy: number, n = 0): number | null {
  let lo = 1e-6, hi = 50 * h;
  if (at(lo, b, h, layers, fc, fy).n > n || at(hi, b, h, layers, fc, fy).n < n) return null;
  for (let k = 0; k < 200; k++) { const mid = (lo + hi) / 2; if (at(mid, b, h, layers, fc, fy).n < n) lo = mid; else hi = mid; }
  return at(hi, b, h, layers, fc, fy).m;
}

export const barsArea = (count: number, diaMm: number): number => count * Math.PI * (diaMm / 2000) ** 2;
