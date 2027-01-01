import type { Fmt } from '../format';
import type { Step } from '../types';
import type { Mat } from './basis';

const KPA = 1000;

/** 7.3.1(5), Table 7.1N: the width allowed of reinforced concrete in every class but X0 and XC1, mm. */
export const CRACK_LIMIT = 0.3;
/** kt of (7.9) for the quasi-permanent combination, k1 of high bond bars, k2 of bending, and k3, k4 of (7.11). */
const KT = 0.4, K1 = 0.8, K2 = 0.5, K3 = 3.4, K4 = 0.425;

/** A cracked rectangle: `as` in m², `b`, `h`, `d` in m, `ms` in kN·m; bars of `dia` mm (φeq where they differ) under a cover of `c` mm, `s` mm between centres; `most` is the largest service moment the section ever takes, where it is known. */
export interface CrackSection { b: number; h: number; d: number; as: number; dia: number; c: number; s: number; ms: number; creep: number; most?: number }

export interface CrackWidth {
  sigma: number; x: number;
  /** hc,ef in mm and ρp,eff. */
  hc: number; rho: number;
  /** The bars are further apart than 5(c + φ/2): (7.14) in place of (7.11). */
  far: boolean;
  sr: number; strain: number; wk: number;
  /** No service moment brings the concrete to fctm (7.1(2)): there is no crack. */
  uncracked: boolean;
}

export function crackedState(ms: number, as: number, b: number, d: number, m: Mat, creep: number): { x: number; sigma: number } {
  if (!(as > 0)) return { x: 0, sigma: 0 };
  const ar = ((m.es / (m.ecm / (1 + creep))) * as) / (b * d);
  const x = ar * d * (Math.sqrt(1 + 2 / ar) - 1);
  return { x, sigma: ms > 0 ? ms / (as * (d - x / 3)) / KPA : 0 };
}

/** φeq of (7.12), mm. */
export function equivalentDia(groups: readonly { count: number; dia: number }[]): number {
  const n2 = groups.reduce((t, g) => t + g.count * g.dia * g.dia, 0), n1 = groups.reduce((t, g) => t + g.count * g.dia, 0);
  return n1 > 0 ? n2 / n1 : 0;
}

/** wk of 7.3.4 under the quasi-permanent moment, mm. */
export function crackWidth(s: CrackSection, m: Mat): CrackWidth {
  const { x, sigma } = crackedState(s.ms, s.as, s.b, s.d, m, s.creep);
  const hc = Math.min(2.5 * (s.h - s.d), (s.h - x) / 3, s.h / 2);
  const rho = s.as / (s.b * hc);
  const strain = Math.max((sigma - KT * (m.fctm / rho) * (1 + (m.es / m.ecm) * rho)) / m.es, (0.6 * sigma) / m.es);
  const far = s.s > 5 * (s.c + s.dia / 2) + 1e-6;
  const sr = far ? 1.3 * (s.h - x) * 1000 : K3 * s.c + (K1 * K2 * K4 * s.dia) / rho;
  const uncracked = s.most !== undefined && s.most <= (m.fctm * KPA * s.b * s.h ** 2) / 6;
  return { sigma, x, hc: hc * 1000, rho, far, sr, strain, uncracked, wk: uncracked ? 0 : sr * strain };
}

/** Of several layouts that all serve, the thickest bars within a tenth of the least steel. */
export function thickestOfLeast<T>(fit: readonly T[], area: (x: T) => number, dia: (x: T) => number): T {
  const least = Math.min(...fit.map(area));
  return fit.filter((x) => area(x) <= 1.1 * least + 1e-9).reduce((w, x) => (dia(x) > dia(w) ? x : w));
}

/** The memo of a width, past the line that gives σs. */
export function crackWidthSteps(r: CrackWidth, bars: { c: number; dia: number; s: number }, f: Fmt): Step[] {
  if (r.uncracked) return [{ label: 'rcSheets.ec2.s.crackNone', formula: 'Mser ≤ fctm·b·h²/6 (7.1(2))', value: '', ok: true }];
  return [
    { label: 'rcSheets.ec2.s.crackArea', formula: `hc,ef = min(2.5(h − d); (h − x)/3; h/2) = ${f(r.hc, 0)} mm; ρp,eff = As/(b·hc,ef) (7.10)`, value: `${f(r.rho * 100, 2)} %` },
    { label: 'rcSheets.ec2.s.crackSpacing', formula: r.far ? `s = ${f(bars.s, 0)} mm > 5(c + φ/2): sr,max = 1.3(h − x) (7.14)` : `sr,max = 3.4·c + 0.425·k1·k2·φ/ρp,eff; c = ${f(bars.c, 0)} mm, φ = ${f(bars.dia, 0)} mm, k1 = 0.8, k2 = 0.5 (7.11)`, value: `${f(r.sr, 0)} mm` },
    { label: 'rcSheets.ec2.s.crackStrain', formula: 'εsm − εcm = [σs − 0.4·fctm/ρp,eff·(1 + Es/Ecm·ρp,eff)]/Es ≥ 0.6·σs/Es (7.9)', value: `${f(r.strain * 1000, 2)} ‰` },
    { label: 'rcSheets.ec2.s.crackWidth', formula: `wk = sr,max·(εsm − εcm) ≤ ${f(CRACK_LIMIT, 1)} mm (7.8)`, value: `${f(r.wk, 2)} mm`, ok: r.wk <= CRACK_LIMIT + 1e-6 },
  ];
}
