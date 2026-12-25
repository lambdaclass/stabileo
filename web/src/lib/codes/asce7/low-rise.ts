import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { ADAPTER, WIND_DEFAULTS, type Asce7WindInput } from './inputs';
import { MPH } from './refs';
import { G_RIGID, KD_BUILDING, MIN_ROOF_KNM2, MIN_WALL_KNM2, REF, designPressure, gcpi, groundElevationKe, kz, velocityPressure, wallCp } from './wind';

export function asce7LowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[ADAPTER.wind] ?? {}) as Asce7WindInput;
  if (!(wi.V! > 0)) return { blocked: [msg('loads.asce7.wind.blocked.noSpeed')] };
  const w = {
    V: wi.V!, exposure: wi.exposure ?? WIND_DEFAULTS.exposure, kzt: wi.kzt ?? WIND_DEFAULTS.kzt,
    ke: wi.ke ?? (wi.groundElevationM !== undefined ? groundElevationKe(wi.groundElevationM) : 1),
  };
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(Math.max(z, 0), w) / 1000;
  const { cases, cuts } = directionalCases(b, { h, q, leeward: wallCp(b.alongM / Math.max(b.acrossM, 1e-9)).leeward, pressure: designPressure });
  return {
    cases, cuts, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 }, q: q(h), heightM: h,
    derivation: [msg('loads.asce7.wind.derivation.qh', {
      v: round(w.V, 2), mph: round(w.V / MPH, 1), exposure: w.exposure, h: round(h, 2), kh: round(kz(h, w.exposure), 3), kzt: round(w.kzt, 3), ke: round(w.ke, 3),
      qh: round(1000 * q(h), 0), kd: KD_BUILDING, g: G_RIGID, gcpi: gcpi(b.enclosure),
    })],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [], refs: [REF.qz, REF.kz, REF.kd, REF.g, REF.gcpi, REF.cp, REF.p, REF.min],
  };
}
