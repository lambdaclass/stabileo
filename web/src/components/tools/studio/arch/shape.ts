import type { CurveId } from './state';

/** The parameter a of z = a(cosh(L/2a) − cosh((x − L/2)/a)) whose rise is `rise`. */
export function catenaryParameter(span: number, rise: number): number {
  const riseOf = (a: number) => a * (Math.cosh(span / (2 * a)) - 1);
  let low = span / 1000, high = span * span / rise;
  for (let k = 0; k < 200; k++) {
    const a = (low + high) / 2;
    if (riseOf(a) > rise) low = a; else high = a;
  }
  return (low + high) / 2;
}

/** The height of the arch's axis over its springings, at x from the left one. */
export function axis(curve: CurveId, span: number, rise: number): (x: number) => number {
  const half = span / 2;
  if (curve === 'parabola') return x => 4 * rise * x * (span - x) / (span * span);
  if (curve === 'circle') {
    const r = (half * half + rise * rise) / (2 * rise);
    return x => Math.sqrt(Math.max(0, r * r - (x - half) ** 2)) - (r - rise);
  }
  const a = catenaryParameter(span, rise);
  return x => a * (Math.cosh(half / a) - Math.cosh((x - half) / a));
}
