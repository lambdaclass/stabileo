import { sizeEffectFactor, sqrtFcCapped } from '../engine/detailing/punching-shear';
import type { FootingShear } from './footing-design';

type Point = readonly [number, number];

/** Pile positions are rounded to the millimetre, which can take a pair of them 2 mm past the spacing they were laid out at. */
export const ROUNDING = 2e-3;

/**
 * The widest distance the piles of a cap leave between them, m: the longest link of the shortest set of
 * links that joins them all, so two rows set apart are as far as the rows are, however close the piles
 * of each. Infinite for a single pile.
 */
export function widestGap(piles: readonly Point[]): number {
  if (piles.length < 2) return Infinity;
  const reach = piles.map((p) => Math.hypot(p[0] - piles[0]![0], p[1] - piles[0]![1])), apart = new Set(piles.keys());
  apart.delete(0);
  let widest = 0;
  while (apart.size) {
    const next = [...apart].reduce((a, b) => (reach[b]! < reach[a]! ? b : a));
    widest = Math.max(widest, reach[next]!);
    apart.delete(next);
    for (const k of apart) reach[k] = Math.min(reach[k]!, Math.hypot(piles[k]![0] - piles[next]![0], piles[k]![1] - piles[next]![1]));
  }
  return widest;
}

export interface CapShear extends FootingShear {
  /** λs of the two-way strength on an effective depth, m. */
  size: (d: number) => number;
  sizeClause: string;
}

/**
 * The shear strengths of a cap on these piles. CIRSOC 201-2025 §13.4.6.8 takes 0,17·√f'c one way and
 * λs = 1 two ways where its piles are at most four diameters apart. Elsewhere, and under ACI 318-19,
 * whose §13.2.6.2 names shallow foundations only, the size effect of §22.5.5.1.3 counts in both.
 */
export function capShear(code: FootingShear, piles: readonly Point[], diameter: number): CapShear {
  const near = code.nearPiles;
  if (near && widestGap(piles) <= near.diameters * diameter + ROUNDING) return { ...code, oneWayClause: `${near.clause}(a)`, size: () => 1, sizeClause: `${near.clause}(b)` };
  return {
    ...code, oneWayVc: (fc, rho, d) => Math.min(0.66 * sizeEffectFactor(d) * Math.cbrt(Math.max(rho, 0)), 0.42) * sqrtFcCapped(fc),
    oneWayClause: '§22.5.5.1(c), §22.5.5.1.3', oneWayFormula: "Vc = 0,66·λs·λ·ρw^(1/3)·√f'c·bw·d", size: sizeEffectFactor, sizeClause: '§22.5.5.1.3',
  };
}
