import { directionalCases, referenceHeight } from '../cirsoc102/low-rise';
import type { LowRiseBuilding, LowRiseWindResult } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { CO_ADAPTER, WIND_DEFAULTS, groupOf, type NsrWindInput } from './inputs';
import { GUST, KD, MIN_KNM2, REGION_SPEED, UNSTUDIED_SPEED, WIND_IMPORTANCE, leewardCp, velocityPressure } from './nsr-wind';
import { NSR_B } from './refs';

export function nsrLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[CO_ADAPTER.wind] ?? {}) as NsrWindInput;
  if (wi.speed !== undefined && !(wi.speed > 0)) return { blocked: [msg('loads.nsr.wind.blocked.speed')] };
  const speed = wi.speed ?? (wi.region ? REGION_SPEED[wi.region] : UNSTUDIED_SPEED);
  const exposure = wi.exposure ?? WIND_DEFAULTS.exposure, kzt = wi.kzt ?? WIND_DEFAULTS.kzt;
  const group = groupOf({ codeInputs }), importance = WIND_IMPORTANCE[group];
  const h = referenceHeight(b);
  const q = (z: number) => velocityPressure(speed, exposure, Math.max(z, 0), kzt, importance);
  const { cases, cuts } = directionalCases(b, {
    h, q, leeward: leewardCp(b.alongM / Math.max(b.acrossM, 1e-9)), pressure: (qz, qi, cp, gcpi) => qz * GUST * cp - qi * gcpi,
  });
  return {
    cases, cuts, minimum: { wall: MIN_KNM2, roof: MIN_KNM2 }, q: q(h), heightM: h,
    derivation: [
      wi.speed !== undefined ? msg('loads.nsr.wind.derivation.speedGiven', { v: round(speed, 2) }) : wi.region ? msg('loads.nsr.wind.derivation.region', { region: wi.region, v: speed }) : msg('loads.nsr.wind.assumption.region', { v: speed }),
      msg('loads.nsr.wind.derivation.factors', { exposure, kzt, kd: KD, group, i: importance, g: GUST, qh: round(q(h), 3), h: round(h, 2) }),
    ],
    assumptions: [msg('ai.site.windOneCase')], notCovered: [],
    refs: [NSR_B('B.6.5.10', 'presión dinámica qz'), NSR_B('Figura B.6.5-3', 'coeficientes de presión externa Cp'), NSR_B('B.6.1.3.1', 'carga de viento de diseño mínima')],
  };
}
