/** The parabola-rectangle of the concrete: σ = peak·(1 − (1 − ε/ec2)^n) up to ec2, then the peak; with n = 1, the two-line diagram. */
export interface ConcreteLaw { peak: number; ec2: number; n: number }

export function lawStress(l: ConcreteLaw, eps: number): number {
  if (eps <= 0) return 0;
  if (eps >= l.ec2) return l.peak;
  const r = 1 - eps / l.ec2;
  return l.peak * (1 - (l.n === 2 ? r * r : l.n === 1 ? r : r ** l.n));
}

/** Gauss–Legendre on (0, 1). Three points are exact for a square parabola over a chord that varies linearly; other exponents take five. */
const G3 = [[0.1127016653792583, 5 / 18], [0.5, 4 / 9], [0.8872983346207417, 5 / 18]] as const;
const G5 = [[0.04691007703066802, 0.11846344252809454], [0.23076534494715845, 0.23931433524968324], [0.5, 0.28444444444444444], [0.7692346550528415, 0.23931433524968324], [0.953089922969332, 0.11846344252809454]] as const;

const cuts = new Float64Array(5);
const out = { n: 0, mx: 0, my: 0 };

/**
 * The concrete of a b × h rectangle compressed towards (nx, ny), a unit vector, with strain `top` at the extreme corner
 * and none at a depth c: N, Mx = ΣF·y, My = ΣF·x in the units of peak·m² and peak·m³. The returned object is reused by the next call.
 */
export function rectConcrete(b: number, h: number, nx: number, ny: number, c: number, top: number, l: ConcreteLaw): { readonly n: number; readonly mx: number; readonly my: number } {
  const pb = b * Math.abs(nx), ph = h * Math.abs(ny), smax = (pb + ph) / 2;
  const end = Math.min(c, pb + ph), flat = c * Math.max(0, 1 - l.ec2 / top);
  cuts[0] = 0; cuts[1] = Math.min(pb, ph, end); cuts[2] = Math.min(Math.max(pb, ph), end); cuts[3] = Math.min(flat, end); cuts[4] = end;
  cuts.sort();
  const rule = l.n === 1 || l.n === 2 ? G3 : G5;
  out.n = 0; out.mx = 0; out.my = 0;
  for (let i = 0; i < 4; i++) {
    const u0 = cuts[i]!, du = cuts[i + 1]! - u0;
    if (du < 1e-14) continue;
    for (const [at, weight] of rule) {
      const u = u0 + at * du, s = smax - u;
      let lo = -Infinity, hi = Infinity;
      if (Math.abs(ny) > 1e-12) { const p = (s * nx - b / 2) / ny, q = (s * nx + b / 2) / ny; lo = Math.min(p, q); hi = Math.max(p, q); }
      if (Math.abs(nx) > 1e-12) { const p = (-h / 2 - s * ny) / nx, q = (h / 2 - s * ny) / nx; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
      if (hi <= lo) continue;
      const f = lawStress(l, top * (c - u) / c) * (hi - lo) * weight * du, mid = (lo + hi) / 2;
      out.n += f; out.mx += f * (s * ny + mid * nx); out.my += f * (s * nx - mid * ny);
    }
  }
  return out;
}
