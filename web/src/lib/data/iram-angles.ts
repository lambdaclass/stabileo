/**
 * iram-angles.ts — equal-leg angles per IRAM-IAS U 500-558, as tabulated in the CIRSOC 301-EL /
 * 302-EL profile tables, under the table's own designations.
 *
 * A designation rounds the leg to the millimetre (L 102x102x9.5 is the 4" angle, 101.6 mm);
 * `h`/`b` carry the real leg. `r` is the root radius and `r2` the toe radius, both as published
 * per size group.
 *
 * The table's L 29x29x3.2 is not here: its own dimensions give 1.73 cm² before the fillets, against
 * 1.65 cm² published, so its outline cannot be vouched for. The EN series covers that size.
 *
 * `iy` is integrated from the outline rather than transcribed: the table's inertia columns are about
 * the principal axes, while the rest of the catalogue uses the leg-parallel ones.
 *
 * Units: dimensions mm, area cm2, inertia cm4, mass kg/m.
 */

import type { SteelProfile } from './steel-profiles';

/** Equal-leg angles, IRAM-IAS series. */
export const IRAM_L: SteelProfile[] = [
  { family: 'L', name: 'L 16x16x3.2', h: 15.9, b: 15.9, a: 0.94, iy: 0.192529, iz: 0.192529, weight: 0.74, t: 3.2, r: 4, r2: 2 },
  { family: 'L', name: 'L 19x19x3.2', h: 19, b: 19, a: 1.13, iy: 0.346017, iz: 0.346017, weight: 0.89, t: 3.2, r: 4, r2: 2 },
  { family: 'L', name: 'L 22x22x3.2', h: 22.2, b: 22.2, a: 1.32, iy: 0.574097, iz: 0.574097, weight: 1.04, t: 3.2, r: 4, r2: 2 },
  { family: 'L', name: 'L 25x25x3.2', h: 25.4, b: 25.4, a: 1.51, iy: 0.885892, iz: 0.885892, weight: 1.19, t: 3.2, r: 4, r2: 2 },
  { family: 'L', name: 'L 25x25x4.8', h: 25.4, b: 25.4, a: 2.19, iy: 1.23, iz: 1.23, weight: 1.72, t: 4.8, r: 4, r2: 2 },
  { family: 'L', name: 'L 25x25x6.4', h: 25.4, b: 25.4, a: 2.81, iy: 1.52046, iz: 1.52046, weight: 2.2, t: 6.4, r: 4, r2: 2 },
  { family: 'L', name: 'L 32x32x3.2', h: 31.7, b: 31.7, a: 1.97, iy: 1.77313, iz: 1.77313, weight: 1.55, t: 3.2, r: 5, r2: 2.5 },
  { family: 'L', name: 'L 32x32x4.8', h: 31.7, b: 31.7, a: 2.87, iy: 2.50403, iz: 2.50403, weight: 2.25, t: 4.8, r: 5, r2: 2.5 },
  { family: 'L', name: 'L 32x32x6.4', h: 31.7, b: 31.7, a: 3.71, iy: 3.13786, iz: 3.13786, weight: 2.91, t: 6.4, r: 5, r2: 2.5 },
  { family: 'L', name: 'L 38x38x3.2', h: 38.1, b: 38.1, a: 2.37, iy: 3.13538, iz: 3.13538, weight: 1.86, t: 3.2, r: 6, r2: 3 },
  { family: 'L', name: 'L 38x38x4.8', h: 38.1, b: 38.1, a: 3.46, iy: 4.48483, iz: 4.48483, weight: 2.71, t: 4.8, r: 6, r2: 3 },
  { family: 'L', name: 'L 38x38x6.4', h: 38.1, b: 38.1, a: 4.49, iy: 5.67992, iz: 5.67992, weight: 3.53, t: 6.4, r: 6, r2: 3 },
  { family: 'L', name: 'L 45x45x3.2', h: 44.4, b: 44.4, a: 2.83, iy: 5.06444, iz: 5.06444, weight: 2.22, t: 3.2, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 45x45x4.8', h: 44.4, b: 44.4, a: 4.14, iy: 7.24884, iz: 7.24884, weight: 3.25, t: 4.8, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 45x45x6.4', h: 44.4, b: 44.4, a: 5.4, iy: 9.25634, iz: 9.25634, weight: 4.24, t: 6.4, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 51x51x3.2', h: 50.8, b: 50.8, a: 3.21, iy: 7.72817, iz: 7.72817, weight: 2.52, t: 3.2, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 51x51x4.8', h: 50.8, b: 50.8, a: 4.72, iy: 11.1201, iz: 11.1201, weight: 3.7, t: 4.8, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 51x51x6.4', h: 50.8, b: 50.8, a: 6.17, iy: 14.2672, iz: 14.2672, weight: 4.84, t: 6.4, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 51x51x7.9', h: 50.8, b: 50.8, a: 7.49, iy: 16.968, iz: 16.968, weight: 5.88, t: 7.9, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 51x51x9.5', h: 50.8, b: 50.8, a: 8.84, iy: 19.6118, iz: 19.6118, weight: 6.94, t: 9.5, r: 7, r2: 3.5 },
  { family: 'L', name: 'L 57x57x3.2', h: 57.1, b: 57.1, a: 3.61, iy: 11.1598, iz: 11.1598, weight: 2.84, t: 3.2, r: 8, r2: 4 },
  { family: 'L', name: 'L 57x57x4.8', h: 57.1, b: 57.1, a: 5.31, iy: 15.9653, iz: 15.9653, weight: 4.17, t: 4.8, r: 8, r2: 4 },
  { family: 'L', name: 'L 57x57x6.4', h: 57.1, b: 57.1, a: 6.96, iy: 20.597, iz: 20.597, weight: 5.46, t: 6.4, r: 8, r2: 4 },
  { family: 'L', name: 'L 64x64x4.8', h: 63.5, b: 63.5, a: 6, iy: 22.1401, iz: 22.1401, weight: 4.71, t: 4.8, r: 9, r2: 4.5 },
  { family: 'L', name: 'L 64x64x6.4', h: 63.5, b: 63.5, a: 7.87, iy: 28.6994, iz: 28.6994, weight: 6.18, t: 6.4, r: 9, r2: 4.5 },
  { family: 'L', name: 'L 64x64x7.9', h: 63.5, b: 63.5, a: 9.57, iy: 34.4216, iz: 34.4216, weight: 7.52, t: 7.9, r: 9, r2: 4.5 },
  { family: 'L', name: 'L 64x64x9.5', h: 63.5, b: 63.5, a: 11.34, iy: 40.1087, iz: 40.1087, weight: 8.91, t: 9.5, r: 9, r2: 4.5 },
  { family: 'L', name: 'L 76x76x6.4', h: 76.2, b: 76.2, a: 9.43, iy: 50.7926, iz: 50.7926, weight: 7.4, t: 6.4, r: 10, r2: 5 },
  { family: 'L', name: 'L 76x76x7.9', h: 76.2, b: 76.2, a: 11.49, iy: 61.2389, iz: 61.2389, weight: 9.02, t: 7.9, r: 10, r2: 5 },
  { family: 'L', name: 'L 76x76x9.5', h: 76.2, b: 76.2, a: 13.64, iy: 71.7349, iz: 71.7349, weight: 10.71, t: 9.5, r: 10, r2: 5 },
  { family: 'L', name: 'L 76x76x12.7', h: 76.2, b: 76.2, a: 17.8, iy: 90.9141, iz: 90.9141, weight: 13.97, t: 12.7, r: 10, r2: 5 },
  { family: 'L', name: 'L 89x89x6.4', h: 88.9, b: 88.9, a: 11.11, iy: 82.0265, iz: 82.0265, weight: 8.72, t: 6.4, r: 11, r2: 5.5 },
  { family: 'L', name: 'L 89x89x7.9', h: 88.9, b: 88.9, a: 13.57, iy: 99.2854, iz: 99.2854, weight: 10.65, t: 7.9, r: 11, r2: 5.5 },
  { family: 'L', name: 'L 89x89x9.5', h: 88.9, b: 88.9, a: 16.14, iy: 116.768, iz: 116.768, weight: 12.67, t: 9.5, r: 11, r2: 5.5 },
  { family: 'L', name: 'L 89x89x12.7', h: 88.9, b: 88.9, a: 21.12, iy: 149.089, iz: 149.089, weight: 16.58, t: 12.7, r: 11, r2: 5.5 },
  { family: 'L', name: 'L 102x102x6.4', h: 101.6, b: 101.6, a: 12.8, iy: 123.965, iz: 123.965, weight: 10.05, t: 6.4, r: 12, r2: 6 },
  { family: 'L', name: 'L 102x102x7.9', h: 101.6, b: 101.6, a: 15.65, iy: 150.51, iz: 150.51, weight: 12.28, t: 7.9, r: 12, r2: 6 },
  { family: 'L', name: 'L 102x102x9.5', h: 101.6, b: 101.6, a: 18.63, iy: 177.565, iz: 177.565, weight: 14.63, t: 9.5, r: 12, r2: 6 },
  { family: 'L', name: 'L 102x102x11.1', h: 101.6, b: 101.6, a: 21.57, iy: 203.389, iz: 203.389, weight: 16.93, t: 11.1, r: 12, r2: 6 },
  { family: 'L', name: 'L 102x102x12.7', h: 101.6, b: 101.6, a: 24.45, iy: 228.048, iz: 228.048, weight: 19.19, t: 12.7, r: 12, r2: 6 },
  { family: 'L', name: 'L 127x127x9.5', h: 127, b: 127, a: 23.44, iy: 355.844, iz: 355.844, weight: 18.4, t: 9.5, r: 14, r2: 7 },
  { family: 'L', name: 'L 127x127x11.1', h: 127, b: 127, a: 27.17, iy: 409.396, iz: 409.396, weight: 21.33, t: 11.1, r: 14, r2: 7 },
  { family: 'L', name: 'L 127x127x12.7', h: 127, b: 127, a: 30.86, iy: 460.983, iz: 460.983, weight: 24.22, t: 12.7, r: 14, r2: 7 },
  { family: 'L', name: 'L 152x152x9.5', h: 152.4, b: 152.4, a: 28.25, iy: 625.261, iz: 625.261, weight: 22.18, t: 9.5, r: 16, r2: 8 },
  { family: 'L', name: 'L 152x152x11.1', h: 152.4, b: 152.4, a: 32.79, iy: 721.601, iz: 721.601, weight: 25.74, t: 11.1, r: 16, r2: 8 },
  { family: 'L', name: 'L 152x152x12.7', h: 152.4, b: 152.4, a: 37.27, iy: 814.967, iz: 814.967, weight: 29.26, t: 12.7, r: 16, r2: 8 },
];

/** Names these angles were catalogued under before they took the table's designations. */
export const IRAM_L_FORMER_NAMES: ReadonlyMap<string, string> = new Map([
  ['L 15.9x15.9x3.2', 'L 16x16x3.2'],
  ['L 22.2x22.2x3.2', 'L 22x22x3.2'],
  ['L 25.4x25.4x3.2', 'L 25x25x3.2'],
  ['L 25.4x25.4x6.4', 'L 25x25x6.4'],
  ['L 31.7x31.7x3.2', 'L 32x32x3.2'],
  ['L 31.7x31.7x4.8', 'L 32x32x4.8'],
  ['L 38.1x38.1x3.2', 'L 38x38x3.2'],
  ['L 38.1x38.1x6.4', 'L 38x38x6.4'],
  ['L 44.4x44.4x3.2', 'L 45x45x3.2'],
  ['L 44.4x44.4x4.8', 'L 45x45x4.8'],
  ['L 50.8x50.8x7.9', 'L 51x51x7.9'],
  ['L 57.1x57.1x3.2', 'L 57x57x3.2'],
  ['L 57.1x57.1x4.8', 'L 57x57x4.8'],
  ['L 63.5x63.5x4.8', 'L 64x64x4.8'],
  ['L 63.5x63.5x9.5', 'L 64x64x9.5'],
  ['L 76.2x76.2x9.5', 'L 76x76x9.5'],
  ['L 88.9x88.9x9.5', 'L 89x89x9.5'],
  ['L 88.9x88.9x12.7', 'L 89x89x12.7'],
  ['L 101.6x101.6x7.9', 'L 102x102x7.9'],
  ['L 101.6x101.6x9.5', 'L 102x102x9.5'],
  ['L 101.6x101.6x11.1', 'L 102x102x11.1'],
  ['L 101.6x101.6x12.7', 'L 102x102x12.7'],
  ['L 152.4x152.4x11.1', 'L 152x152x11.1'],
  ['L 152.4x152.4x12.7', 'L 152x152x12.7'],
]);
