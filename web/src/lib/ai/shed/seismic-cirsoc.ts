import { SIMULTANEITY_F1, SIMULTANEITY_F2, designSpectrum, isBlocked, type DestinationGroup, type SeismicZone, type SiteClass } from '../../codes/cirsoc103/spectrum';
import { designPeriod, designSeismicCoefficient } from '../../codes/cirsoc103/static-method';
import { findBehaviour } from '../../codes/cirsoc103/behaviour';
import { msg, type EngineMessage } from '../../codes/message';
import type { LoadPlan } from '../../engine/loads/load-plan';

export const INPRES = 'inpres103-2018';

/** Tabla 5.1 rows a light steel shed stands on: frames across, concentric braces along. */
export const SHED_SYSTEMS = { across: 'steel_moment_ordinary', along: 'steel_braced_concentric_ordinary' } as const;

export interface InpresSite { zone: SeismicZone; site: SiteClass; destinationGroup: DestinationGroup }

/** The share of the snow in the mass: a roof that keeps it, the larger of Tabla 3.3's two. */
export const SNOW_SHARE = SIMULTANEITY_F2.retaining;

export type CirsocCoefficient =
  | { none: EngineMessage; assumed: boolean }
  | { blocked: EngineMessage }
  | { c: number; r: number; derivation: EngineMessage[]; detail: NonNullable<LoadPlan['seismic']> };

/** INPRES-CIRSOC 103's static coefficient of the shed, or why there is no earthquake to load. */
export function inpresCoefficient(site: InpresSite, ridgeM: number): CirsocCoefficient {
  if (site.zone === 0) {
    if (site.destinationGroup === 'Ao') return { none: msg('seismic.blocked.zone0'), assumed: false };
    return ridgeM > 12 ? { none: msg('ai.site.zone0Tall'), assumed: false } : { none: msg('ai.site.zone0'), assumed: true };
  }
  const spectrum = designSpectrum({ zone: site.zone, site: site.site });
  if (isBlocked(spectrum)) return { blocked: spectrum.blocked };
  const r = Math.min(findBehaviour(SHED_SYSTEMS.across)?.r ?? 3, findBehaviour(SHED_SYSTEMS.along)?.r ?? 3);
  const period = designPeriod({ heightM: ridgeM, system: 'steelMomentFrame' }, spectrum.as);
  const c = designSeismicCoefficient({ spectrum, group: site.destinationGroup, r, t: period.t });
  return {
    c: c.c, r, derivation: [period.derivation, ...c.derivation],
    detail: {
      source: 'cirsoc103', stories: [], zone: spectrum.zone, spectralType: spectrum.type, ca: spectrum.ca, cv: spectrum.cv, t1: spectrum.t1, t2: spectrum.t2, t3: spectrum.t3,
      t: period.t, ta: period.ta, periodCapped: period.capped, r, gammaR: c.gammaR, c: c.c, floorApplied: c.floorApplied, f1: SIMULTANEITY_F1.exceptional,
    },
  };
}
