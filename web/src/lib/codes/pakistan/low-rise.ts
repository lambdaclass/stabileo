import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';
import { msg, round } from '../message';
import { MPH } from '../asce7/refs';
import { PK_ADAPTER, WIND_DEFAULTS, type PkWindInput } from './inputs';
import { G_RIGID, KD, MIN_ROOF_KNM2, MIN_WALL_KNM2, REF, basicSpeed, designPressure, groundElevationKe, kz, velocityPressure, wallCp, windInputRefusal } from './bcp-wind';

export function pkLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[PK_ADAPTER.wind] ?? {}) as PkWindInput;
  const refusal = windInputRefusal(wi);
  if (refusal) return { blocked: [refusal] };
  const speed = basicSpeed(wi)!;
  const w = { V: speed.v, exposure: wi.exposure ?? WIND_DEFAULTS.exposure, kzt: wi.kzt ?? WIND_DEFAULTS.kzt, ke: wi.groundElevationM !== undefined ? groundElevationKe(wi.groundElevationM) : 1 };
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(Math.max(z, 0), w) / 1000;
  const { cases, cuts } = directionalCases(b, { h, q, leeward: wallCp(b.alongM / Math.max(b.acrossM, 1e-9)).leeward, pressure: designPressure });
  return {
    cases, cuts, minimum: { wall: MIN_WALL_KNM2, roof: MIN_ROOF_KNM2 }, q: q(h), heightM: h,
    derivation: [
      msg(`loads.pk.wind.derivation.${speed.region}`, { v: round(speed.v, 2), mph: round(speed.v / MPH, 1) }),
      msg('loads.pk.wind.derivation.qh', {
        exposure: w.exposure, h: round(h, 2), kh: round(kz(h, w.exposure), 3), kzt: round(w.kzt, 3), kd: KD, ke: round(w.ke, 3), qh: round(1000 * q(h), 0), g: G_RIGID, gcpi: internalPressureCoefficient(b.enclosure),
      }),
    ],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [], refs: [REF.speed, REF.qz, REF.kz, REF.kd, REF.g, REF.gcpi, REF.cp, REF.p, REF.min],
  };
}
