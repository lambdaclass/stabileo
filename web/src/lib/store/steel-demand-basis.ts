/**
 * The forces the steel design reads: the combinations on hand, or, under NBR 8800, those of its
 * stability analysis (4.10) while it still describes the model. Deflections never read them: the
 * stiffness there is reduced.
 */
import { directAnalysis } from './direct-analysis.svelte';
import { activePerCombo3D, solvedInSecondOrder, stationDemandBasis } from './active-results';
import { steelSheetCode } from './steel-sheet-code';
import { designData, storedDesignData } from './design-data';
import { modelStore } from './model.svelte';
import { stiffnessOf } from '../engine/direct-analysis';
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

/**
 * The project's steel is checked with the stability analysis and none describes the model as it stands: a run is not saved,
 * and an edit leaves it behind. What it would find, a structure without equilibrium among it, is not known until it is run again.
 */
export function stabilityDue(): boolean {
  if (!usesNbrStability()) return false;
  const own = directAnalysis.settings.method === 'nbr8800';
  return own && directAnalysis.result ? !directAnalysis.fresh : designData().steelSheets?.stability === true;
}

/** Run the stability analysis and leave in the project that its steel is checked with it. It is a record of the run, not an edit to undo. */
export async function runStability(): Promise<void> {
  directAnalysis.settings.method = 'nbr8800';
  await directAnalysis.run();
  if (directAnalysis.result) rememberStability();
}

/** Write the record where the project lost it. */
export function rememberStability(): void {
  if (!usesNbrStability() || directAnalysis.settings.method !== 'nbr8800' || !directAnalysis.result || designData().steelSheets?.stability) return;
  const stored = storedDesignData();
  modelStore.model.designData = { ...stored, steelSheets: { ...stored.steelSheets, stability: true } };
}

/** Why nothing verifies under NBR 8800 as its stability analysis stands, or null. */
export function stabilityHold(): EngineMessage | null {
  if (stabilityDue()) return { key: 'nbr88.stab.again' };
  const n = withoutEquilibrium();
  return n ? { key: 'direct.unstable', params: { n } } : null;
}

/** The rows of a member held by `why`: what passed on forces that do not stand is left unread, without a ratio; what failed on them stays. */
export const heldRows = (rows: readonly CheckRow[], why: EngineMessage): CheckRow[] =>
  rows.map((r) => (r.status !== 'ok' && r.status !== 'nearLimit' ? r : { ...r, ratio: null, demand: undefined, status: 'notVerified', derivation: undefined, derivationMessages: [why] }));

export function steelDemandBasis(): ReturnType<typeof stationDemandBasis> & { stiffness?: number } {
  const basis = stationDemandBasis();
  const forces = basis.withheld ? null : stabilityForces();
  return forces ? { ...basis, perCombo: forces, stiffness: stiffnessOf(directAnalysis.result) } : basis;
}

/** Whether the forces the steel design reads carry second-order effects. */
export const secondOrderForces = (): boolean => stabilityForces() !== null || solvedInSecondOrder(steelDemandBasis().perCombo);

/** The code the joints are designed by. */
export const jointCode = (): JointCodeId => (usesNbrStability() ? 'nbr8800' : 'cirsoc301');

/** The combinations the joints read; null while the stability analysis has some without equilibrium. */
export const jointCombinations = (): ReturnType<typeof activePerCombo3D> | null => (stabilityHold() ? null : stabilityForces() ?? activePerCombo3D());
