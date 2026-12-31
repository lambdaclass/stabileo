import { ELASTIC_R, OVERSTRENGTH_103, aggregateFactor, basicShearStress, leastOf, shearStressLimit, type Ductility103, type Settings103 } from './basis';

export interface ColumnShape103 { b: number; h: number; ln: number; cantilever?: boolean }

/** 2.3.1 about one axis: `b` is the side across the bending and `h` the side along it, m. */
export function columnSlenderness(d: ColumnShape103) {
  return {
    length: { value: d.ln / d.b, most: d.cantilever ? 15 : 25 },
    area: { value: (d.ln * d.h) / d.b ** 2, most: d.cantilever ? 60 : 100 },
    width: { value: Math.min(d.b, d.h), least: 0.2 },
  };
}

/** φob of a joint: the beams' overstrength moments over those the earthquake gave them, both at the column's axis. */
export const beamOverstrength = (mo: number, me: number): number => (me > 0 ? mo / me : Infinity);

export const OMEGA_ENDS = { plane: { most: 1.8, least: 1.3, end: 1 }, space: { most: 1.9, least: 1.5, end: 1.1 } } as const;
export type Frame103 = keyof typeof OMEGA_ENDS;

/** ω over most of the height; its upper bound where the period is not known. */
export function dynamicFactor(frame: Frame103, t1?: number): number {
  const { least, most } = OMEGA_ENDS[frame];
  if (t1 === undefined) return most;
  return Math.min(most, Math.max(least, frame === 'plane' ? 0.6 * t1 + 0.85 : 0.5 * t1 + 1.1));
}

/** ω of a level of the figure of 2.3.4.1.3: `levels` are the floors' heights over the fixity, m, the roof last; `level` counts them from 1, and 0 is the fixity; `until` the height where the first storey that inflects ends, under it a cantilever (2.3.4.1.4). */
export function omegaAt(frame: Frame103, levels: readonly number[], level: number, t1?: number, until = Infinity): number {
  const { least, end } = OMEGA_ENDS[frame], roof = levels.length;
  if (level <= 0 || level >= roof) return end;
  if (level === 1 || level === roof - 1) return least;
  const full = dynamicFactor(frame, t1), z = levels[level - 1]!, first = levels[0]!, from = Math.min(0.3 * levels[roof - 1]!, until);
  return z >= from ? full : least + ((full - least) * (z - first)) / (from - first);
}

/** ω of a column's section: 2005 takes the end value over the whole last storey, 2021 only at its head. */
export function omegaOf(s: Pick<Settings103, 'edition' | 't1'>, frame: Frame103, levels: readonly number[], storey: number, end: 'head' | 'foot', until?: number): number {
  if (s.edition === '2005' && storey === levels.length) return OMEGA_ENDS[frame].end;
  return omegaAt(frame, levels, end === 'head' ? storey : storey - 1, s.t1, until);
}

const RM_AXIAL = [-0.15, -0.125, -0.1, -0.075, -0.05, -0.025, 0, 0.025, 0.05, 0.075, 0.1];
/** Both editions print 0.76 for ω = 1.5 at no axial force, which breaks its row and its column: 0.78 is what both lead to. */
const RM = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [0.85, 0.86, 0.88, 0.89, 0.91, 0.92, 0.94, 0.95, 0.97, 0.98, 1],
  [0.72, 0.75, 0.78, 0.81, 0.83, 0.86, 0.89, 0.92, 0.94, 0.97, 1],
  [0.62, 0.65, 0.69, 0.73, 0.77, 0.81, 0.85, 0.88, 0.92, 0.96, 1],
  [0.52, 0.57, 0.62, 0.67, 0.71, 0.76, 0.81, 0.86, 0.9, 0.95, 1],
  [0.44, 0.5, 0.56, 0.61, 0.67, 0.72, 0.78, 0.83, 0.89, 0.94, 1],
  [0.37, 0.44, 0.5, 0.56, 0.62, 0.69, 0.75, 0.81, 0.88, 0.94, 1],
  [0.31, 0.38, 0.45, 0.52, 0.59, 0.66, 0.73, 0.79, 0.86, 0.93, 1],
  [0.3, 0.33, 0.41, 0.48, 0.56, 0.63, 0.7, 0.78, 0.85, 0.93, 1],
  [0.3, 0.3, 0.37, 0.45, 0.53, 0.61, 0.68, 0.76, 0.84, 0.92, 1],
];
const RV_OMEGA = [1.3, 1.5, 1.6, 1.7, 1.8, 1.9];
const RV = [
  [1, 1, 1, 1, 1, 1],
  [0.97, 0.97, 0.96, 0.96, 0.96, 0.95],
  [0.94, 0.94, 0.93, 0.92, 0.91, 0.91],
  [0.91, 0.9, 0.89, 0.88, 0.87, 0.86],
  [0.88, 0.87, 0.86, 0.84, 0.83, 0.81],
  [0.85, 0.84, 0.82, 0.8, 0.79, 0.77],
  [0.82, 0.81, 0.78, 0.76, 0.74, 0.72],
  [0.79, 0.77, 0.75, 0.72, 0.7, 0.67],
  [0.76, 0.74, 0.71, 0.68, 0.66, 0.63],
  [0.73, 0.71, 0.68, 0.64, 0.61, 0.58],
  [0.7, 0.68, 0.64, 0.61, 0.57, 0.54],
];

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Where `x` falls between the marks of an axis: the mark under it and the fraction past it. */
function between(axis: readonly number[], x: number): { i: number; f: number } {
  const at = clamp(x, axis[0]!, axis[axis.length - 1]!);
  const i = Math.min(axis.length - 2, axis.reduce((k, a, n) => (a <= at + 1e-12 ? n : k), 0));
  return { i, f: (at - axis[i]!) / (axis[i + 1]! - axis[i]!) };
}
function bilinear(table: readonly (readonly number[])[], r: { i: number; f: number }, c: { i: number; f: number }): number {
  const row = (n: number) => table[n]![c.i]! * (1 - c.f) + table[n]![c.i + 1]! * c.f;
  return row(r.i) * (1 - r.f) + row(r.i + 1) * r.f;
}

/** Rm of a lightly loaded column; `nu` is Pu/(f'c·Ag), tension negative, and `rhoT` its steel. */
export function momentReduction(omega: number, nu: number, o: { rhoT: number; fc: number; fy: number }): number {
  if (nu >= 0.1) return 1;
  const w = clamp(omega, 1, 1.9), row = Math.min(8, Math.floor((w - 1) * 10 + 1e-9));
  return Math.max(0.3, bilinear(RM, { i: row, f: (w - 1) * 10 - row }, between(RM_AXIAL, Math.max(nu, -0.15, (-0.5 * o.rhoT * o.fy) / o.fc))));
}
/** Of the moments of a storey's columns in one plane, the most that reduction may take. */
export const REDUCTION_MOST = 0.1;

/** Rv of the axial force the beams of `above` storeys give; limited ductility takes it whole. */
export function axialReduction(ductility: Ductility103, omega: number, above: number): number {
  if (ductility === 'limited' || above <= 0) return 1;
  const n = Math.min(20, above) / 2, i = Math.min(9, Math.floor(n));
  return bilinear(RV, { i, f: n - i }, between(RV_OMEGA, omega));
}

/** What a column that hinges nowhere is designed for: φob times this and the earthquake's own shear, and ω or its limited value times its moment. */
export const shearFactor = (ductility: Ductility103, frame: Frame103): number => (ductility === 'full' ? (frame === 'plane' ? 1.3 : 1.6) : frame === 'plane' ? 1.1 : 1.3);
export const momentFactor = (ductility: Ductility103, frame: Frame103, omega: number): number => (ductility === 'full' ? omega : frame === 'plane' ? 1.1 : 1.3);
export const LEAST_SHEAR = 1.7;

/** Mu at a beam's face, kN·m; never under nothing. */
export const capacityMoment = (o: { phiOb: number; factor: number; me: number; hb: number; vu: number }): number => Math.max(0, o.phiOb * o.factor * Math.abs(o.me) - 0.3 * o.hb * o.vu);

/** What the combinations give a section that is let hinge is raised by: 2.3.4.1.1; and 7.3.3.1.3 of 2005. */
export function hingeRaise(s: Pick<Settings103, 'edition' | 'ductility'>, frame: Frame103): number {
  if (s.edition === '2021') return frame === 'space' ? 1.1 : 1;
  return s.ductility === 'full' ? 1 : frame === 'space' ? 1.35 : 1.2;
}

/** α1 and the most axial force a column of full or limited ductility takes, kN; `ag` m² and `ast` cm². */
export const alpha1 = (fc: number): number => clamp(0.85 - 0.004 * (fc - 55), 0.75, 0.85);
export const axialMost = (fc: number, fy: number, ag: number, ast: number, phi: number): number => 0.7 * phi * (alpha1(fc) * fc * (ag - ast * 1e-4) + fy * ast * 1e-4) * 1000;

/** Moc/Mn: the steel's overstrength and the confined core's, which the axial force brings. */
export const columnOverstrength = (nu: number): number => OVERSTRENGTH_103 + 2 * Math.max(0, nu - 0.1) ** 2;

/** Vu of a column with a hinge at both ends or at its foot, kN. */
/** Whether the first storey's shear takes a hinge at its head too: (2.3-21) in 2005, 7.3.3.1.4 in 2021. */
export const headHinges = (s: Pick<Settings103, 'edition' | 'ductility'>): boolean => s.edition === '2005' || s.ductility === 'limited';

export const hingedShear = (a: number, b: number, ln: number): number => (Math.abs(a) + Math.abs(b)) / ln;

export const elasticMoment = (me: number, mg: number, r: number | undefined): number => (r === undefined ? Infinity : (Math.max(r, ELASTIC_R) / ELASTIC_R) * Math.abs(me) + Math.abs(mg));

/** lp from each beam's face, m: `h` the largest side, `hc` the clear height, `nuPhi` Pu/(φ·f'c·Ag) and `far` the other end's moment over this one's, over nothing where the column does not inflect in its storey. */
export function columnHingeLength(h: number, hc: number, nuPhi: number, far = 0): { value: number; sides: number; share: number } {
  const [sides, share] = (nuPhi <= 0.25 ? [1, 0.2] : nuPhi <= 0.5 ? [2, 0.3] : [3, 0.4]) as [number, number];
  const along = far > 0 ? Math.min(hc, (share * hc) / (0.8 * Math.max(1e-9, 1 - far))) : share * hc;
  return { value: Math.max(sides * h, along), sides, share };
}

/** The steel of 2.3.6, over Ag. */
export const columnRho = (fy: number): { least: number; most: number; lapped: number } => ({ least: 0.008, most: 18 / fy, lapped: 24 / fy });
export const COLUMN_BARS_103 = { least: 12, ratio: 2 / 3 } as const;
/** The farthest two bars of a face may stand, m: a quarter of the side, or a third for limited ductility. */
export const barsApart = (ductility: Ductility103, side: number): number => Math.max(0.2, side / (ductility === 'full' ? 4 : 3));

export interface HoopZone103 {
  /** Its mechanism hinges at one end at least. */
  plastic: boolean;
  /** Inside lp. */
  critical: boolean;
  /** The head of the first storey, and in 2021 the foot of the last, where nothing is taken off. */
  whole: boolean;
}

export interface HoopRule103 {
  /** Ash = share·[(k − ρt·m)·s·h''/3.30·(Ag/Ac)(f'c/fyt)(Pu/φf'cAg) − off·s·h'']. */
  share: number; k: number; off: number;
  /** Ate's share, over 1/96. */
  buckling: number;
  db: number; side: number; floor: number; roundFloor: number;
}

/** 2.3.7 and 7.3.3.6. */
export function hoopRule(s: Pick<Settings103, 'edition' | 'ductility'>, z: HoopZone103): HoopRule103 {
  const now = s.edition === '2021', full = s.ductility === 'full';
  const reach = { db: z.critical && full ? 6 : 10, side: z.critical ? 4 : 3 };
  const floor = !now ? 0 : full ? (z.critical ? 0.1 : 0.15) : 0.15, roundFloor = now && !full && !z.critical ? 0.25 : floor;
  if (!full) return { share: 1, k: 1, off: 0.0065, buckling: z.critical && (z.plastic || z.whole) ? 1 : 96 / 135, ...reach, floor, roundFloor };
  const inside = z.plastic || z.whole ? 1 : 0.7;
  const share = z.critical ? inside : z.plastic ? 0.7 : now ? 0.5 : 0.49;
  return { share, k: 1.3, off: 0.006, buckling: z.critical ? 1 : 0.7, ...reach, floor, roundFloor };
}

/** The hoops of a zone, m: `least` the smallest side or the diameter. */
export function columnHoops103(r: HoopRule103, least: number, thinnest: number, round = false) {
  const floor = round ? r.roundFloor : r.floor, mm = Math.round(floor * 1000);
  const side = floor > 0 ? { name: `max(b/${r.side}; ${mm} mm)`, value: Math.max(least / r.side, floor) } : { name: `b/${r.side}`, value: least / r.side };
  return leastOf([{ name: `${r.db}·db`, value: (r.db * thinnest) / 1000 }, side]);
}

export interface Confined103 {
  fc: number; fy: number; fyt: number;
  /** ρt, and Pu over φ·f'c·Ag of the zone. */
  rhoT: number; nuPhi: number;
  /** The gross section over the core to the axis of the outer hoop. */
  coreRatio: number;
}

/** ρt·m, Ag/Ac and the force as [2.3-18] takes them. */
function confinement(o: Confined103, r: HoopRule103) {
  const m = o.fy / (0.85 * o.fc);
  return (r.k - Math.min(0.4, o.rhoT * m)) * Math.max(1.2, o.coreRatio) * (o.fc / Math.min(o.fyt, 500)) * Math.max(0, o.nuPhi);
}
/** Ash of the hoops across a core `core` m wide, `s` m apart, cm². */
export const ash103 = (o: Confined103, r: HoopRule103, core: number, s: number): number => r.share * Math.max(0, confinement(o, r) / 3.3 - r.off) * s * core * 1e4;
/** ρs of a circular hoop or a spiral; `core` d'' m, `ast` cm² and `db` mm. */
export const rhoSpiral = (o: Confined103, r: HoopRule103, core: number, ast: number, db: number): number =>
  Math.max(r.share * Math.max(0, confinement(o, r) / 2.4 - 0.0084), (r.buckling * ast * 1e-4 * o.fy * 1000) / (110 * core * Math.min(o.fyt, 500) * db));
/** The core past which only it counts (2.3.7.3). */
export const CORE_RATIO_MOST = 1.5;

export interface ColumnShear103 {
  fc: number;
  /** The least axial force that comes with the shear over f'c·Ag, tension negative. */
  nu: number;
  /** The steel from the tension edge to d/3 past its bar, over Ag. */
  rhoEf: number;
  aggregate: number;
}

/** vc of a column, MPa, inside lp or past it. */
export function columnVc(s: Pick<Settings103, 'edition' | 'ductility'>, o: ColumnShear103, hinge: boolean): number {
  const vb = aggregateFactor(s.edition, o.aggregate) * basicShearStress(o.fc, o.rhoEf), nu = Math.min(0.3, o.nu);
  if (!hinge) return Math.max(0, vb * (1 + (nu >= 0 ? 3 : 12) * nu));
  if (s.edition === '2021') return Math.max(0, vb * (s.ductility === 'full' ? 3 * (nu - 0.1) : 0.5 + 3 * (nu - 0.1)));
  const full = nu > 0.1 ? 4 * Math.sqrt(nu - 0.1) : 0;
  if (s.ductility === 'full') return vb * full;
  return Math.max(0, vb * Math.max(full, o.nu >= 0 ? 0.5 + 1.5 * Math.sqrt(nu) : 0.5 + 6 * o.nu));
}

export const columnShearMost = (fc: number, bw: number, d: number): number => shearStressLimit(fc) * bw * d * 1000;

/** The farthest hoops for shear, m: `h` the side along it. */
export function columnShearSpacing(nu: number, h: number, beamLike: { value: number; text: string }) {
  return nu <= 0.12 ? beamLike : leastOf([{ name: '0.75·hc', value: 0.75 * h }, { name: '600 mm', value: 0.6 }]);
}

/** 7.3.1.2: how many storeys and how high, m, a frame may be to hinge a storey's columns. */
export const STOREY_MECHANISM = { storeys: 3, height: 12 } as const;
/** The most R (μ) of that mechanism: \`storey\` the least height of one and \`height\` the building's, m. */
export const storeyReduction = (s: Pick<Settings103, 'edition' | 'ductility'>, storey: number, height: number): number => 1 + ((s.ductility === 'full' ? 5 : s.edition === '2021' ? 2.5 : 2) * storey) / height;
