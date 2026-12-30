import { jurisdictionOfLoadFamily } from '../codes/jurisdictions';
import type { LoadFamilyChoice } from '../codes/families/stacks';

/**
 * Steels for the reinforcement of concrete, by the product standard that names them. `fy` is the
 * specified or characteristic yield strength a design code reads, MPa. A grade marked `standard`
 * was read in its governing text (`source`); a `typical` one carries only the yield its designation
 * states, which is what the design reads, and none of the tensile or elongation values its standard
 * gives, until that text is read.
 */
export type RebarRegion = 'AR' | 'IN' | 'US' | 'EU' | 'GB' | 'TR' | 'CN' | 'BR' | 'JP' | 'CL' | 'AU' | 'CA' | 'KR' | 'RU' | 'BD'
  | 'PK' | 'MX' | 'PE' | 'CO' | 'EC' | 'NG' | 'PH' | 'ID' | 'EG' | 'VN' | 'IT';

export interface ReinforcingSteel {
  name: string;
  productStandard: string;
  region: RebarRegion;
  /** Other markets that sell it under the same name and class. */
  alsoIn?: RebarRegion[];
  form: 'bar' | 'wire' | 'mesh';
  surface: 'plain' | 'ribbed';
  fy: number;
  /** The most the yield may reach, where the standard caps it (the seismic grades). */
  fyMax?: number;
  fu?: number;
  /** Least tensile-to-yield ratio. */
  ratio?: number;
  /** Least elongation at fracture, %, and its gauge (5.65√A, or 10 diameters). */
  elongation?: { value: number; gauge: '5.65√A' | '10d' };
  /** Least total elongation at maximum force, %. */
  agt?: number;
  verification: 'standard' | 'typical';
  source?: string;
  note?: string;
}

const CIRSOC = 'CIRSOC 201-2025, Tablas 20.2.1 y 20.2.2';
const IS1786 = 'IS 1786:2008, Amendment 1 (2012), Table 3, Public.Resource.Org';

const ar = (name: string, std: string, form: ReinforcingSteel['form'], surface: ReinforcingSteel['surface'], fy: number, fu: number, a10: number): ReinforcingSteel =>
  ({ name, productStandard: std, region: 'AR', form, surface, fy, fu, elongation: { value: a10, gauge: '10d' }, verification: 'standard', source: CIRSOC });

const fe = (name: string, fy: number, fu: number | undefined, ratio: number, a: number, agt?: number, fyMax?: number): ReinforcingSteel =>
  ({ name, productStandard: 'IS 1786:2008', region: 'IN', form: 'bar', surface: 'ribbed', fy, ...(fu ? { fu } : {}), ratio, elongation: { value: a, gauge: '5.65√A' }, ...(agt ? { agt } : {}), ...(fyMax ? { fyMax } : {}), verification: 'standard', source: IS1786 });

const typical = (name: string, productStandard: string, region: RebarRegion, fy: number, form: ReinforcingSteel['form'] = 'bar', alsoIn?: RebarRegion[]): ReinforcingSteel =>
  ({ name, productStandard, region, form, surface: 'ribbed', fy, verification: 'typical', ...(alsoIn ? { alsoIn } : {}) });

export const REINFORCING_STEELS: readonly ReinforcingSteel[] = [
  ar('ADN 420', 'IRAM-IAS U 500-528', 'bar', 'ribbed', 420, 500, 12),
  { name: 'ADN 500', productStandard: 'CIRSOC 201-2025 §20.2.1.4', region: 'AR', form: 'bar', surface: 'ribbed', fy: 500, verification: 'typical',
    note: 'CIRSOC 201-2025 §20.2.1.4 admits a natural-hardness ribbed steel of 500 MPa under an IRAM-IAS standard still to be written.' },
  ar('AL 220', 'IRAM-IAS U 500-502', 'bar', 'plain', 220, 340, 18),
  ar('ADN 420 S', 'IRAM-IAS U 500-207', 'bar', 'ribbed', 420, 500, 12),
  ar('ATR 500 N', 'IRAM-IAS U 500-26', 'wire', 'ribbed', 500, 550, 6),
  ar('AM 500 N', 'IRAM-IAS U 500-06', 'mesh', 'ribbed', 500, 550, 6),
  fe('Fe 415', 415, 485, 1.10, 14.5),
  fe('Fe 415D', 415, 500, 1.12, 18, 5),
  fe('Fe 415S', 415, undefined, 1.25, 20, 10, 540),
  fe('Fe 500', 500, 545, 1.08, 12),
  fe('Fe 500D', 500, 565, 1.10, 16, 5),
  fe('Fe 500S', 500, undefined, 1.25, 18, 8, 625),
  fe('Fe 550', 550, 585, 1.06, 10),
  fe('Fe 550D', 550, 600, 1.08, 14.5, 5),
  fe('Fe 600', 600, 660, 1.06, 10),
  typical('A615 Gr 280', 'ASTM A615/A615M', 'US', 280, 'bar', ['PK']),
  typical('A615 Gr 420', 'ASTM A615/A615M; NTP 341.031 Gr 420', 'US', 420, 'bar', ['PK', 'PE']),
  typical('A615 Gr 520', 'ASTM A615/A615M', 'US', 520),
  typical('A615 Gr 550', 'ASTM A615/A615M', 'US', 550),
  typical('A706 Gr 420', 'ASTM A706/A706M; NTP 339.186, NTC 2289, NTE INEN 2167', 'US', 420, 'bar', ['PK', 'PE', 'CO', 'EC']),
  typical('A706 Gr 550', 'ASTM A706/A706M', 'US', 550),
  typical('B500A', 'EN 1992-1-1 Annex C class A; BS 4449, DIN 488 and other national standards', 'EU', 500, 'bar', ['GB']),
  typical('B500B', 'EN 1992-1-1 Annex C class B; BS 4449, DIN 488 and other national standards', 'EU', 500, 'bar', ['GB', 'NG']),
  typical('B500C', 'EN 1992-1-1 Annex C class C; BS 4449, DIN 488, TS 708 and other national standards', 'EU', 500, 'bar', ['GB', 'TR', 'NG']),
  typical('B420C', 'TS 708:2016', 'TR', 420),
  typical('B450C', 'NTC 2018 §11.3.2.1', 'IT', 450),
  typical('HRB400', 'GB 1499.2-2024', 'CN', 400),
  typical('HRB400E', 'GB 1499.2-2024', 'CN', 400),
  typical('HRB500', 'GB 1499.2-2024', 'CN', 500),
  typical('HRB500E', 'GB 1499.2-2024', 'CN', 500),
  typical('CA-25', 'ABNT NBR 7480', 'BR', 250),
  typical('CA-50', 'ABNT NBR 7480', 'BR', 500),
  typical('CA-60', 'ABNT NBR 7480', 'BR', 600, 'wire'),
  typical('SD295', 'JIS G 3112', 'JP', 295, 'bar', ['VN']),
  typical('SD345', 'JIS G 3112', 'JP', 345),
  typical('SD390', 'JIS G 3112', 'JP', 390, 'bar', ['VN']),
  typical('SD490', 'JIS G 3112', 'JP', 490, 'bar', ['VN']),
  typical('A440-280H', 'NCh 204', 'CL', 280),
  typical('A630-420H', 'NCh 204', 'CL', 420),
  typical('D250N', 'AS/NZS 4671', 'AU', 250),
  typical('D500N', 'AS/NZS 4671', 'AU', 500),
  typical('400W', 'CSA G30.18', 'CA', 400),
  typical('500W', 'CSA G30.18', 'CA', 500),
  typical('SD400', 'KS D 3504', 'KR', 400),
  typical('SD500', 'KS D 3504', 'KR', 500),
  typical('А400', 'GOST 34028-2016', 'RU', 400),
  typical('А500С', 'GOST 34028-2016', 'RU', 500),
  typical('B420DWR', 'ISO 6935-2 (BDS ISO 6935-2, ES 262-2)', 'BD', 420, 'bar', ['EG']),
  typical('B500DWR', 'ISO 6935-2 (BDS ISO 6935-2, ES 262-2)', 'BD', 500, 'bar', ['EG']),
  typical('B500CWR', 'ISO 6935-2 (BDS ISO 6935-2, ES 262-2)', 'BD', 500, 'bar', ['EG']),
  typical('B600D-R', 'ISO 6935-2 (BDS ISO 6935-2, ES 262-2)', 'BD', 600, 'bar', ['EG']),
  typical('Grado 42', 'NMX-B-506', 'MX', 412),
  typical('Grado 52', 'NMX-B-506', 'MX', 510),
  typical('Grade 280', 'PNS 49:2020', 'PH', 280),
  typical('Grade 420', 'PNS 49:2020', 'PH', 420),
  typical('Grade 420W', 'PNS 49:2020', 'PH', 420),
  typical('Grade 550W', 'PNS 49:2020', 'PH', 550),
  typical('BjTS 280', 'SNI 2052:2017', 'ID', 280),
  typical('BjTS 420A', 'SNI 2052:2017', 'ID', 420),
  typical('BjTS 420B', 'SNI 2052:2017', 'ID', 420),
  typical('BjTS 520', 'SNI 2052:2017', 'ID', 520),
  typical('BjTS 550', 'SNI 2052:2017', 'ID', 550),
  typical('CB300-V', 'TCVN 1651-2:2018', 'VN', 300),
  typical('CB400-V', 'TCVN 1651-2:2018', 'VN', 400),
  typical('CB500-V', 'TCVN 1651-2:2018', 'VN', 500),
  typical('CB600-V', 'TCVN 1651-2:2018', 'VN', 600),
];

/** The bars a project's design data may name, the Argentine ones first as the app has always offered them. */
export const REBAR_BARS: readonly ReinforcingSteel[] = REINFORCING_STEELS.filter((s) => s.form === 'bar');

const REGIONS: ReadonlySet<string> = new Set<RebarRegion>(['AR', 'IN', 'US', 'EU', 'GB', 'TR', 'CN', 'BR', 'JP', 'CL', 'AU', 'CA', 'KR', 'RU', 'BD', 'PK', 'MX', 'PE', 'CO', 'EC', 'NG', 'PH', 'ID', 'EG', 'VN', 'IT']);

const COUNTRY_BAR: Readonly<Record<string, string>> = {
  BR: 'CA-50', IN: 'Fe 500', US: 'A615 Gr 420', PK: 'A615 Gr 420', CO: 'A706 Gr 420', EC: 'A706 Gr 420', PE: 'A706 Gr 420', CL: 'A630-420H', MX: 'Grado 42',
  BD: 'B420DWR', ID: 'BjTS 420B', VN: 'CB400-V', TR: 'B420C', IT: 'B450C', EU: 'B500B', GB: 'B500B', ES: 'B500C',
};

/** The bar a new project of a country starts with, by the jurisdiction of its codes; none where the usual default holds. */
export const rebarOfCountry = (jurisdiction: string): ReinforcingSteel | undefined => REBAR_BARS.find((s) => s.name === COUNTRY_BAR[jurisdiction]);

export function rebarRegionOfFamily(family: LoadFamilyChoice | null): RebarRegion | undefined {
  const id = jurisdictionOfLoadFamily(family)?.id;
  return id && REGIONS.has(id) ? (id as RebarRegion) : undefined;
}

const soldIn = (s: ReinforcingSteel, region: RebarRegion) => s.region === region || !!s.alsoIn?.includes(region);

export function rebarGroups(first?: RebarRegion): { region: RebarRegion; grades: ReinforcingSteel[] }[] {
  const regions = [...new Set(REBAR_BARS.flatMap((s) => [s.region, ...(s.alsoIn ?? [])]))];
  const ordered = first && regions.includes(first) ? [first, ...regions.filter((r) => r !== first)] : regions;
  return ordered.map((region) => ({ region, grades: REBAR_BARS.filter((s) => soldIn(s, region)) }));
}
