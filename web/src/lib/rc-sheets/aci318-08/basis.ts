import type { Materials, SheetCode } from '../types';

export const ES = 2e5;
export const EPS_CU = 0.003;
export const PHI_SHEAR = 0.75;
/** 10.3.4: a section is tension-controlled from this net tensile strain; 10.3.5: a member under 0.10·f'c·Ag of axial force reaches at least the other. */
export const EPS_TENSION = 0.005, EPS_MIN = 0.004;

/** What a country changes in ACI 318-08: NSR-10 Título C numbers its clauses with a C and lowers the axial cap and the steel of columns; Chile's DS 60 changes ties and walls. */
export interface Aci08Set {
  id: 'nsr10' | 'ds60';
  ref: (clauses: string) => string;
  /** The share of φ·Po a tied column takes (10.3.6.2). */
  axialCap: number;
  /** The most longitudinal steel of a column (10.9.1). */
  rhoMax: number;
  tieDia: (longDia: number) => number;
  tieText: string;
  /** Seismic walls by DS 60: Pu ≤ 0.35·f'c·Ag, two curtains, the boundary bars and the shear of 21.9.4 with φ = 0.60. */
  decreeWalls: boolean;
  joist: { clause: string; limits: (o: { bw: number; h: number; spacing: number; clear: number; waffle: boolean }) => { depth: number; spacing: number; spacingText: string; centres: boolean } };
}

const numbered = (prefix: string) => (clauses: string): string => clauses.split(', ').map((x) => x.replace(/^(Tabla )?(?=\d)/, (lead) => lead + prefix)).join(', ');

export const NSR10_SET: Aci08Set = {
  id: 'nsr10', ref: numbered('C.'), axialCap: 0.75, rhoMax: 0.04,
  tieDia: (dia) => (dia <= 32 ? 10 : 12),
  tieText: 'db ≤ 32 → Ø10; > 32 → Ø12',
  decreeWalls: false,
  joist: { clause: '8.13.3', limits: ({ bw, h, waffle }) => ({ depth: 5 * bw, spacing: Math.min((waffle ? 3.5 : 2.5) * h, waffle ? 1.5 : 1.2), spacingText: waffle ? 'min(3,5·h; 1,50 m)' : 'min(2,5·h; 1,20 m)', centres: true }) },
};

export const DS60_SET: Aci08Set = {
  id: 'ds60', ref: (clauses) => clauses, axialCap: 0.8, rhoMax: 0.08,
  tieDia: (dia) => [6, 8, 10, 12, 16].find((x) => x >= dia / 3 - 1e-9) ?? 16,
  tieText: 'Øe ≥ Øℓ/3 (DS 60)',
  decreeWalls: true,
  joist: { clause: '8.13.3', limits: ({ bw }) => ({ depth: 3.5 * bw, spacing: 0.75, spacingText: '75 cm', centres: false }) },
};

const SETS: Partial<Record<SheetCode, Aci08Set>> = { 'nsr10-c-2010': NSR10_SET, 'ds60-2011': DS60_SET };

/** The set of a code built on ACI 318-08; undefined for the others. */
export const aci08SetOf = (code: SheetCode): Aci08Set | undefined => SETS[code];

export interface Aci08Mat { fc: number; fy: number; beta1: number; ey: number; ec: number; set: Aci08Set }

/** 10.2.7.3, 8.5.1; the compression-controlled strain is 0.002 for grade 420 (10.3.3) and fy/Es for the others. */
export function aci08Mat(m: Materials, set: Aci08Set): Aci08Mat {
  return {
    fc: m.fc, fy: m.fy, set,
    beta1: Math.min(0.85, Math.max(0.65, 0.85 - 0.05 * (m.fc - 28) / 7)),
    ey: Math.abs(m.fy - 420) < 1 ? 0.002 : m.fy / ES,
    ec: 4700 * Math.sqrt(m.fc),
  };
}

/** 9.3.2: 0.90 from εt = 0.005, 0.65 with ties up to the compression-controlled strain, linear between. */
export const phiOf = (t: Pick<Aci08Mat, 'ey'>, epsT: number): number =>
  0.65 + 0.25 * Math.min(1, Math.max(0, (epsT - t.ey) / (EPS_TENSION - t.ey)));

/** 11.1.2 and 12.1.2: √f'c stops at 8.3 MPa in shear and development. */
export const rootFc = (fc: number): number => Math.min(Math.sqrt(fc), 8.3);

/** 11.4.2: stirrups count at 420 MPa at most. */
export const fytOf = (t: Pick<Aci08Mat, 'fy'>): number => Math.min(t.fy, 420);

/** 10.5.1, cm². */
export const minBeamSteel = (t: Pick<Aci08Mat, 'fc' | 'fy'>, bw: number, d: number): number => Math.max(0.25 * Math.sqrt(t.fc), 1.4) / t.fy * bw * d * 1e4;

/** 7.12.2.1: the ratio on the gross section. */
export const shrinkageRatio = (fy: number): number => (fy < 420 - 1 ? 0.002 : Math.max(0.0014, 0.0018 * 420 / Math.max(fy, 420)));

/** 10.6.4 with fs = ⅔·fy, m. */
export const crackSpacing = (fy: number, clearCover: number): number => {
  const k = 280 / (2 / 3 * fy);
  return Math.min(380 * k - 2.5 * clearCover * 1000, 300 * k) / 1000;
};

/** 12.2.2: the favourable cases, for bars one diameter apart and covered with ties along them or two apart with none, where `well`; the others where it is not. ψt = 1.3 over 300 mm of fresh concrete (12.2.4); never under 300 mm. */
export function ldOf(t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number, over300 = false, well = false): number {
  const small = dia <= 20, k = well ? (small ? 2.1 : 1.7) : (small ? 1.4 : 1.1);
  return Math.max(300, t.fy * (over300 ? 1.3 : 1) * dia / (k * rootFc(t.fc))) / 1000;
}

/** 12.5.2, with no reduction of 12.5.3. */
export const ldhOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number): number => Math.max(0.24 * t.fy / rootFc(t.fc) * dia, 8 * dia, 150) / 1000;

/** 12.3.2. */
export const ldcOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number): number => Math.max(0.24 * t.fy / rootFc(t.fc) * dia, 0.043 * t.fy * dia, 200) / 1000;

/** 12.15.1. */
export const tensionLapOf = (ld: number, spliceClass: 'A' | 'B' = 'B'): number => Math.max(spliceClass === 'B' ? 1.3 * ld : ld, 0.3);

/** 12.16.1. */
export const compressionLapOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number): number =>
  Math.max(t.fy <= 420 ? 0.071 * t.fy * dia : (0.13 * t.fy - 24) * dia, 300) * (t.fc < 21 ? 4 / 3 : 1) / 1000;

export const castOver300 = (h: number, cover: number, dia: number): boolean => h - cover - dia / 1000 > 0.3 + 1e-9;
