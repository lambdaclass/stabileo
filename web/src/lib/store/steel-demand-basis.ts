/**
 * The forces the steel design reads: the combinations on hand, or, under NBR 8800, those of its
 * stability analysis (4.10) while it still describes the model. Deflections never read them: the
 * stiffness there is reduced.
 */
import { directAnalysis } from './direct-analysis.svelte';
import { activePerCombo3D, solvedInSecondOrder, stationDemandBasis } from './active-results';
import { steelSheetCode } from './steel-sheet-code';
import type { JointCodeId } from '../connection/provisions';
import type { CheckRow } from '../design-contract';
import type { EngineMessage } from '../codes/message';

export const usesNbrStability = (): boolean => steelSheetCode() === 'nbr8800-2024';

export function stabilityForces() {
  return usesNbrStability() && directAnalysis.settings.method === 'nbr8800' ? directAnalysis.forces() : null;
}

/**
 * How many combinations the last stability analysis found without equilibrium. They have no forces, and the
 * P-Delta on the whole stiffness does not stand in for them, so nothing verifies until it is run again.
 */
export function withoutEquilibrium(): number {
  if (!usesNbrStability() || directAnalysis.settings.method !== 'nbr8800') return 0;
  return [...(directAnalysis.result?.info.values() ?? [])].filter((i) => !i.stable || !i.converged).length;
}

/** Why nothing verifies under NBR 8800 as its stability analysis stands, or null. */
export function stabilityHold(): EngineMessage | null {
  const n = withoutEquilibrium();
  return n ? { key: 'direct.unstable', params: { n } } : null;
}

/** The rows of a member held by `why`: what passed on forces that do not stand is left unread, without a ratio; what failed on them stays. */
export const heldRows = (rows: readonly CheckRow[], why: EngineMessage): CheckRow[] =>
  rows.map((r) => (r.status !== 'ok' && r.status !== 'nearLimit' ? r : { ...r, ratio: null, demand: undefined, status: 'notVerified', derivation: undefined, derivationMessages: [why] }));

export function steelDemandBasis(): ReturnType<typeof stationDemandBasis> {
  const basis = stationDemandBasis();
  const forces = basis.withheld ? null : stabilityForces();
  return forces ? { ...basis, perCombo: forces } : basis;
}

/** Whether the forces the steel design reads carry second-order effects. */
export const secondOrderForces = (): boolean => stabilityForces() !== null || solvedInSecondOrder(steelDemandBasis().perCombo);

/** The code the joints are designed by. */
export const jointCode = (): JointCodeId => (usesNbrStability() ? 'nbr8800' : 'cirsoc301');

/** The combinations the joints read; null while the stability analysis has some without equilibrium. */
export const jointCombinations = (): ReturnType<typeof activePerCombo3D> | null => (stabilityHold() ? null : stabilityForces() ?? activePerCombo3D());
