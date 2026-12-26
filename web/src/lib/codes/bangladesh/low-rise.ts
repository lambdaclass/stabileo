import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { BD_ADAPTER, WIND_DEFAULTS, categoryOf, type BdBasisInput, type BdWindInput } from './inputs';
import { G_RIGID, IMPORTANCE, KD, MIN_KNM2, REF, basicSpeed, designPressure, kz, velocityPressure, wallCp, windInputRefusal } from './bnbc-wind';
import { internalPressureCoefficient } from '../cirsoc102/wind';

export function bdLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[BD_ADAPTER.wind] ?? {}) as BdWindInput;
  const refusal = windInputRefusal(wi, (codeInputs[BD_ADAPTER.basis] ?? {}) as BdBasisInput);
  if (refusal) return { blocked: [refusal] };
  const speed = basicSpeed(wi)!;
  const category = categoryOf({ codeInputs });
  const w = { V: speed.v, exposure: wi.exposure ?? WIND_DEFAULTS.exposure, kzt: wi.kzt ?? WIND_DEFAULTS.kzt, importance: IMPORTANCE[category] };
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(Math.max(z, 0), w) / 1000;
  const { cases, cuts } = directionalCases(b, { h, q, leeward: wallCp(b.alongM / Math.max(b.acrossM, 1e-9)).leeward, pressure: designPressure });
  return {
    cases, cuts, minimum: { wall: MIN_KNM2, roof: MIN_KNM2 }, q: q(h), heightM: h,
    derivation: [
      msg(speed.from === 'location' ? 'loads.bd.wind.derivation.location' : 'loads.bd.wind.derivation.typed', { location: wi.location ?? '', v: round(speed.v, 1) }),
      msg('loads.bd.wind.derivation.qh', {
        category, i: w.importance, exposure: w.exposure, h: round(h, 2), kh: round(kz(h, w.exposure), 3), kzt: round(w.kzt, 3), kd: KD, qh: round(1000 * q(h), 0), g: G_RIGID, gcpi: internalPressureCoefficient(b.enclosure),
      }),
    ],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [], refs: [REF.speed, REF.importance, REF.qz, REF.kz, REF.kd, REF.g, REF.gcpi, REF.cp, REF.p, REF.min],
  };
}
