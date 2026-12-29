/** Composite beams by NBR 8800:2024 in the elastic range: the homogenised section (L.1.2), the stresses (L.2.3.1.2) and the two stages of unshored construction (L.2.3.2). */
import { concreteModulus } from '../../../../data/non-metal-grades';
import type { SteelShape } from '../../../design/materials/composite';
import type { BeamSpec, BeamStrength } from './composite-beam';
import { E_STEEL } from './composite-column';

/** L.1.2.1: the modular ratio is taken three times under permanent and quasi-permanent actions. */
export const LONG_TERM_RATIO = 3;

export interface Homogenised { I: number; bottom: number; top: number; cracked: boolean; n: number }

/** L.1.2.1, m⁴ of steel; `bottom` and `top` are the distances from the neutral axis to the shape's underside and to the slab's top. */
export function homogenised(s: SteelShape, spec: BeamSpec, times = 1): Homogenised {
  const n = times * E_STEEL / concreteModulus('BR', spec.fc), width = spec.bEff / n;
  const slab = s.h + (spec.deck?.hF ?? 0), full = slab + spec.tc, area = width * spec.tc;
  const y = (s.a * s.h / 2 + area * (slab + spec.tc / 2)) / (s.a + area);
  if (y <= slab) {
    const I = s.iy + s.a * (y - s.h / 2) ** 2 + width * spec.tc ** 3 / 12 + area * (slab + spec.tc / 2 - y) ** 2;
    return { I, bottom: y, top: full - y, cracked: false, n };
  }
  const arm = full - s.h / 2, x = (Math.sqrt(s.a ** 2 + 2 * width * s.a * arm) - s.a) / width;
  return { I: s.iy + s.a * (arm - x) ** 2 + width * x ** 3 / 3, bottom: full - x, top: x, cracked: true, n };
}

export interface ElasticBeam { I: number; W: number; Wtop: number; n: number }

/** Ief of L.1.2.2.1 and Wef of L.2.3.1.2-b, with the root of ΣQRd/Fhd; `Wtop` is the slab's, in concrete. */
export function elasticBeam(s: SteelShape, spec: BeamSpec, strength: BeamStrength, times = 1): ElasticBeam {
  const tr = homogenised(s, spec, times), share = Math.sqrt(strength.eta), Wa = 2 * s.iy / s.h;
  return { I: s.iy + share * (tr.I - s.iy), W: Wa + share * (tr.I / tr.bottom - Wa), Wtop: tr.n * tr.I / tr.top, n: tr.n };
}

/** One section of the beam under one combination: the moment of the actions applied before the concrete hardens, and of the rest, kN·m. */
export interface StageMoment { comboName: string; x: number; before: number; after: number }

/** σ on the shape's underside, MPa: the first stage on the steel alone, the second on the composite section with its creep. */
export const undersideStress = (s: SteelShape, long: ElasticBeam, m: StageMoment): number => (m.before / (2 * s.iy / s.h) + m.after / long.W) / 1e3;

/** σ on the slab's top, MPa, with the short-term ratio, the one that loads the concrete most. */
export const slabStress = (short: ElasticBeam, m: StageMoment): number => m.after / short.Wtop / 1e3;

/** How much of the steel shape's own deflection remains under each kind of action. */
export function deflectionShares(s: SteelShape, spec: BeamSpec, strength: BeamStrength): { long: number; short: number; Ilong: number; Ishort: number } {
  const Ilong = elasticBeam(s, spec, strength, LONG_TERM_RATIO).I, Ishort = elasticBeam(s, spec, strength).I;
  return { long: s.iy / Ilong, short: s.iy / Ishort, Ilong, Ishort };
}
