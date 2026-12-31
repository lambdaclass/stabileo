/** INPRES-CIRSOC 103 Parte II: the edition in force since 2021 and that of 2005, which several provinces still name. */
export type Edition103 = '2021' | '2005';
export const EDITIONS_103: readonly Edition103[] = ['2021', '2005'];

/** Chapter 2, or chapter 7 for structures of limited ductility. */
export type Ductility103 = 'full' | 'limited';
export const DUCTILITIES_103: readonly Ductility103[] = ['full', 'limited'];

/** Hinges in the beams, the columns' feet and the last storey's heads; or at both ends of a storey's columns (7.3.1.2). */
export type Mechanism103 = 'beams' | 'storey';
export const MECHANISMS_103: readonly Mechanism103[] = ['beams', 'storey'];

export interface Settings103 {
  edition: Edition103;
  ductility: Ductility103;
  mechanism: Mechanism103;
  /** The reduction factor the earthquake was reduced by (μ in 2005); absent, no shear is capped at the elastic one. */
  r?: number;
  /** The first translational period, s; absent, ω takes its upper bound. */
  t1?: number;
}

export const DEFAULT_103: Settings103 = { edition: '2021', ductility: 'full', mechanism: 'beams' };

export const OVERSTRENGTH_103 = 1.4;
/** 1.5.1.2 (2021), 1.6 (2005): bending with or without axial force, shear, and what capacity design gives. */
export const PHI_103 = { flexure: 0.9, shear: 0.85, capacity: 1 } as const;
/** R, and μ in 2005 (1.3, 7.3.3.1.2), of a response essentially elastic, which no capacity action need exceed. */
export const ELASTIC_R: Record<Edition103, number> = { 2021: 1.5, 2005: 1.25 };
/** That bound as a sheet writes it. */
export const elasticText = (s: Pick<Settings103, 'edition'>): string => `${s.edition === '2021' ? 'R' : 'μ'}/${ELASTIC_R[s.edition]}`;
/** What an elastic response takes over the reduced one; absent, not known. */
export const elasticR = (s: Pick<Settings103, 'edition' | 'r'>): number | undefined => (s.r === undefined ? undefined : Math.max(1, s.r / ELASTIC_R[s.edition]));
const LIMITED_R = 3.5;
const LIMITED_MU = 3;
export const limitedMost = (e: Edition103): number => (e === '2021' ? LIMITED_R : LIMITED_MU);

/** The concrete each edition takes, MPa. */
export const concreteRange = (e: Edition103): { min: number; max: number } => (e === '2021' ? { min: 20, max: 70 } : { min: 20, max: 45 });
export const STEEL_MOST = { longitudinal: 420, transverse: 500 } as const;

const SHEAR_FC_MOST = 50;
const shearFc = (fc: number): number => Math.min(fc, SHEAR_FC_MOST);

/** vu,max of a hinge zone, MPa: [2.2-18], [2.3-28]. */
export const shearStressLimit = (fc: number): number => Math.min(0.16 * shearFc(fc), 0.85 * Math.sqrt(shearFc(fc)));

/** vb, MPa, of the tension steel's ratio: [2.2-23], [2.3-32]. */
export const basicShearStress = (fc: number, rho: number): number => Math.min(0.07 + 10 * rho, 0.2) * Math.sqrt(shearFc(fc));

/** ka of the largest aggregate, mm; the 2005 edition has none. */
export function aggregateFactor(e: Edition103, aggregate: number): number {
  if (e === '2005') return 1;
  return Math.min(1, Math.max(0.85, 0.85 + (0.15 * (aggregate - 10)) / 10));
}

/** Ate, cm², of the leg that holds bars of `held` cm² and diameter `db` mm against buckling, `s` m apart: [2.2-16], [2.3-19]. */
export const bucklingLeg = (held: number, fy: number, fyt: number, s: number, db: number): number => (held * fy * s * 1000) / (96 * fyt * db);

/** The least shear steel at `s` m, cm²: 2.2.8.4. */
export const leastShearSteel = (fc: number, fyt: number, bw: number, s: number): number => (Math.sqrt(fc) * bw * s * 1e4) / (12 * fyt);

/** Vs, kN, of `av` cm² every `s` m over a depth `d` m. */
export const stirrupShear = (av: number, fyt: number, d: number, s: number): number => (av * 1e-4 * Math.min(fyt, STEEL_MOST.transverse) * 1000 * d) / s;

export interface Limit103 { name: string; value: number }
export const leastOf = (terms: Limit103[]) => ({ terms, value: Math.min(...terms.map((x) => x.value)), text: terms.map((x) => x.name).join('; ') });

interface Clauses103 {
  concrete: string;
  beam: { dims: string; wide: string; rhoMax: string; compression: string; rhoMin: string; run: string; hoops: string; buckling: string; shear: string; shearMost: string; vc: string; diagonal: string; hooks: string; through: string; lap: string; slab: string };
  column: { dims: string; phi: string; moment: string; omega: string; rm: string; axial: string; axialMost: string; length: string; steel: string; pattern: string; ash: string; ashOut: string; buckling: string; shear: string; shearLeast: string; shearMost: string; vc: string; spacing: string; lap: string };
  joint: { width: string; shear: string; most: string; through: string; hoops: string; vertical: string };
  wall: {
    edge: string; slender: string; hinge: string; steel: string; steelMost: string; curtains: string; bar: string; curtail: string; holding: string; confinement: string; overstrength: string;
    shear: string; most: string; vc: string; vcAbove: string; web: string; ends: string; laps: string; coupling: string; reduction: string;
  };
}

const FULL: Record<Edition103, Clauses103> = {
  2021: {
    concrete: '1.2.1',
    beam: { dims: '2.2.1.1 – 2.2.1.4', wide: '2.2.1.5', rhoMax: '2.2.5 (b)', compression: '2.2.5 (c)', rhoMin: '2.2.5 (d)', run: '2.2.5 (e)', hoops: '2.2.6 (c)', buckling: '2.2.6 (b)', shear: '2.2.7.1', shearMost: '2.2.7.2', vc: '2.2.7.3.1', diagonal: '2.2.8.2', hooks: '2.2.9.4', through: '2.4.4', lap: '2.2.10', slab: '2.2.3.2.4' },
    column: { dims: '2.3.1', phi: '2.3.3', moment: '2.3.4.1.2', omega: '2.3.4.1.3', rm: '2.3.4.1.5', axial: '2.3.4.2.1', axialMost: '2.3.4.2.2', length: '2.3.5', steel: '2.3.6', pattern: '2.3.6 (d)', ash: '2.3.7.1 (a)', ashOut: '2.3.7.1 (b)', buckling: '2.3.7.1.1 (a)', shear: '2.3.8.1', shearLeast: '2.3.8.1.3', shearMost: '2.3.8.2', vc: '2.3.8.3.1', spacing: '2.3.9.1', lap: '2.3.11' },
    joint: { width: '2.4.1', shear: '2.4.2.1', most: '2.4.3', through: '2.4.4', hoops: '2.4.5', vertical: '2.4.6' },
    wall: {
      edge: '3.3.1 – 3.3.3', slender: '3.3.4', hinge: '3.5.3', steel: '3.5.4 (b)', steelMost: '3.5.4 (a)', curtains: '3.5.4 (c), 3.3.2, 3.5.6.3', bar: '3.5.4 (d)', curtail: '3.5.5', holding: '3.5.6.2', confinement: '3.5.6.3', overstrength: '3.5.1.1',
      shear: '3.6.1.1', most: '3.6.2', vc: '3.6.3.1', vcAbove: '3.6.3.1', web: '3.6.4', ends: '3.7.4 (a)', laps: '3.7.1', coupling: '3.8.1.2', reduction: '7.4.1',
    },
  },
  2005: {
    concrete: '1.2.1',
    beam: { dims: '2.2.1.1 – 2.2.1.4', wide: '2.2.1.5', rhoMax: '2.2.6 (a)', compression: '2.2.6 (b)', rhoMin: '2.2.6 (c)', run: '2.2.6 (d)', hoops: '2.2.7 (d)', buckling: '2.2.7 (b)', shear: '2.2.8.1', shearMost: '2.2.8.3.2', vc: '2.2.8.2', diagonal: '2.2.8.3.2', hooks: '2.2.9.4', through: '2.4.3', lap: '2.2.10', slab: '2.2.4.2' },
    column: { dims: '2.3.1', phi: '2.3.3', moment: '2.3.4.1', omega: '2.3.4.2', rm: '2.3.4.5', axial: '2.3.5.1', axialMost: '2.3.6.3', length: '2.3.7', steel: '2.3.8', pattern: '2.3.8 (c)', ash: '2.3.9.1 (b)', ashOut: '2.3.9.2', buckling: '2.3.9.1 (b)', shear: '2.3.10.1', shearLeast: '2.3.10.2', shearMost: '2.3.11.2.2', vc: '2.3.11.1', spacing: '2.3.11.2.1', lap: '2.3.13' },
    joint: { width: '2.4.1', shear: '2.4.2', most: '2.4.2', through: '2.4.3', hoops: '2.4.4', vertical: '2.4.5' },
    wall: {
      edge: '3.3.1 – 3.3.3', slender: '3.3.4', hinge: '3.5.6.2 (a)', steel: '3.5.4.1', steelMost: '3.5.4.1', curtains: '3.5.4.2, 3.3.2, 3.5.6.3', bar: '3.5.4.3', curtail: '3.5.5', holding: '3.5.6.2', confinement: '3.5.6.3', overstrength: '3.6.1.1',
      shear: '3.6.1.1', most: '3.6.2', vc: '3.6.2.4', vcAbove: '3.6.2.4', web: '3.6.2.5', ends: '3.6.2.5 (a)', laps: '3.7.1', coupling: '3.8.1.2', reduction: '7.4.1',
    },
  },
};

const LIMITED = {
  2021: {
    beam: { compression: '7.3.2.4.1 (a)', hoops: '7.3.2.5', shear: '7.3.2.6.1', vc: '7.3.2.6.3' },
    column: { moment: '7.3.3.1.2', rm: '7.3.3.1.2', axial: '7.3.3.1.3', pattern: '7.3.3.5', ash: '7.3.3.6.1.1 (a)', ashOut: '7.3.3.6.1.1 (b)', buckling: '7.3.3.6.1.1 (a)', shear: '7.3.3.1.4', vc: '7.3.3.7.2' },
    wall: { edge: '7.4.2', slender: '7.4.2', bar: '7.4.3', holding: '7.4.4', confinement: '7.4.5', most: '7.4.6.3', vc: '7.4.6.2', laps: '7.4.7', coupling: '7.4.8' },
  },
  2005: {
    beam: { compression: '7.3.2.4.1 (a)', hoops: '7.3.2.5', shear: '7.3.2.6.1', vc: '7.3.2.6.3' },
    column: { moment: '7.3.3.1.2', rm: '7.3.3.1.2', axial: '7.3.3.1.4', pattern: '7.3.3.5', ash: '7.3.3.6 (b)', ashOut: '7.3.3.6 (d)', buckling: '7.3.3.6 (c)', shear: '7.3.3.1.5', vc: '7.3.3.7.3' },
    wall: { edge: '7.4.2', slender: '7.4.2', bar: '7.4.3', holding: '7.4.4', confinement: '7.4.5', vc: '7.4.6.3', laps: '7.4.8', coupling: '7.4.7 (a)' },
  },
} as const;

/** Where the edition gives each rule; chapter 7's own over chapter 2's for limited ductility. */
export function clauses103(s: Pick<Settings103, 'edition' | 'ductility'>): Clauses103 {
  const own = FULL[s.edition], limited = LIMITED[s.edition];
  return s.ductility === 'full' ? own : { ...own, beam: { ...own.beam, ...limited.beam }, column: { ...own.column, ...limited.column }, wall: { ...own.wall, ...limited.wall } };
}

export const R_RANGE_103 = { min: 1, max: 8 } as const;
export const T1_RANGE_103 = { min: 0.01, max: 20 } as const;

const number = (v: unknown, { min: lo, max: hi }: { min: number; max: number }): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : undefined);

/** The settings as stored, over the defaults, keeping only what is well formed. */
export function migrate103(raw: unknown): Settings103 | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const x = raw as Record<string, unknown>, r = number(x.r, R_RANGE_103), t1 = number(x.t1, T1_RANGE_103);
  const one = <T,>(list: readonly T[], v: unknown, fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
  return {
    edition: one(EDITIONS_103, x.edition, DEFAULT_103.edition), ductility: one(DUCTILITIES_103, x.ductility, DEFAULT_103.ductility), mechanism: one(MECHANISMS_103, x.mechanism, DEFAULT_103.mechanism),
    ...(r === undefined ? {} : { r }), ...(t1 === undefined ? {} : { t1 }),
  };
}
