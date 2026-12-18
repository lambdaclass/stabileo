/**
 * iram-tees.ts — rolled T sections per IRAM-IAS U 500-561, as tabulated in the CIRSOC 301-EL /
 * 302-EL profile tables.
 *
 * The table publishes three radii per profile: `r` at the web-to-flange root (equal to the
 * thickness throughout), `r1` at the flange tips and `r2` at the stem tip. `r` and `r2` here are
 * the root and the flange-tip radius; the stem tip is drawn square.
 *
 * `iy`/`iz` are integrated from the outline rather than transcribed, for the same reason as the
 * angles: the table's inertia columns are about the principal axes.
 *
 * Units: dimensions mm, area cm2, inertia cm4, mass kg/m.
 */

import type { SteelProfile } from './steel-profiles';

/** Rolled T sections. */
export const IRAM_T: SteelProfile[] = [
{ family: 'T', name: 'T 19x19x3.2', h: 19, b: 19, a: 1.14, iy: 0.36048, iz: 0.1816, weight: 0.89, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 },
  { family: 'T', name: 'T 22x22x3.2', h: 22, b: 22, a: 1.33, iy: 0.57775, iz: 0.28058, weight: 1.04, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 },
  { family: 'T', name: 'T 25x25x3.2', h: 25, b: 25, a: 1.52, iy: 0.86884, iz: 0.41081, weight: 1.19, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 },
  { family: 'T', name: 'T 25x25x4.8', h: 25, b: 25, a: 2.22, iy: 1.192, iz: 0.61798, weight: 1.74, tw: 4.8, tf: 4.8, r: 4.8, r2: 2.5 },
  { family: 'T', name: 'T 29x29x3.2', h: 29, b: 29, a: 1.77, iy: 1.3905, iz: 0.64051, weight: 1.39, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 },
  { family: 'T', name: 'T 32x32x3.2', h: 32, b: 32, a: 1.96, iy: 1.8958, iz: 0.86044, weight: 1.54, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 },
  { family: 'T', name: 'T 32x32x4.8', h: 32, b: 32, a: 2.89, iy: 2.6484, iz: 1.2844, weight: 2.27, tw: 4.8, tf: 4.8, r: 4.8, r2: 2.5 },
  { family: 'T', name: 'T 38x38x3.2', h: 38, b: 38, a: 2.34, iy: 3.2468, iz: 1.4415, weight: 1.84, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 },
  { family: 'T', name: 'T 38x38x4.8', h: 38, b: 38, a: 3.46, iy: 4.5851, iz: 2.1467, weight: 2.72, tw: 4.8, tf: 4.8, r: 4.8, r2: 2.5 },
  { family: 'T', name: 'T 38x38x6.4', h: 38, b: 38, a: 4.55, iy: 5.7677, iz: 2.9057, weight: 3.57, tw: 6.4, tf: 6.4, r: 6.4, r2: 3 },
  { family: 'T', name: 'T 45x45x4.8', h: 45, b: 45, a: 4.13, iy: 7.8296, iz: 3.5653, weight: 3.24, tw: 4.8, tf: 4.8, r: 4.8, r2: 2.5 },
  { family: 'T', name: 'T 51x51x4.8', h: 51, b: 51, a: 4.7, iy: 11.603, iz: 5.194, weight: 3.69, tw: 4.8, tf: 4.8, r: 4.8, r2: 2.5 },
  { family: 'T', name: 'T 51x51x6.4', h: 51, b: 51, a: 6.2, iy: 14.805, iz: 6.9736, weight: 4.87, tw: 6.4, tf: 6.4, r: 6.4, r2: 3 },
];
