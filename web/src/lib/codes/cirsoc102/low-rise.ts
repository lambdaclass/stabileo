import type { LowRiseBuilding, LowRiseCuts, LowRiseWind, LowRiseWindCase, RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { clause } from '../regulation';
import {
  CP_SIDE_WALL, CP_WINDWARD_WALL, G_RIGID, MIN_ROOF_KNM2, MIN_WALL_KNM2, cpLeewardWall, flatRoofCp, internalPressureCoefficient, roofCp, velocityPressure,
  type Exposure, type WindProject,
} from './wind';

export interface Cirsoc102Site { basicSpeed: number; exposure: Exposure; siteAltitudeM: number }

export const CIRSOC_WIND = 'cirsoc102-2025';

/** The h of the external coefficients: the eave's height on a roof below 10°, the mean roof height above. */
export const referenceHeight = (b: LowRiseBuilding): number => (b.slopeDeg < 10 ? b.eaveM : b.meanRoofM);

/**
 * The roof coefficients CIRSOC 102, ASCE 7 and NSR-10 share: by slope across a ridge of 10° or more,
 * by the distance from the windward edge otherwise. Each place has two values; the suction goes with
 * the internal pressure and the other with the internal suction.
 */
export function directionalRoof(b: LowRiseBuilding, h: number): { cp: (p: RoofPlace, gcpiSign: 1 | -1) => number; cuts: LowRiseCuts } {
  const hOverL = h / Math.max(b.alongM, 1e-9);
  const pitched = b.wind === 'across' && b.slopeDeg >= 10 ? roofCp(hOverL, b.slopeDeg) : null;
  const choose = (cps: readonly number[], sign: 1 | -1) => (sign > 0 ? Math.min(...cps) : Math.max(...cps));
  return {
    cp: (p, sign) => {
      if (pitched && p.slope !== 'along') return choose(p.slope === 'windward' ? pitched.windward : pitched.leeward, sign);
      return choose(flatRoofCp(hOverL, p.fromEdge, h).cp, sign);
    },
    cuts: b.wind === 'along' ? { fromEdge: [h / 2, h, 2 * h] } : {},
  };
}

export function directionalCases(b: LowRiseBuilding, o: { h: number; q: (z: number) => number; pressure: (q: number, qi: number, cp: number, gcpi: number) => number; leeward: number }): { cases: LowRiseWindCase[]; cuts: LowRiseCuts } {
  const roof = directionalRoof(b, o.h);
  const qh = o.q(o.h), gcpi = internalPressureCoefficient(b.enclosure);
  const cases = ([1, -1] as const).map((sign): LowRiseWindCase => {
    const at = (q: number, cp: number) => o.pressure(q, qh, cp, sign * gcpi);
    return {
      nameKey: sign > 0 ? 'autoLoad.windRoofUplift' : 'autoLoad.windRoofDown', nameParams: { cpi: `${sign > 0 ? '+' : '−'}${gcpi}` },
      windward: (z) => at(o.q(z), CP_WINDWARD_WALL), leeward: () => at(qh, o.leeward), side: () => at(qh, CP_SIDE_WALL),
      roof: (p) => at(qh, roof.cp(p, sign)),
    };
  });
  return { cases, cuts: roof.cuts };
}

export function cirsocLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWind {
  const site = codeInputs[CIRSOC_WIND] as Cirsoc102Site;
  const h = referenceHeight(b);
  const project: WindProject = {
    basicSpeed: site.basicSpeed, exposure: site.exposure, siteAltitudeM: site.siteAltitudeM, kzt: 1, kztSurveyed: false,
    structureKind: 'building', enclosure: b.enclosure, meanRoofHeight: h, L: b.alongM, B: b.acrossM, roofSlopeDeg: b.slopeDeg, rigid: true,
  };
  const q = (z: number) => velocityPressure(Math.max(z, 0), project) / 1000;
  const { cases, cuts } = directionalCases(b, {
    h, q, leeward: cpLeewardWall(b.alongM / Math.max(b.acrossM, 1e-9)),
    pressure: (qz, qi, cp, gcpi) => qz * G_RIGID * cp - gcpi * qi,
  });
  return {
    cases: cases.map((c, k) => ({ ...c, nameKey: 'autoLoad.windCase1Gcpi', nameParams: { v: site.basicSpeed, gcpi: k === 0 ? '+' : '−' } })),
    cuts, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 }, q: q(h), heightM: h,
    derivation: [msg('ai.site.windDerivation', { v: site.basicSpeed, exposure: site.exposure, h: round(h, 2), qh: round(q(h), 3) })],
    assumptions: [msg('ai.site.windRigid'), msg('ai.site.windCase1'), msg('loads.cirsoc102.assumed.kzt')],
    notCovered: [], refs: [clause('cirsoc-102', '2025', '2.4-1', 'presión de viento de diseño'), clause('cirsoc-102', '2025', '2.1.5', 'cargas de viento de diseño mínimas')],
  };
}
