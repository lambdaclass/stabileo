import { extentOf, polygonOf, wallsOfBar, type FabBar, type Plate } from './fab';
import type { SteelJoint } from './types';

/** Steel, kN/m³, where the material states none. */
const STEEL = 78.5;
const plateVolume = (p: Plate): number => (polygonOf(p) - p.bores.reduce((t, b) => t + (Math.PI * b.d ** 2) / 4, 0)) * p.t;

/** The length a bar is cut at, from tip to tip, m. */
export function cutLength(b: FabBar): number {
  const walls = wallsOfBar(b);
  if (!walls.length) { const [s0, s1] = extentOf(b); return s1 - s0; }
  const xs = walls.flatMap((w) => w.outline.map((q) => q[0]));
  return Math.max(...xs) - Math.min(...xs);
}
/** What a bar weighs as it is cut, kN. */
export function barWeight(b: FabBar, rho = STEEL): number {
  const walls = wallsOfBar(b), [s0, s1] = extentOf(b), flat = b.profile.walls.reduce((t, w) => t + w.w * w.t, 0);
  return (walls.length ? walls.reduce((t, w) => t + plateVolume(w), 0) * (b.profile === b.end && flat > 0 ? b.profile.area / flat : 1) : (s1 - s0) * b.profile.area) * rho;
}
export const partsWeight = (j: SteelJoint, rho = STEEL): number => j.parts.filter((p) => p.kind !== 'grout').reduce((t, p) => t + plateVolume(p), 0) * rho;
/** The bolts of a joint by diameter, mm. */
export function boltsOf(j: SteelJoint): Array<{ d: number; n: number }> { const by = new Map<number, number>(); for (const b of j.bolts) { const d = Math.round(b.d * 1000); by.set(d, (by.get(d) ?? 0) + 1); } return [...by].map(([d, n]) => ({ d, n })); }
/** The plates of a joint that are alike, with their size. */
export function platesOf(j: SteelJoint): Array<{ kind: string; w: number; h: number; t: number; n: number }> {
  const by = new Map<string, { kind: string; w: number; h: number; t: number; n: number }>();
  for (const p of j.parts) {
    const xs = p.outline.map((q) => q[0]), ys = p.outline.map((q) => q[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), key = [p.kind, w.toFixed(3), h.toFixed(3), p.t.toFixed(4)].join();
    const had = by.get(key); if (had) had.n++; else by.set(key, { kind: p.kind, w, h, t: p.t, n: 1 });
  }
  return [...by.values()];
}
