/**
 * What each code asks of the bridge's reinforced concrete, behind the one interface every element
 * is designed through, and the combinations its forces are read in:
 *
 *   CIRSOC 802-2019 / AASHTO LRFD 2012   `rc.ts`: φ factors, the least reinforcement as a moment
 *                                        (5.7.3.3.2), crack control by spacing under Service I
 *                                        (5.7.3.4), stirrups with β = 2 (5.8.3.4.1), development
 *                                        and class B laps (5.11), shrinkage and temperature steel
 *                                        (5.10.8); Strength I and Service I of Table 3.4.1-1
 *   EN 1992-1-1 and EN 1992-2           `../ec2.ts`: γc 1.5, γs 1.15, αcc 0.85; As,min (9.2.1.1)
 *                                        and the crack steel (7.3.2); crack control by Table 7.3N
 *                                        under the quasi-permanent combination, wk 0.3 mm (EN
 *                                        1992-2 Table 7.101N); stirrups by the variable strut
 *                                        (6.2.3); anchorage and laps (8.4, 8.7); slab spacings
 *                                        (9.3.1.1); EN 1990 A2 (6.10), characteristic, frequent
 *                                        and quasi-permanent combinations
 */
import type { PartEnd, PartQ } from '../analysis';
import type { CaseKey } from '../generate';
import { bridgeTemperature } from '../codes';
import { anchorageEC, barStressEC, crackSpacingEC, crackSteelEC, fcd as fcdEC, fctm, flexureCapacityEC, flexureSteelEC, leastSteelEC, steelStressEC, stirrupsEC } from '../ec2';
import type { BridgeCode, BridgeSpec } from '../spec';
import { rulesFor } from '../../rc-sheets/codes';
import { ACI_BENDS } from '../../rc-sheets/bars';
import type { BendRules } from '../../rc-sheets/shape';
import type { SheetCode } from '../../rc-sheets/types';
import {
  crackSpacing, development, flexureCapacity, flexureSteel, hookDevelopment, lapLength, leastMoment, shrinkageSpacing, shrinkageSteel, stirrupSpacing,
} from './rc';

export type Article =
  | 'flexure' | 'least' | 'crack' | 'shear' | 'development' | 'hook' | 'lap' | 'distribution' | 'slabDistribution' | 'shrinkage' | 'skin' | 'deepGrid'
  | 'columnPM' | 'columnRho' | 'columnTies' | 'columnShear' | 'bearing' | 'bends' | 'strip' | 'bursting' | 'confinement' | 'transferTop' | 'stirrupZone'
  | 'pad' | 'uplift' | 'seat' | 'deckNegative' | 'robustness';

export interface Service { char: number; qp: number }

export interface RcRules {
  code: BridgeCode;
  /** The article, with its document, as the schedules cite it. */
  cite(a: Article): string;
  /** The steel a rectangle needs for `mu` (kN·m), with the code's least amount, m² (Infinity past the ductility limit); and the moment it is checked against. */
  flexure(mu: number, b: number, h: number, d: number, fc: number, fy: number, dia: number): { as: number; target: number };
  /** Design resistance of a singly reinforced rectangle, kN·m. */
  capacity(as: number, b: number, d: number, fc: number, fy: number): number;
  /** The largest bar spacing crack control allows under the service moments, m, and the steel stress it reads. */
  crack(ms: Service, as: number, b: number, d: number, h: number, fc: number, fy: number, exposure: 1 | 2): { stress: number; smax: number };
  /** The stirrup spacing a shear `vu` (kN) needs with legs `av` (m²), and whether the web crushes. */
  stirrups(vu: number, bw: number, d: number, h: number, fc: number, fy: number, av: number): { s: number; crushes: boolean };
  /** A straight bar's anchorage in tension, m; with a 90° hook where the side cover is `cover`. */
  development(dia: number, fy: number, fc: number, top?: boolean): number;
  hooked(dia: number, fy: number, fc: number, cover: number): number;
  lap(dia: number, fy: number, fc: number, top?: boolean): number;
  /** Bars across the main ones per metre of a slab under wheel loads, from the main steel given and the span (main bars across the traffic) `s` m. */
  distribution(main: number, s: number, b: number, h: number, d: number, fc: number, fy: number): number;
  /** The least steel of a surface each way, per metre, m²/m; and the spacing it may have. */
  surface(b: number, h: number, fc: number, fy: number, dia: number): number;
  surfaceSpacing(h: number): number;
  /** The largest spacing of a deck slab's main and distribution bars under wheel loads, m. */
  slabSpacing(h: number): { main: number; secondary: number };
  /** Skin steel on each side face of a beam `h` deep, m²/m, and its spacing; deep, the orthogonal grid. */
  skin(b: number, h: number, d: number, fc: number, fy: number, deep: boolean): { perMetre: number; smax: number } | null;
  /** The design bearing resistance of a pedestal loaded over A1 within A2, kN. */
  bearing(a1: number, a2: number, fc: number): number;
  bends: BendRules;
  sheet: SheetCode;
}

const AASHTO_ARTICLES: Record<Article, string> = {
  flexure: '5.7.3.2, 5.7.3.3.2', least: '5.7.3.3.2', crack: '5.7.3.4', shear: '5.8.3.4.1, 5.8.2.5, 5.8.2.7', development: '5.11.2.1.1', hook: '5.11.2.4.1',
  lap: '5.11.5.3.1', distribution: '9.7.3.2', slabDistribution: '5.14.4.1', shrinkage: '5.10.8', skin: '5.7.3.4', deepGrid: '5.6.3.6',
  columnPM: '5.7.4.5, 5.7.4.3', columnRho: '5.7.4.2', columnTies: '5.10.6.3', columnShear: '5.8.3.4.1', bearing: '5.7.5', bends: '5.10.2.3',
  strip: '4.6.2.1.3', bursting: '5.10.10.1', confinement: '5.10.10.2', transferTop: 'Tabla 5.9.4.1.2-1', stirrupZone: '5.8.2.5, 5.8.2.7, 5.8.3.4.3',
  pad: '14.7.6', uplift: '14.8.1', seat: '4.7.4.4', deckNegative: '5.7.3.2', robustness: '5.7.3.3.2',
};

const EC_ARTICLES: Record<Article, string> = {
  flexure: 'EN 1992-1-1 6.1, 9.2.1.1, 7.3.2', least: 'EN 1992-1-1 9.2.1.1', crack: 'EN 1992-2 7.3.1 Table 7.101N; EN 1992-1-1 7.3.3 Table 7.3N',
  shear: 'EN 1992-1-1 6.2.3, 9.2.2', development: 'EN 1992-1-1 8.4.3, 8.4.4', hook: 'EN 1992-1-1 8.4.4 Table 8.2', lap: 'EN 1992-1-1 8.7.3',
  distribution: 'EN 1992-1-1 9.3.1.1(2)', slabDistribution: 'EN 1992-1-1 9.3.1.1(2)', shrinkage: 'EN 1992-1-1 7.3.2', skin: 'EN 1992-1-1 7.3.3(3)',
  deepGrid: 'EN 1992-1-1 9.7', columnPM: 'EN 1992-1-1 5.8.8, 5.8.9', columnRho: 'EN 1992-1-1 9.5.2', columnTies: 'EN 1992-1-1 9.5.3',
  columnShear: 'EN 1992-1-1 6.2.3', bearing: 'EN 1992-1-1 6.7', bends: 'EN 1992-1-1 8.3', strip: 'EN 1991-2 4.3.2, 4.3.6',
  bursting: 'EN 1992-1-1 6.5.3, 2.4.2.2(3)', confinement: 'EN 1992-1-1 8.10.2', transferTop: 'EN 1992-1-1 7.3.2, Table 7.2N',
  stirrupZone: 'EN 1992-1-1 6.2.3, 9.2.2', pad: 'EN 1337-3', uplift: 'EN 1990 A2.4.1', seat: 'EN 1998-2 6.6.4', deckNegative: 'EN 1992-1-1 6.1', robustness: 'EN 1992-2 6.1(109), 6.1(110)',
};

const docOf = (code: BridgeCode) => (code === 'aashto' ? 'AASHTO LRFD 2012' : code === 'cirsoc801' ? 'CIRSOC 802' : '');

function aashto(code: BridgeCode): RcRules {
  const doc = docOf(code);
  return {
    code,
    cite: (a) => (a === 'strip' || a === 'seat' ? `${code === 'aashto' ? doc : 'CIRSOC 801'} ${AASHTO_ARTICLES[a]}` : a === 'pad' || a === 'uplift' ? `AASHTO LRFD 2012 ${AASHTO_ARTICLES[a]}` : `${doc} ${AASHTO_ARTICLES[a]}`),
    flexure: (mu, b, h, d, fc, fy) => { const target = leastMoment(Math.abs(mu), b, h, fc); return { as: flexureSteel(target, b, d, fc, fy), target }; },
    capacity: flexureCapacity,
    crack: (ms, as, b, d, h, fc, fy, exposure) => { const r = crackSpacing(Math.abs(ms.char), as, b, d, h, fc, fy, exposure); return { stress: r.fss, smax: r.smax }; },
    stirrups: (vu, bw, d, h, fc, fy, av) => { const r = stirrupSpacing(vu, bw, Math.max(0.9 * d, 0.72 * h), fc, fy, av); return { s: r.s, crushes: r.crushes }; },
    development: (dia, fy, fc, top) => development(dia, fy, fc, top),
    hooked: (dia, fy, fc) => hookDevelopment(dia, fy, fc),
    lap: (dia, fy, fc, top) => lapLength(dia, fy, fc, top),
    distribution: (main, s) => Math.min(0.67, 3840 / Math.sqrt(Math.max(300, s * 1000)) / 100) * main,
    surface: (b, h, _fc, fy) => shrinkageSteel(b, h, fy),
    surfaceSpacing: shrinkageSpacing,
    slabSpacing: (h) => ({ main: Math.min(1.5 * h, 0.45), secondary: Math.min(1.5 * h, 0.45) }),
    skin: (b, h, d, _fc, _fy, deep) => (deep ? { perMetre: 0.0015 * b, smax: Math.min(d / 4, 0.3) } : h > 0.9 ? { perMetre: Math.max(0, 0.001 * (d * 1000 - 760)) * 1e-3, smax: Math.min(d / 6, 0.3) } : null),
    bearing: (a1, a2, fc) => 0.7 * 0.85 * fc * a1 * Math.min(2, Math.sqrt(a2 / a1)) * 1000,
    bends: ACI_BENDS, sheet: 'aci318-19',
  };
}

const EUROCODE: RcRules = {
  code: 'eurocode',
  cite: (a) => EC_ARTICLES[a],
  flexure: (mu, b, h, d, fc, fy, dia) => ({ as: Math.max(flexureSteelEC(Math.abs(mu), b, d, fc, fy), leastSteelEC(b, d, fc, fy), crackSteelEC(b, h, fc, fy, dia)), target: Math.abs(mu) }),
  capacity: flexureCapacityEC,
  crack: (ms, as, b, d, _h, fc) => { const stress = steelStressEC(Math.abs(ms.qp), as, b, d, fc); return { stress, smax: crackSpacingEC(stress) }; },
  stirrups: (vu, bw, d, _h, fc, fy, av) => { const r = stirrupsEC(vu, bw, d, fc, fy, av); return { s: r.s, crushes: r.crushes }; },
  development: (dia, fy, fc, top) => anchorageEC(dia, fy, fc, top).lbd,
  hooked: (dia, fy, fc, cover) => (cover * 1000 > 3 * dia ? 0.7 : 1) * anchorageEC(dia, fy, fc).lbd,
  lap: (dia, fy, fc, top) => anchorageEC(dia, fy, fc, top).lap,
  distribution: (main, _s, b, _h, d, fc, fy) => Math.max(0.2 * main, leastSteelEC(b, d, fc, fy)),
  surface: (b, h, fc, fy, dia) => crackSteelEC(b, h, fc, fy, dia) / Math.max(1e-9, b),
  surfaceSpacing: (h) => Math.min(3 * h, 0.4),
  slabSpacing: (h) => ({ main: Math.min(2 * h, 0.25), secondary: Math.min(3 * h, 0.4) }),
  skin: (b, h, _d, fc, fy, deep) => {
    if (deep) return { perMetre: Math.max(0.001 * b, 150e-6), smax: Math.min(2 * b, 0.3) };
    if (h < 1) return null;
    return { perMetre: (0.4 * 0.5 * fctm(fc) * b) / (2 * fy), smax: crackSpacingEC(0.5 * barStressEC(16, fy)) };
  },
  bearing: (a1, a2, fc) => a1 * fcdEC(fc) * Math.min(3, Math.sqrt(a2 / a1)) * 1000,
  bends: rulesFor('en1992-1-1').bends, sheet: 'en1992-1-1',
};

export const rcRules = (code: BridgeCode): RcRules => (code === 'eurocode' ? EUROCODE : aashto(code));

const DEAD: CaseKey[] = ['DC1', 'DC2', 'DC3'];

export type Combination = 'uls' | 'char' | 'freq' | 'qp';

/**
 * A force at a member's end in a combination, on the side `side` of it. CIRSOC 801 / AASHTO:
 * Strength I (γDC 1.25 / 0.90, γDW 1.50 / 0.65, γLL and braking 1.75, γTU 0.50) and Service I for
 * 'char', 'freq' and 'qp' alike. EN 1990 A2 (Tables A2.1, A2.4(B), set B): the worst of gr1a
 * leading (LM1 characteristic with temperature at ψ0 0.6), gr2 leading (LM1 frequent with braking)
 * and temperature leading (LM1 at ψ0); γG 1.35 / 1.00, γQ 1.35 on traffic and 1.50 on temperature;
 * frequent with ψ1 (traffic, temperature 0.6) and quasi-permanent with ψ2 (traffic 0, temperature 0.5).
 */
export function combine(spec: Pick<BridgeSpec, 'code' | 'loads'>): (e: PartEnd, q: PartQ, side: 1 | -1, c: Combination) => number {
  const t = bridgeTemperature(spec), ec = spec.code === 'eurocode';
  return (e, q, side, c) => {
    const v = (k: CaseKey) => e.dead[k]?.[q] ?? 0;
    const dc = DEAD.reduce((n, k) => n + v(k), 0), dw = v('DW'), ps = v('PS') + v('PSLT');
    const env = e.ll[q] ?? { max: 0, min: 0 };
    const ll = side > 0 ? Math.max(0, env.max) : Math.min(0, env.min);
    const fr = side > 0 ? Math.max(0, env.freqMax ?? env.max) : Math.min(0, env.freqMin ?? env.min);
    const br = side * Math.abs(v('BR'));
    const tv = v('TU'), tu = side * Math.max(side * tv * t.rise, -side * tv * t.fall);
    if (!ec) {
      if (c !== 'uls') return dc + dw + ps + ll + br + tu;
      return (dc * side > 0 ? 1.25 : 0.9) * dc + (dw * side > 0 ? 1.5 : 0.65) * dw + ps + 1.75 * ll + 1.75 * br + 0.5 * tu;
    }
    const g = dc + dw + ps;
    const pick = (...xs: number[]) => (side > 0 ? Math.max(...xs) : Math.min(...xs));
    if (c === 'qp') return g + 0.5 * tu;
    if (c === 'freq') return g + pick(fr + 0.5 * tu, 0.6 * tu);
    if (c === 'char') return g + pick(ll + 0.6 * tu, fr + br + 0.6 * tu, tu + fr);
    const gu = dc * (dc * side > 0 ? 1.35 : 1) + dw * (dw * side > 0 ? 1.35 : 1) + ps;
    return gu + pick(1.35 * ll + 1.5 * 0.6 * tu, 1.35 * (fr + br) + 1.5 * 0.6 * tu, 1.5 * tu + 1.35 * fr);
  };
}
