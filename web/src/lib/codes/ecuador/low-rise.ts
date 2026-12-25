import { slopeBeyond, type LowRiseBuilding, type LowRiseWindResult, type RoofPlace } from '../families/low-rise-wind';
import { msg, round } from '../message';
import { EC_ADAPTER, WIND_DEFAULTS, type NecWindInput } from './inputs';
import { MIN_SPEED, pressureKNm2 } from './nec-wind';
import { NEC_CG } from './refs';

/** Tabla 6: slopes of up to 15°, and from there to 60°, each with two windward values. */
const WINDWARD_ROOF = { shallow: [0, 0.3], steep: [0.3, 0.7] } as const;
const LEEWARD = -0.6;
const SHALLOW = 15, STEEPEST = 60;

export function necLowRise(b: LowRiseBuilding, codeInputs: Readonly<Record<string, unknown>>): LowRiseWindResult {
  const wi = (codeInputs[EC_ADAPTER.wind] ?? {}) as NecWindInput;
  const given = wi.speed ?? WIND_DEFAULTS.speed;
  if (!(given > 0)) return { blocked: [msg('loads.nec.wind.blocked.speed')] };
  if (slopeBeyond(b.slopeDeg, STEEPEST)) return { blocked: [msg('ai.site.windSlope', { slope: round(b.slopeDeg, 1), limit: STEEPEST })] };
  const speed = Math.max(given, MIN_SPEED), exposure = wi.exposure ?? WIND_DEFAULTS.exposure;
  const density = wi.density ?? WIND_DEFAULTS.density, ce = wi.ce ?? WIND_DEFAULTS.ce;
  const q = (z: number) => pressureKNm2(speed, exposure, Math.max(z, 0), density, ce);
  const top = q(b.ridgeM);
  const values = slopeBeyond(b.slopeDeg, SHALLOW) ? WINDWARD_ROOF.steep : WINDWARD_ROOF.shallow;
  const make = (nameKey: string, windwardRoof: number) => ({
    nameKey, nameParams: { cpi: '0' }, windward: (z: number) => WIND_DEFAULTS.windward * q(z), leeward: () => LEEWARD * top, side: () => LEEWARD * top,
    roof: (p: RoofPlace) => top * (p.slope === 'windward' ? windwardRoof : LEEWARD),
  });
  return {
    cases: b.wind === 'along' ? [make('autoLoad.windRoofUplift', LEEWARD)] : [make('autoLoad.windRoofUplift', values[0]), make('autoLoad.windRoofWindwardDown', values[1])],
    cuts: {}, q: top, heightM: b.ridgeM,
    derivation: [
      msg(given < MIN_SPEED ? 'loads.nec.wind.derivation.speedRaised' : 'loads.nec.wind.derivation.speed', { given: round(given, 2), v: round(speed, 2), min: MIN_SPEED, exposure, density, ce }),
      msg('ai.site.windTop', { q: round(top, 3), h: round(b.ridgeM, 2) }),
    ],
    assumptions: [...(wi.ce === undefined ? [msg('loads.nec.wind.assumption.ce')] : []), msg('ai.site.windParallelByAnalogy', { c: LEEWARD })],
    notCovered: [msg('ai.site.windNoInternal')],
    refs: [NEC_CG('Tabla 5', 'coeficiente de corrección σ'), NEC_CG('3.2.4 c', 'cálculo de la presión del viento'), NEC_CG('Tabla 6', 'factor de forma cf')],
  };
}
