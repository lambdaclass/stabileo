// Shared formatting helpers for stress analysis components
import { toFine, toQ } from '../../lib/store/display-units.svelte';
import { toDisplay, type Quantity } from '../../lib/utils/units';

/** Compact number formatting for MPa values */
export function fmt(v: number, decimals = 1): string {
  if (Math.abs(v) < 0.01) return '0';
  if (Math.abs(v) >= 1000) return v.toFixed(0);
  if (Math.abs(v) >= 100) return v.toFixed(decimals);
  if (Math.abs(v) >= 1) return v.toFixed(decimals + 1);
  return v.toPrecision(3);
}

/** `shown` as `fmt` writes it. `asSI` is the same value in the SI system, where what counts as nothing is decided: 5 kN is not «0» for being 0.005 MN. */
export function fmtShown(shown: number, asSI: number, decimals = 1): string {
  if (Math.abs(asSI) < 0.01) return '0';
  return Math.abs(shown) < 0.01 ? String(Number(shown.toPrecision(3))) : fmt(shown, decimals);
}

/** A value of the model in the project's units, no unit. */
export const fmtAs = (v: number, q: Quantity, decimals = 1): string => fmtShown(toQ(v, q), toDisplay(v, q, 'SI'), decimals);

/** A stress given in MPa. */
export const fmtS = (mpa: number, decimals = 1): string => fmtAs(mpa, 'stress', decimals);

/** A coordinate on the section, given in metres, in millimetres or inches. */
export const fmtPoint = (m: number, decimals = 1): string => fmtShown(toFine(m), m * 1000, decimals);

/** Point-in-convex-polygon test (for central core boundary check) */
export function isPointInConvexPolygon(
  pz: number, py: number,
  vertices: Array<{ ez: number; ey: number }>,
): boolean {
  const n = vertices.length;
  if (n < 3) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const v1 = vertices[i];
    const v2 = vertices[(i + 1) % n];
    const cross = (v2.ez - v1.ez) * (py - v1.ey) - (v2.ey - v1.ey) * (pz - v1.ez);
    if (Math.abs(cross) < 1e-15) continue; // on the edge
    if (sign === 0) sign = cross > 0 ? 1 : -1;
    else if ((cross > 0 ? 1 : -1) !== sign) return false;
  }
  return true;
}

/** Stress color: blue = compression (negative), red = tension (positive) */
export function stressColor(sigma: number, maxAbs: number): string {
  if (maxAbs < 1e-6) return '#666';
  const ratio = sigma / maxAbs;
  if (ratio > 0) {
    const r = Math.min(255, Math.round(80 + 175 * ratio));
    return `rgb(${r}, 60, 60)`;
  } else {
    const b = Math.min(255, Math.round(80 + 175 * Math.abs(ratio)));
    return `rgb(60, 60, ${b})`;
  }
}
