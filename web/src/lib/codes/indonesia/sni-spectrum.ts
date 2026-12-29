import { DEFAULT_SITE_FA_MIN, S1_COLUMNS, SS_COLUMNS, along, spectrum716, type SiteClass716, type SiteTable, type Spectrum716 } from '../asce7-16/spectrum';

/** SNI 1726:2019 Tabel 6: unlike ASCE 7-16, class SE has a value in every column. */
export const FA: SiteTable = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  B: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9],
  C: [1.3, 1.3, 1.2, 1.2, 1.2, 1.2],
  D: [1.6, 1.4, 1.2, 1.1, 1.0, 1.0],
  E: [2.4, 1.7, 1.3, 1.1, 0.9, 0.8],
  F: [null, null, null, null, null, null],
};
/** Tabel 7. */
export const FV: SiteTable = {
  A: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  B: [0.8, 0.8, 0.8, 0.8, 0.8, 0.8],
  C: [1.5, 1.5, 1.5, 1.5, 1.5, 1.4],
  D: [2.4, 2.2, 2.0, 1.9, 1.8, 1.7],
  E: [4.2, 3.3, 2.8, 2.4, 2.2, 2.0],
  F: [null, null, null, null, null, null],
};

export interface IdSite { siteClass?: SiteClass716; rockMeasured?: boolean }

/** 6.1.3 and 6.2: SB takes 1.0 for both coefficients until its velocity is measured; SE taken by default keeps Fa ≥ 1.2; SF needs the site response. */
export function idSpectrum(ss: number, s1: number, site: IdSite): Spectrum716 | 'siteResponse' {
  const c = site.siteClass ?? 'E';
  if (c === 'B' && !site.rockMeasured) return spectrum716(ss, s1, 1, 1);
  const fa = along(SS_COLUMNS, FA[c], ss), fv = along(S1_COLUMNS, FV[c], s1);
  if (fa === null || fv === null) return 'siteResponse';
  return spectrum716(ss, s1, site.siteClass === undefined ? Math.max(fa, DEFAULT_SITE_FA_MIN) : fa, fv);
}
