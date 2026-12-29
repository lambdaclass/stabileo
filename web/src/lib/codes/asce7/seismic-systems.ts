import { FT } from '../../code-profiles/units';

export interface SeismicSystem { r: number; omega0: number; cd: number }

export type Sdc = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
type HeightLimits = Readonly<Record<Exclude<Sdc, 'A'>, number | 'NL' | 'NP'>>;
const unlimited: HeightLimits = { B: 'NL', C: 'NL', D: 'NL', E: 'NL', F: 'NL' };
const throughC: HeightLimits = { ...unlimited, D: 'NP', E: 'NP', F: 'NP' };
const bracedOrWall: HeightLimits = { ...unlimited, D: 160, E: 160, F: 100 };

export const SYSTEMS: Readonly<Record<string, SeismicSystem & { limits: HeightLimits }>> = Object.freeze({
  steelSMF: { r: 8, omega0: 3, cd: 5.5, limits: unlimited },
  steelIMF: { r: 4.5, omega0: 3, cd: 4, limits: { ...throughC, D: 35 } },
  steelOMF: { r: 3.5, omega0: 3, cd: 3, limits: throughC },
  concreteSMF: { r: 8, omega0: 3, cd: 5.5, limits: unlimited },
  concreteIMF: { r: 5, omega0: 3, cd: 4.5, limits: throughC },
  concreteOMF: { r: 3, omega0: 3, cd: 2.5, limits: { ...throughC, C: 'NP' } },
  steelEBF: { r: 8, omega0: 2, cd: 4, limits: bracedOrWall },
  steelSCBF: { r: 6, omega0: 2, cd: 5, limits: bracedOrWall },
  steelOCBF: { r: 3.25, omega0: 2, cd: 3.25, limits: { ...throughC, D: 35, E: 35 } },
  steelBRBF: { r: 8, omega0: 2.5, cd: 5, limits: bracedOrWall },
  specialRCWallBearing: { r: 5, omega0: 2.5, cd: 5, limits: bracedOrWall },
  ordinaryRCWallBearing: { r: 4, omega0: 2.5, cd: 4, limits: throughC },
  specialRCWallFrame: { r: 6, omega0: 2.5, cd: 5, limits: bracedOrWall },
  ordinaryRCWallFrame: { r: 5, omega0: 2.5, cd: 4.5, limits: throughC },
  dualSMFSCBF: { r: 7, omega0: 2.5, cd: 5.5, limits: unlimited },
  dualSMFSpecialRCWall: { r: 7, omega0: 2.5, cd: 5.5, limits: unlimited },
  steelNotDetailed: { r: 3, omega0: 3, cd: 3, limits: throughC },
});

/** `limitM` turns a limit of the table, ft, into the code's own in metres. */
export function systemPermitted(key: string, category: Sdc, baseM: number, topM: number, limitM: (ft: number) => number = (ft) => ft * FT): boolean {
  if (category === 'A') return true;
  const limit = Object.hasOwn(SYSTEMS, key) ? SYSTEMS[key]!.limits[category] : undefined;
  return limit === 'NL' || typeof limit === 'number' && topM <= baseM + limitM(limit);
}
