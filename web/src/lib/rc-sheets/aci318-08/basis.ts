import type { Fmt } from '../format';
import { check, type CheckLine, type Materials, type SheetCode } from '../types';
import { BNBC_SET } from './bnbc2020';
import { E060_SET } from './e060';
import { NTC23_SET } from './ntc2023';
import { SNI2847_SET } from './sni2847';

export const ES = 2e5;
export const EPS_CU = 0.003;
/** 10.3.4: a section is tension-controlled from this net tensile strain; 10.3.5: a member under 0.10·f'c·Ag of axial force reaches at least the other. */
export const EPS_TENSION = 0.005, EPS_MIN = 0.004;

/** What a country changes in ACI 318-08: NSR-10 Título C numbers its clauses with a C and lowers the axial cap and the steel of columns; Chile's DS 60 changes ties and walls; Bangladesh's BNBC and Indonesia's SNI 2847 renumber it; Peru's E.060 comes from 318-05 with φ, least steel, cracking, development, walls and deflection of its own; Mexico City's NTC 2023 follows 318-19 with what `ntc` holds. */
export interface Aci08Set {
  id: 'nsr10' | 'ds60' | 'e060' | 'ntc23' | 'bnbc' | 'sni2847';
  ref: (clauses: string) => string;
  /** The share of φ·Po a tied column takes (10.3.6.2). */
  axialCap: number;
  /** The most longitudinal steel of a column (10.9.1). */
  rhoMax: number;
  tieDia: (longDia: number) => number;
  tieText: string;
  /** `aci`: 11.9 and chapter 14. `ds60`: Pu ≤ 0.35·f'c·Ag, two curtains, the boundary bars and the shear of 21.9.4 with φ = 0.60. `e060`: 11.10 on the whole length with αc by the wall's proportion. `ntc23`: 6.5, the same αc under 0.63·√f'c·Acv. */
  walls: 'aci' | 'ds60' | 'e060' | 'ntc23';
  /** `topping`: the share of the clear distance between ribs, 12 where absent. */
  joist: { clause: string; topping?: number; limits: (o: { bw: number; h: number; spacing: number; clear: number; waffle: boolean }) => { depth: number; spacing: number; spacingText: string; centres: boolean } };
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
  /** What a compression lap grows by under 21 MPa, or under `weakLapUnder`. */
  weakLap: number; weakLapUnder?: number;
  swayIndex: number; cmMin: number;
  /** The most k·ℓu/r a column may have. */
  slendernessMax?: number; slendernessClause?: string;
  /** The most the second order may add: over all the first-order moments, or as δs. */
  secondOrder: { most: number; of: 'moment' | 'sway'; clause: string };
  /** A bar may end in the tension zone where closer stirrups are added (12.10.5.2). */
  cutWithStirrups: boolean;
  /** Deflection on the cracked section past Mcr, averaged with the ends', in place of Branson's at midspan. */
  crackedInertia: boolean;
  /** The factored gravity load where a sheet makes its own. */
  load: { wu: (dead: number, live: number) => number; formula: string; clause: string };
  /** The least f'c and the most fy it admits, MPa. */
  materials?: { fcMin: number; fyMax: number };
  ntc?: NtcRules;
  /** A round section in a spiral: φ in compression, the share of φ·Po it takes, and where it differs, the most clear distance between turns, m, the share of the aggregate and the turns that anchor an end. */
  spiral: { phi: number; cap: number; clear?: number; aggregate?: number; turns?: number };
  /** The least bars inside circular ties. */
  ringBars: number;
}

export interface EndHoops { lo: number; so: number; clause: string }

/** What NTC-Concreto 2023 asks beyond the family: MPa and m, bars in mm. */
export interface NtcRules {
  beta1: (fc: number) => number;
  ec: (fc: number) => number; ecText: (fc: number) => string;
  /** The modulus of rupture. */
  fr: (fc: number) => number; frText: (fc: number) => string;
  /** A dimension as strength reads it: 20 mm less up to 200 mm (3.9.1). */
  reduced: (x: number) => number;
  eccentricity: (h: number) => number;
  phiPunching: number;
  /** The most tension steel as a share of the balanced area (6.3.5.2.1). */
  mostBalanced: number;
  /** The thinnest longitudinal bar of a beam (6.3.5.1.1): Ø12, the app's metric bar for a No. 4. */
  barMin: number;
  beam: { depthMin: number; slenderness: number }; column: { sideMin: number; aspect: number };
  ends: (o: { b: number; h: number; clear: number; thinnest: number; fy: number; ground: boolean }) => EndHoops;
  /** The long-term deflection a span may take, m; `fragile` under elements it would damage. */
  deflectionLimit: (span: number, fragile: boolean) => number;
}

const ACI_318_08 = {
  walls: 'aci', phiTies: 0.65, phiShear: 0.75, phiByAxial: false,
  minSteel: { root: 0.25, flat: 1.4 },
  shrinkage: (fy) => (fy < 420 - 1 ? 0.002 : Math.max(0.0014, 0.0018 * 420 / Math.max(fy, 420))),
  meshMax: 0.45, distribution: 5, crack: 'spacing', spiral: { phi: 0.75, cap: 0.85 }, ringBars: 4,
  development: { good: [2.1, 1.7], poor: [1.4, 1.1] }, weakLap: 4 / 3,
  swayIndex: 0.05, cmMin: 0, secondOrder: { most: 1.4, of: 'moment', clause: '10.10.2.1' }, cutWithStirrups: true, crackedInertia: false,
  load: { wu: (d, l) => Math.max(1.4 * d, 1.2 * d + 1.6 * l), formula: 'max(1,4D; 1,2D + 1,6L)', clause: '9.2.1' },
} satisfies Partial<Aci08Set>;

const numbered = (prefix: string) => (clauses: string): string => clauses.split(', ').map((x) => x.replace(/^(Tabla )?(?=\d)/, (lead) => lead + prefix)).join(', ');

export const NSR10_SET: Aci08Set = {
  ...ACI_318_08, id: 'nsr10', ref: numbered('C.'), axialCap: 0.75, rhoMax: 0.04, spiral: { phi: 0.75, cap: 0.8 },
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

const SETS: Partial<Record<SheetCode, Aci08Set>> = { 'nsr10-c-2010': NSR10_SET, 'ds60-2011': DS60_SET, 'e060-2009': E060_SET, 'ntc-concreto-2023': NTC23_SET, 'bnbc2020-concrete': BNBC_SET, 'sni2847-2019': SNI2847_SET };

export { BNBC_SET, E060_SET, NTC23_SET, SNI2847_SET };

/** The set of a code built on ACI 318-08; undefined for the others. */
export const aci08SetOf = (code: SheetCode): Aci08Set | undefined => SETS[code];
/** What the clear spacing between bars keeps of the largest aggregate. */
export const aggregateShareOf = (code: SheetCode): number => (SETS[code]?.ntc ? 1.5 : 4 / 3);

/** `epsTension`: the strain φ = 0.90 starts from; `epsMin`: the least a beam or slab reaches. */
export interface Aci08Mat { fc: number; fy: number; beta1: number; ey: number; ec: number; epsTension: number; epsMin: number; set: Aci08Set }

/** 10.2.7.3, 8.5.1; the compression-controlled strain is 0.002 for grade 420 (10.3.3) and fy/Es for the others. */
export function aci08Mat(m: Materials, set: Aci08Set): Aci08Mat {
  const ey = Math.abs(m.fy - 420) < 1 ? 0.002 : m.fy / ES, { ntc } = set;
  return {
    fc: m.fc, fy: m.fy, set, ey,
    beta1: ntc ? ntc.beta1(m.fc) : Math.min(0.85, Math.max(0.65, 0.85 - 0.05 * (m.fc - 28) / 7)),
    ec: ntc ? ntc.ec(m.fc) : 4700 * Math.sqrt(m.fc),
    epsTension: ntc ? ey + 0.003 : EPS_TENSION, epsMin: ntc ? ey + 0.003 : EPS_MIN,
  };
}

/**
 * 9.3.2: 0.90 from εt = 0.005 and the tied value up to the compression-controlled strain, linear between. By axial force
 * φ = 0.90 − 0.20·φPn/P₀ with P₀ = min(0.1·f'c·Ag; φPb), solved for φ; `n` is nominal, kN, + in compression, and
 * `balanced` gives Pb.
 */
export function phiOf(t: Pick<Aci08Mat, 'ey' | 'fc' | 'set' | 'epsTension'>, epsT: number, n = 0, ag = 0, balanced?: () => number): number {
  const low = t.set.phiTies;
  if (!t.set.phiByAxial) return low + (0.9 - low) * Math.min(1, Math.max(0, (epsT - t.ey) / (t.epsTension - t.ey)));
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

/** 12.5.2; `covered`, with 12.5.3(a)'s 0.7 for 65 mm of concrete either side of the hook's plane and 50 mm behind the tail of a 90° one. */
export const ldhOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number, covered = false): number => Math.max(0.24 * t.fy / rootFc(t.fc) * dia * (covered && dia <= 36 ? 0.7 : 1), 8 * dia, 150) / 1000;

/** 12.3.2. */
export const ldcOf = (t: Pick<Aci08Mat, 'fc' | 'fy'>, dia: number): number => Math.max(0.24 * t.fy / rootFc(t.fc) * dia, 0.043 * t.fy * dia, 200) / 1000;

/** 12.15.1. */
export const tensionLapOf = (ld: number, spliceClass: 'A' | 'B' = 'B'): number => Math.max(spliceClass === 'B' ? 1.3 * ld : ld, 0.3);

/** 12.16.1. */
export const compressionLapOf = (t: Pick<Aci08Mat, 'fc' | 'fy' | 'set'>, dia: number): number =>
  Math.max(t.fy <= 420 ? 0.071 * t.fy * dia : (0.13 * t.fy - 24) * dia, 300) * (t.fc < (t.set.weakLapUnder ?? 21) ? t.set.weakLap : 1) / 1000;

export const castOver300 = (h: number, cover: number, dia: number): boolean => h - cover - dia / 1000 > 0.3 + 1e-9;

/** A dimension as the strength of a section reads it. */
export const reducedOf = (t: Pick<Aci08Mat, 'set'>, x: number): number => t.set.ntc?.reduced(x) ?? x;

/** f'c and fy within the limits a code sets on them; nothing where it sets none. */
export const materialLimit = (t: Aci08Mat, fmt: Fmt): CheckLine[] => {
  const n = t.set.materials;
  return n ? [check('rcSheets.aci08.v.materials', t.fc >= n.fcMin - 1e-9 && t.fy <= n.fyMax + 1e-9, { clause: t.set.ref('5.1, 3.5.3'), demand: `f'c = ${fmt(t.fc, 0)}; fy = ${fmt(t.fy, 0)} MPa`, capacity: `f'c ≥ ${n.fcMin}; fy ≤ ${n.fyMax} MPa` })] : [];
};
