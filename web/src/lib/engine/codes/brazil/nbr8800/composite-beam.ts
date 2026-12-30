/** Composite beams by NBR 8800:2024 Annex L: the plastic moment, the degree of interaction and the slab's longitudinal shear. */
import { compositeBeamMoment, studFactors, type CompositeSpec, type SteelShape } from '../../../design/materials/composite';
import { concreteModulus } from '../../../../data/non-metal-grades';
import { E_STEEL, etaC, GAMMA_C, GAMMA_S } from './composite-column';
import { GAMMA_A1 } from './section';

export type BeamSpec = Extract<CompositeSpec, { kind: 'beam' }>;
const GAMMA_CS = 1.25;

/** QRd of L.4.2.1, kN. */
export function studStrength(studs: NonNullable<BeamSpec['studs']>, fck: number, deck?: BeamSpec['deck']): number {
  const area = Math.PI * (studs.d * 1e3) ** 2 / 4, { rg, rp } = studFactors(deck);
  return Math.min(0.5 * area * Math.sqrt(fck * concreteModulus('BR', fck)), rg * rp * area * studs.fu) / GAMMA_CS / 1e3;
}

export interface BeamStrength { Mrd: number; Fhd: number; sumQ: number; eta: number; a: number; pnaInSlab: boolean; Qrd: number; fcd: number }

/** MRd of L.2.3.1.1 for a simply supported beam (βvm = 1), h/tw within 3.76·√(E/fy). */
export function beamStrength(s: SteelShape, spec: BeamSpec): BeamStrength {
  const fyd = s.fy / GAMMA_A1, fcd = etaC(spec.fc) * spec.fc / GAMMA_C;
  const concrete = 0.85 * fcd * spec.bEff * spec.tc * 1e3, Fhd = Math.min(s.a * fyd * 1e3, concrete);
  const Qrd = spec.studs ? studStrength(spec.studs, spec.fc, spec.deck) : 0, sumQ = spec.studs ? Qrd * spec.studs.count : Infinity;
  const { mn, a, pnaInSlab } = compositeBeamMoment({ ...s, fy: fyd }, { ...spec, fc: fcd }, Math.min(concrete, sumQ));
  return { Mrd: mn, Fhd, sumQ, eta: Math.min(1, sumQ / Fhd), a, pnaInSlab, Qrd, fcd };
}

/** The least degree of interaction of L.2.3.1.1.2 for equal flanges, `cp` at its larger value, that of shored construction. */
export function leastInteraction(fy: number, Le: number, use: number): number {
  const cr = Math.min(1, Math.max(0.7, use)), eta0 = 1 - E_STEEL / (580 * fy) * (0.75 - 0.03 * Le);
  return Math.min(1, Math.max(cr * cr * eta0, 0.4 * cr));
}

/** νSd and νRd of L.1.3.4 on the planes a-a beside the studs, kN/m; `asT` is all the steel crossing one plane, m²/m. */
export function slabShear(b: BeamStrength, spec: BeamSpec, bf: number, Lm: number, asT: number, fys: number): { v: number; vrd: number } {
  const v = Math.max(0, Math.min(b.sumQ, b.Fhd) - 0.85 * b.fcd * 1e3 * bf * spec.tc) / Lm;
  return { v, vrd: slabShearStrength(spec, b.fcd, asT, fys) };
}

/** νRd of L.1.3.4, kN/m. */
export function slabShearStrength(spec: BeamSpec, fcd: number, asT: number, fys: number): number {
  const planes = 2 * spec.tc, fctk = 0.21 * spec.fc ** (2 / 3);
  return 1e3 * Math.min(0.6 * planes * fctk / GAMMA_C + 2 * asT * fys / GAMMA_S, 0.2 * planes * fcd);
}
