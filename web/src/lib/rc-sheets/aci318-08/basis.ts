import type { Materials, SheetCode } from '../types';
import { E060_SET } from './e060';

export const ES = 2e5;
export const EPS_CU = 0.003;
/** 10.3.4: a section is tension-controlled from this net tensile strain; 10.3.5: a member under 0.10·f'c·Ag of axial force reaches at least the other. */
export const EPS_TENSION = 0.005, EPS_MIN = 0.004;

/** What a country changes in ACI 318-08: NSR-10 Título C numbers its clauses with a C and lowers the axial cap and the steel of columns; Chile's DS 60 changes ties and walls; Peru's E.060 comes from 318-05 with φ, least steel, cracking, development, walls and deflection of its own. */
export interface Aci08Set {
  id: 'nsr10' | 'ds60' | 'e060';
  ref: (clauses: string) => string;
  /** The share of φ·Po a tied column takes (10.3.6.2). */
  axialCap: number;
  /** The most longitudinal steel of a column (10.9.1). */
  rhoMax: number;
  tieDia: (longDia: number) => number;
  tieText: string;
  /** `aci`: 11.9 and chapter 14. `ds60`: Pu ≤ 0.35·f'c·Ag, two curtains, the boundary bars and the shear of 21.9.4 with φ = 0.60. `e060`: 11.10 on the whole length with αc by the wall's proportion. */
  walls: 'aci' | 'ds60' | 'e060';
  joist: { clause: string; limits: (o: { bw: number; h: number; spacing: number; clear: number; waffle: boolean }) => { depth: number; spacing: number; spacingText: string; centres: boolean } };
  /** φ of a tied section in compression and of shear and torsion (9.3.2). */
  phiTies: number; phiShear: number;
  /** φ falls with the axial force, from 0.90 at none to the tied value at the lesser of 0.1·f'c·Ag and φPb, and not with the strain. */
  phiByAxial: boolean;
  /** As,min = max(root·√f'c; flat)·bw·d/fy and, where `cracking` is given, φMn ≥ cracking·Mcr. */
  minSteel: { root: number; flat: number; cracking?: number };
  shrinkage: (fy: number) => number;
  /** The widest mesh spacing, m, and the slab depths between distribution bars. */
  meshMax: number; distribution: number;
  /** Bars held apart by 10.6.4, or by Z = fs·∛(dc·Act) ≤ 26 kN/mm. */
  crack: 'spacing' | 'z';
  /** What divides fy·db/√f'c in ℓd, up to `smallUpTo` mm (20, the 3/4" bar, where absent) and past it, with room round the bar and without. */
  development: { good: readonly [number, number]; poor: readonly [number, number]; smallUpTo?: number };
  /** What a compression lap grows by under 21 MPa. */
  weakLap: number;
  swayIndex: number; cmMin: number;
  /** The most k·ℓu/r a column may have. */
  slendernessMax?: number;
  /** The most the second order may add: over all the first-order moments, or as δs. */
  secondOrder: { most: number; of: 'moment' | 'sway'; clause: string };
  /** A bar may end in the tension zone where closer stirrups are added (12.10.5.2). */
  cutWithStirrups: boolean;
  /** Deflection on the cracked section past Mcr, averaged with the ends', in place of Branson's at midspan. */
  crackedInertia: boolean;
  /** The factored gravity load where a sheet makes its own. */
  load: { wu: (dead: number, live: number) => number; formula: string; clause: string };
}

const ACI_318_08 = {
  walls: 'aci', phiTies: 0.65, phiShear: 0.75, phiByAxial: false,
  minSteel: { root: 0.25, flat: 1.4 },
  shrinkage: (fy) => (fy < 420 - 1 ? 0.002 : Math.max(0.0014, 0.0018 * 420 / Math.max(fy, 420))),
  meshMax: 0.45, distribution: 5, crack: 'spacing',
  development: { good: [2.1, 1.7], poor: [1.4, 1.1] }, weakLap: 4 / 3,
  swayIndex: 0.05, cmMin: 0, secondOrder: { most: 1.4, of: 'moment', clause: '10.10.2.1' }, cutWithStirrups: true, crackedInertia: false,
  load: { wu: (d, l) => Math.max(1.4 * d, 1.2 * d + 1.6 * l), formula: 'max(1,4D; 1,2D + 1,6L)', clause: '9.2.1' },
} satisfies Partial<Aci08Set>;

const numbered = (prefix: string) => (clauses: string): string => clauses.split(', ').map((x) => x.replace(/^(Tabla )?(?=\d)/, (lead) => lead + prefix)).join(', ');

export const NSR10_SET: Aci08Set = {
  ...ACI_318_08, id: 'nsr10', ref: numbered('C.'), axialCap: 0.75, rhoMax: 0.04,
  tieDia: (dia) => (dia <= 32 ? 10 : 12),
  tieText: 'db ≤ 32 → Ø10; > 32 → Ø12',
  load: { ...ACI_318_08.load, clause: 'B.2.4' },
  joist: { clause: '8.13.3', limits: ({ bw, h, waffle }) => ({ depth: 5 * bw, spacing: Math.min((waffle ? 3.5 : 2.5) * h, waffle ? 1.5 : 1.2), spacingText: waffle ? 'min(3,5·h; 1,50 m)' : 'min(2,5·h; 1,20 m)', centres: true }) },
};

export const DS60_SET: Aci08Set = {
  ...ACI_318_08, id: 'ds60', ref: (clauses) => clauses, axialCap: 0.8, rhoMax: 0.08, development: { ...ACI_318_08.development, smallUpTo: 19.1 },
  tieDia: (dia) => [6, 8, 10, 12, 16].find((x) => x >= dia / 3 - 1e-9) ?? 16,
  tieText: 'Øe ≥ Øℓ/3 (DS 60)',
  walls: 'ds60', load: { ...ACI_318_08.load, clause: 'NCh 3171' },
  joist: { clause: '8.13.3', limits: ({ bw }) => ({ depth: 3.5 * bw, spacing: 0.75, spacingText: '75 cm', centres: false }) },
};

const SETS: Partial<Record<SheetCode, Aci08Set>> = { 'nsr10-c-2010': NSR10_SET, 'ds60-2011': DS60_SET, 'e060-2009': E060_SET };

export { E060_SET };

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

/**
 * 9.3.2: 0.90 from εt = 0.005 and the tied value up to the compression-controlled strain, linear between. By axial force
 * φ = 0.90 − 0.20·φPn/P₀ with P₀ = min(0.1·f'c·Ag; φPb), solved for φ; `n` is nominal, kN, + in compression, and
 * `balanced` gives Pb.
 */
export function phiOf(t: Pick<Aci08Mat, 'ey' | 'fc' | 'set'>, epsT: number, n = 0, ag = 0, balanced?: () => number): number {
  const low = t.set.phiTies;
  if (!t.set.phiByAxial) return low + (0.9 - low) * Math.min(1, Math.max(0, (epsT - t.ey) / (EPS_TENSION - t.ey)));
  if (n <= 0) return 0.9;
  const most = 0.1 * t.fc * ag * 1000;
  if (low * n >= most) return low;
  const from = Math.min(most, low * (balanced?.() ?? Infinity));
  return from > 0 ? Math.max(low, 0.9 / (1 + (0.9 - low) * n / from)) : low;
}

/** The nominal force φ·Pn = `pu` stands for where φ falls with the axial force; null where φ reads the strain. */
export function nominalOf(t: Pick<Aci08Mat, 'fc' | 'set'>, pu: number, ag: number, balanced: () => number): number | null {
  if (!t.set.phiByAxial) return null;
  if (pu <= 0) return pu / 0.9;
  const low = t.set.phiTies, most = 0.1 * t.fc * ag * 1000;
  if (pu >= most) return pu / low;
  const from = Math.min(most, low * balanced());
  return from > 0 ? pu / Math.max(low, 0.9 - (0.9 - low) * pu / from) : pu / low;
}

/** The neutral axis at which the farthest bar yields as the concrete crushes (10.3.2). */
export const balancedAxis = (t: Pick<Aci08Mat, 'fy'>, deepest: number): number => deepest * EPS_CU / (EPS_CU + t.fy / ES);

/** 11.1.2 and 12.1.2: √f'c stops at 8.3 MPa in shear and development. */
export const rootFc = (fc: number): number => Math.min(Math.sqrt(fc), 8.3);

/** 11.4.2: stirrups count at 420 MPa at most. */
export const fytOf = (t: Pick<Aci08Mat, 'fy'>): number => Math.min(t.fy, 420);

/** 10.5.1, cm². */
export const minBeamSteel = (t: Pick<Aci08Mat, 'fc' | 'fy' | 'set'>, bw: number, d: number): number => Math.max(t.set.minSteel.root * Math.sqrt(t.fc), t.set.minSteel.flat) / t.fy * bw * d * 1e4;

/** 10.6.4 with fs = ⅔·fy, m. */
export const crackSpacing = (fy: number, clearCover: number): number => {
  const k = 280 / (2 / 3 * fy);
  return Math.min(380 * k - 2.5 * clearCover * 1000, 300 * k) / 1000;
};

/** The stress a bar is taken to have in service where Z is read, 0.60·fy, and Z's limit, kN/mm (E.060 9.9.3). */
export const serviceStress = (fy: number): number => 0.6 * fy;
export const Z_MAX = 26;

/** The spacing that keeps Z of a single layer of bars at its limit, `dc` from the face to their centres, m. */
export const zSpacing = (fy: number, dc: number): number => (Z_MAX * 1000 / serviceStress(fy)) ** 3 / (2 * (dc * 1000) ** 2) / 1000;

/** The spacing of the bars on a deep beam's sides (10.6.7; E.060 9.9.6). */
export const skinSpacing = (t: Pick<Aci08Mat, 'fy' | 'set'>, clearCover: number): number => {
  if (t.set.crack === 'spacing') return crackSpacing(t.fy, clearCover);
  const k = 250 / serviceStress(t.fy);
  return Math.min(300, 380 * k - 2.5 * clearCover * 1000, 300 * k) / 1000;
};

/** 12.2.2: the favourable cases, for bars one diameter apart and covered with ties along them or two apart with none, where `well`; the others where it is not. ψt = 1.3 over 300 mm of fresh concrete (12.2.4); never under 300 mm. */
export function ldOf(t: Pick<Aci08Mat, 'fc' | 'fy' | 'set'>, dia: number, over300 = false, well = false): number {
  const k = (well ? t.set.development.good : t.set.development.poor)[dia <= (t.set.development.smallUpTo ?? 20) ? 0 : 1];
  return Math.max(300, t.fy * (over300 ? 1.3 : 1) * dia / (k * rootFc(t.fc))) / 1000;
}

/** 12.5.2, with no reduction of 12.5.3. */
export const ldhOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number): number => Math.max(0.24 * t.fy / rootFc(t.fc) * dia, 8 * dia, 150) / 1000;

/** 12.3.2. */
export const ldcOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number): number => Math.max(0.24 * t.fy / rootFc(t.fc) * dia, 0.043 * t.fy * dia, 200) / 1000;

/** 12.15.1. */
export const tensionLapOf = (ld: number, spliceClass: 'A' | 'B' = 'B'): number => Math.max(spliceClass === 'B' ? 1.3 * ld : ld, 0.3);

/** 12.16.1. */
export const compressionLapOf = (t: Pick<Aci08Mat, 'fc' | 'fy' | 'set'>, dia: number): number =>
  Math.max(t.fy <= 420 ? 0.071 * t.fy * dia : (0.13 * t.fy - 24) * dia, 300) * (t.fc < 21 ? t.set.weakLap : 1) / 1000;

export const castOver300 = (h: number, cover: number, dia: number): boolean => h - cover - dia / 1000 > 0.3 + 1e-9;
