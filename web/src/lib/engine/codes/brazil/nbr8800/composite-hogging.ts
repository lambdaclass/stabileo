/** Composite beams over a support by NBR 8800:2024: the bars of the slab with the steel shape (L.2.4), lateral-distortional buckling (L.2.5) and cracking (L.5). */
import { concreteModulus } from '../../../../data/non-metal-grades';
import type { HoggingSlab, SteelShape } from '../../../design/materials/composite';
import type { BeamSpec } from './composite-beam';
import { E_STEEL, GAMMA_S } from './composite-column';
import { chiOf, GAMMA_A1 } from './section';

/** CA-50 of NBR 7480 and NBR 6118. */
export const FYS = 500, E_BAR = 210000;
const GAMMA_1 = { bar: 1, steel: 1 }, DESIGN = { bar: GAMMA_S, steel: GAMMA_A1 };

export interface HoggingMoment { M: number; T: number; pna: number; web: number }

/** L.2.4.1.3, kN·m; `pna` from the underside and `web` twice the compressed web over its thickness. The fillets are left out. */
export function hoggingMoment(s: SteelShape, h: HoggingSlab, by = DESIGN): HoggingMoment {
  const tf = s.tf!, tw = s.tw!, hw = s.h - 2 * tf, fy = s.fy * 1e3 / by.steel;
  const flange = s.b * tf, area = 2 * flange + hw * tw, T = Math.min(h.as * FYS * 1e3 / by.bar, area * fy);
  const Ac = (area + T / fy) / 2;
  const pna = Ac <= flange ? Ac / s.b : Ac <= flange + hw * tw ? tf + (Ac - flange) / tw : s.h - (area - Ac) / s.b;
  const below = (y0: number, y1: number, b: number) => { const cut = Math.min(Math.max(pna, y0), y1); return b * ((pna - y0) ** 2 - (pna - cut) ** 2 + (y1 - pna) ** 2 - (cut - pna) ** 2) / 2; };
  const M = T * (s.h + h.y - pna) + fy * (below(0, tf, s.b) + below(tf, tf + hw, tw) + below(tf + hw, s.h, s.b));
  return { M, T, pna, web: 2 * Math.max(0, Math.min(pna, tf + hw) - tf) / tw };
}

export const flangeLimit = (fy: number): number => 0.38 * Math.sqrt(E_STEEL / fy);
export const webLimit = (fy: number): number => 3.76 * Math.sqrt(E_STEEL / fy);

export interface Distortional { lambda: number; chi: number }

/** The simplified λdist of L.2.5.7 and its reduction; `C` = 1 is the least value of Tables L.1 to L.3. */
export function distortional(s: SteelShape, C = 1): Distortional {
  const h0 = s.h - s.tf!, tw = s.tw!, tf = s.tf!;
  const lambda = 2 * Math.sqrt(1 + tw * h0 / (4 * s.b * tf)) * ((s.fy / (E_STEEL * C)) ** 2 * (h0 / tw) ** 3 * (tf / s.b)) ** 0.25;
  return { lambda, chi: lambda <= 0.4 ? 1 : chiOf(lambda) };
}

export interface CrackedSection { I: number; y: number; Wbottom: number; Wbar: number }

/** L.1.2.2.1: the shape and the bars, m⁴ and m³ of steel, `y` from the underside. `Wbar` gives the stress of the bars themselves. */
export function crackedSection(s: SteelShape, h: HoggingSlab): CrackedSection {
  const n = E_BAR / E_STEEL, bars = n * h.as, at = s.h + h.y;
  const y = (s.a * s.h / 2 + bars * at) / (s.a + bars);
  const I = s.iy + s.a * (y - s.h / 2) ** 2 + bars * (at - y) ** 2;
  return { I, y, Wbottom: I / y, Wbar: I / (at - y) / n };
}

/** kc of L.5.2.2, from the uncracked section without bars and without creep. */
export function crackingFactor(s: SteelShape, spec: BeamSpec): number {
  const slab = spec.bEff * spec.tc * concreteModulus('BR', spec.fc) / E_STEEL, mid = s.h + (spec.deck?.hF ?? 0) + spec.tc / 2;
  const y0 = mid - (s.a * s.h / 2 + slab * mid) / (s.a + slab);
  return Math.min(1, 1 / (1 + spec.tc / (2 * y0)) + 0.3);
}

export const fctm = (fck: number): number => 0.3 * fck ** (2 / 3);

/** The least bars of L.5.2 under imposed strains, m², for a crack width `wk` in mm. */
export function leastBars(s: SteelShape, spec: BeamSpec, h: HoggingSlab, wk: number): { as: number; sigma: number; kc: number } {
  const sigma = Math.min(FYS, 416 * wk ** 0.6 * Math.sqrt(spec.fc / (h.d * 1e3))), kc = crackingFactor(s, spec);
  return { as: 0.9 * 0.8 * kc * 3 * spec.bEff * spec.tc / sigma, sigma, kc };
}

/** The crack width of L.5.3.1, mm, under a bar stress in MPa, the bars spread over the effective width. */
export function crackWidth(spec: BeamSpec, h: HoggingSlab, sigma: number): number {
  const bar = Math.PI * h.d ** 2 / 4, reach = 7.5 * h.d, spacing = spec.bEff * bar / h.as, hF = spec.deck?.hF ?? 0;
  const around = Math.min(2 * reach, spacing) * (Math.min(reach, Math.max(h.d / 2, hF + spec.tc - h.y)) + Math.min(reach, Math.max(h.d / 2, h.y - hF)));
  const k = h.d * 1e3 / (12.5 * 2.25) * sigma / E_BAR;
  return Math.min(k * 3 * sigma / fctm(spec.fc), k * (4 * around / bar + 45));
}

export const nominalHogging = (s: SteelShape, h: HoggingSlab): HoggingMoment => hoggingMoment(s, h, GAMMA_1);
