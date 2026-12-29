/**
 * iram-i.ts — the IRAM-IAS wide-flange series IPB, IPBl and IPBv (U 500-215-2/-3/-4), as tabulated
 * in the CIRSOC 301-EL / 302-EL profile tables.
 *
 * They are DIN 1025-2/-3/-4 adopted unchanged: every row of the three CIRSOC tables matches the
 * HEB, HEA or HEM of the same size. So the rows are those, under the Argentine designation, and the
 * one size the IPBv table adds is written out.
 *
 * Units: dimensions mm, area cm2, inertia cm4, mass kg/m.
 */

import type { ProfileFamily, SteelProfile } from './steel-profiles';

export const iramWideFlange = (rows: readonly SteelProfile[], family: ProfileFamily, designation: string): SteelProfile[] =>
  rows.map((p) => ({ ...p, family, name: p.name.replace(/^HE[ABM]/, designation) }));

export const IPBV_320_305: SteelProfile = {
  family: 'IPBV', name: 'IPBv 320/305', h: 320, b: 305, a: 225, iy: 40950, iz: 13740, weight: 177, tw: 16, tf: 29, r: 27,
};
