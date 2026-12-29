import type { SeismicEdition, Soil, Zone } from './inputs';

/** Clauses as the edition numbers them; the 2018 numbers are those of the IISEE translation, whose tables match El Peruano's. */
export const E030_CLAUSES: Readonly<Record<SeismicEdition, Readonly<Record<string, string>>>> = {
  '2026': {
    tZone: '1', tSoil: '4', tPeriod: '5', tUse: '7', tCategory: '9', tSystem: '10', tIa: '11', tIp: '12', tRestrictions: '13',
    cStoreys: 'Tabla Nº 8', cReduction: '26', cMass: '31', cScope: '33', cShear: '34', cMinimum: '34.2', cHeight: '35', cPeriod: '36.1',
    cTorsion: '37', cVertical: '38', cMinimumDynamic: '44', cDrift: '51', cRedundancy: '53',
  },
  '2018': {
    tZone: '1', tSoil: '3', tPeriod: '4', tUse: '5', tCategory: '6', tSystem: '7', tIa: '8', tIp: '9', tRestrictions: '10',
    cStoreys: '3.2.1', cReduction: '3.8', cMass: '4.3', cScope: '4.5.1', cShear: '4.5.2', cMinimum: '4.5.2', cHeight: '4.5.3', cPeriod: '4.5.4',
    cTorsion: '4.5.5', cVertical: '4.5.6', cMinimumDynamic: '4.6.4', cDrift: '5.2', cRedundancy: '5.4',
  },
};

/** Table 3; the site study of an S4 soil gives its own factor and periods. */
const SOIL_FACTOR_2018: Readonly<Record<Zone, Readonly<Record<Exclude<Soil, 'S4'>, number>>>> = {
  4: { S0: 0.8, S1: 1, S2: 1.05, S3: 1.1 },
  3: { S0: 0.8, S1: 1, S2: 1.15, S3: 1.2 },
  2: { S0: 0.8, S1: 1, S2: 1.2, S3: 1.4 },
  1: { S0: 0.8, S1: 1, S2: 1.6, S3: 2 },
};
/** Table 4. */
const TP_2018 = { S0: 0.3, S1: 0.4, S2: 0.6, S3: 1 } as const;
const TL_2018 = { S0: 3, S1: 2.5, S2: 2, S3: 1.6 } as const;

export function site2018(zone: Zone, soil: Soil): { s: number; tp: number; tl: number; interpolated: false } | 'siteStudy' {
  if (soil === 'S4') return 'siteStudy';
  return { s: SOIL_FACTOR_2018[zone][soil], tp: TP_2018[soil], tl: TL_2018[soil], interpolated: false };
}

/** Table 7 and 3.2.1: walls of limited ductility take R0 = 4 and up to eight storeys. */
export const EMDL_2018 = { r0: 4, maxStoreys: 8 } as const;

/** Table 6: the essential buildings may also take ordinary concentric bracing. */
export const ESSENTIAL_2018: ReadonlySet<string> = new Set(['steelScbf', 'steelOcbf', 'steelEbf', 'rcDual', 'rcWalls', 'masonry']);

export const editionOf = (e: SeismicEdition | undefined): SeismicEdition => (e === '2018' ? '2018' : '2026');
