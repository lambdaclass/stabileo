/**
 * The forces the steel design reads: the combinations on hand, or, under NBR 8800, those of its
 * stability analysis (4.10) while it still describes the model. Deflections never read them: the
 * stiffness there is reduced.
 */
import { regulationsStore } from './regulations.svelte';
import { directAnalysis } from './direct-analysis.svelte';
import { activePerCombo3D, stationDemandBasis } from './active-results';
import type { JointCodeId } from '../connection/provisions';

export const usesNbrStability = (): boolean => regulationsStore.roles.steel.adapterId === 'nbr8800-2024';

export function stabilityForces() {
  return usesNbrStability() && directAnalysis.settings.method === 'nbr8800' ? directAnalysis.forces() : null;
}

export function steelDemandBasis(): ReturnType<typeof stationDemandBasis> {
  const basis = stationDemandBasis();
  const forces = basis.withheld ? null : stabilityForces();
  return forces ? { ...basis, perCombo: forces } : basis;
}

/** The code the joints are designed by. */
export const jointCode = (): JointCodeId => (usesNbrStability() ? 'nbr8800' : 'cirsoc301');

/** The combinations the joints read. */
export const jointCombinations = (): ReturnType<typeof activePerCombo3D> => stabilityForces() ?? activePerCombo3D();
