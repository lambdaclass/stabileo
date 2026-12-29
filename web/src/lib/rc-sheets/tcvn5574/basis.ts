import { ACI_BENDS } from '../bars';
import type { BendRules } from '../shape';
import type { SectionMat } from '../nbr6118/basis';
import type { Materials } from '../types';

export const ES = 2e5;

/** γb1 (6.1.2.3): 0.9 under permanent and long-term loads alone; the sheets do not know a combination's share of them, so they keep it in every one. */
export const GAMMA_B1 = 0.9;
/** εb1,red of the two-line diagram (6.1.4). */
const EPS_B1_RED = 0.0015;
/** γb3 (6.1.2.3): members cast upright in lifts over 1.5 m. */
export const GAMMA_B3 = 0.85;

/** Tables 6, 7 and 10 for heavy concrete: class B, Rb, Rbt, Rb,ser, Rbt,ser (MPa) and Eb (GPa). */
const CONCRETE: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [10, 6, 0.56, 7.5, 0.85, 19], [12.5, 7.5, 0.66, 9.5, 1, 21.5], [15, 8.5, 0.75, 11, 1.1, 24], [20, 11.5, 0.9, 15, 1.35, 27.5],
  [25, 14.5, 1.05, 18.5, 1.55, 30], [30, 17, 1.15, 22, 1.75, 32.5], [35, 19.5, 1.3, 25.5, 1.95, 34.5], [40, 22, 1.4, 29, 2.1, 36],
  [45, 25, 1.5, 32, 2.25, 37], [50, 27.5, 1.6, 36, 2.45, 38], [55, 30, 1.7, 39.5, 2.6, 39], [60, 33, 1.8, 43, 2.75, 39.5],
  [70, 37, 1.9, 50, 3, 41], [80, 41, 2.1, 57, 3.3, 42], [90, 44, 2.15, 64, 3.6, 42.5], [100, 47.5, 2.2, 71, 3.8, 43],
];

/** Tables 13 and 14: Rs and Rsw of the bar classes, MPa. */
const STEEL: Readonly<Record<number, readonly [number, number]>> = { 240: [210, 170], 300: [260, 210], 400: [350, 280], 500: [435, 300], 600: [520, 300] };

export const RSC_MAX = 400, RSW_MAX = 300;

function concreteAt(b: number): readonly number[] {
  const first = CONCRETE[0]!, last = CONCRETE.at(-1)!;
  if (b <= first[0]) return first.map((x) => x * b / first[0]);
  if (b >= last[0]) return last;
  const i = CONCRETE.findIndex((r) => r[0] >= b - 1e-9);
  const hi = CONCRETE[i]!, lo = CONCRETE[i - 1]!, u = (b - lo[0]) / (hi[0] - lo[0]);
  return hi.map((x, k) => lo[k]! + u * (x - lo[k]!));
}

export interface TcvnMat extends SectionMat {
  /** Class B (cube) and the bars' characteristic strength, MPa. */
  B: number; rsn: number;
  /** Design strengths with γb1 and, upright, γb3 on Rb, MPa. */
  rb: number; rbt: number; rbSer: number; rbtSer: number; eb: number;
  rs: number; rsc: number; rsw: number;
  /** x/h0 at which the steel yields as the concrete crushes (8.1.2.2). */
  xiR: number;
}

export function tcvnMat(m: Materials, upright = false): TcvnMat {
  const [, rb0, rbt0, rbSer, rbtSer, eb] = concreteAt(m.fc) as [number, number, number, number, number, number];
  const own = STEEL[Math.round(m.fy)];
  const rs = own?.[0] ?? Math.min(m.fy, 600) / 1.15;
  const rsw = own?.[1] ?? Math.min(0.8 * rs, RSW_MAX);
  const ecu = m.fc <= 60 ? 0.0035 : Math.max(0.0028, 0.0033 - 0.0005 * (m.fc - 70) / 30);
  const lambda = m.fc <= 60 ? 0.8 : 0.7;
  const rb = rb0 * GAMMA_B1 * (upright ? GAMMA_B3 : 1), rsc = Math.min(rs, RSC_MAX);
  const xdMax = 1 / (1 + rs / ES / Math.min(ecu, 0.0035));
  return {
    B: m.fc, rsn: m.fy, rb, rbt: rbt0 * GAMMA_B1, rbSer, rbtSer, eb: eb * 1000, rs, rsc, rsw,
    sigmaC: rb, lambda, law: { peak: rb, ec2: EPS_B1_RED, n: 1 }, ec2: 0.002, ecu: Math.min(ecu, 0.0035), fyd: rs, fydc: rsc, es: ES, xdMax, xiR: lambda * xdMax,
  };
}

/** Hooks and mandrels keep ACI 318's until the standard's own table is read. */
export const TCVN_BENDS: BendRules = { ...ACI_BENDS, clause: 'ACI 318-19 §25.3' };

const smooth = (t: TcvnMat): boolean => t.rsn < 300 - 1e-9;

/** Rbond = η1·η2·Rbt (10.3.5), MPa. */
export const bondOf = (t: TcvnMat, dia: number): number => (smooth(t) ? 1.5 : 2.5) * (dia <= 32 ? 1 : 0.9) * t.rbt;

/** L0,an = Rs·As/(Rbond·us) (10.3.5), m. */
export const l0anOf = (t: TcvnMat, dia: number): number => (dia / 4000) * t.rs / bondOf(t, dia);

/** Straight anchorage (10.3.5): α1 = 1 in tension, 0.75 in compression; never under 0.3·L0,an, 15·Ø or 200 mm. */
export const lanOf = (t: TcvnMat, dia: number, tension = true): number => {
  const l0 = l0anOf(t, dia);
  return Math.max((tension ? 1 : 0.75) * l0, 0.3 * l0, 15 * dia / 1000, 0.2);
};

/** α2 of a lap (10.3.6) by the share spliced in one section: 1.2 to 2.0 in tension, 0.9 to 1.2 in compression, from half the bars to all of them. */
export function alpha2(share: number, tension: boolean): number {
  const u = Math.min(1, Math.max(0, (share - 0.5) / 0.5));
  return tension ? 1.2 + 0.8 * u : 0.9 + 0.3 * u;
}

/** Ll = α2·L0,an (10.3.6), never under 0.4·α2·L0,an, 20·Ø or 250 mm, m. */
export const lapOf = (t: TcvnMat, dia: number, tension: boolean, share = 1): number => {
  const l = alpha2(share, tension) * l0anOf(t, dia);
  return Math.max(l, 20 * dia / 1000, 0.25);
};

/** ea (8.1.2.2): the largest of ℓ/600, h/30 and 10 mm, m. */
export const accidentalEccentricity = (h: number, length: number): number => Math.max(length / 600, h / 30, 0.01);

/** μs,min of each face (10.3.3): 0.1 % up to ℓ0/i = 17, 0.25 % from 87. */
export const muMin = (slenderness: number): number => 0.001 + 0.0015 * Math.min(1, Math.max(0, (slenderness - 17) / 70));

/** Mcr = 1.3·W·Rbt,ser (8.2.2), kN·m, W in m³. */
export const mcrcOf = (t: TcvnMat, w: number): number => 1.3 * w * t.rbtSer * 1000;
