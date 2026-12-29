import { PROFILE_FAMILIES, type ProfileFamily, type SteelProfile } from '../../../../lib/data/steel-profiles';
import type { CatalogFile, CatalogRow } from './catalog';

const row = (p: SteelProfile, ...web: [number?]): CatalogRow => [p.name, p.h, p.b, p.t ?? p.tf ?? 0, p.a, p.iy, p.weight, ...web];

function tubes(family: ProfileFamily, square: boolean): CatalogRow[] {
  const usual = PROFILE_FAMILIES[family].filter(p => p.h >= 30 && p.h <= 330 && (p.t ?? 0) >= 2 && (!square || p.h === p.b));
  const sorted = [...usual].sort((a, b) => a.a - b.a || b.iy - a.iy);
  return sorted.filter((p, k) => !sorted.some((q, j) => j !== k && q.a <= p.a && q.iy >= p.iy && (q.a < p.a || q.iy > p.iy || j < k))).map(p => row(p));
}

function beams(family: ProfileFamily, accept: (p: SteelProfile) => boolean): CatalogRow[] {
  const sorted = PROFILE_FAMILIES[family].filter(accept).sort((a, b) => a.a - b.a);
  return sorted.filter((p, k) => !sorted.some((q, j) => j < k && q.iy / q.h >= p.iy / p.h)).map(p => row(p, p.tw ?? 0));
}

export function buildCatalog(): CatalogFile {
  const rolled = beams('IPE', p => /^IPE \d+$/.test(p.name));
  return {
    cirsoc301: { round: tubes('CHS', false), square: tubes('SHS', true), beam: rolled },
    aisc360: { round: tubes('AISCHSSR', false), square: tubes('AISCHSS', true), beam: beams('AISCW', p => p.h <= 620 && p.weight <= 240) },
    ec3: { round: tubes('CFCHS', false), square: tubes('CFSHS', true), beam: rolled },
  };
}
