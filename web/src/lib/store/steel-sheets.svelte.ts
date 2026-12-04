/**
 * The steel verification sheet: the code it checks to, the last check, and whether that check still
 * belongs to the model and the results on screen. A profile changed in the sheet is an edit like
 * any other, so the check it showed is out of date until the model is solved and checked again.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { regulationsStore } from './regulations.svelte';
import { verificationStore } from './verification.svelte';
import { designData, patchOwnDesignData } from './design-data';
import { designCombinationsWithheld } from './active-results';
import { solveForDesign } from './design-resize';
import { writeProfile } from './steel-optimise.svelte';
import { loadFamilyOf } from '../codes/families';
import { buildSheet, type SheetGroup, type SteelSheet } from '../steel-sheets/sheet';
import { fixFailing, type FixRun } from '../steel-sheets/fix';
import { checkerFor, type Trial } from '../steel-sheets/checkers';
import { STEEL_SHEET_CODES, type SteelSheetCode } from '../steel-sheets/codes';
import { familyByWeight } from '../engine/steel/profile-optimise';
import { isEngineError, isEngineUnavailable } from '../engine/engine-unavailable';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';

const FROM_FOREIGN: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', aisc360: 'aisc360-22', ec3: 'en1993-1-1', 'ec3-uk': 'en1993-1-1' };
const FROM_FAMILY: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', eurocode: 'en1993-1-1', 'aci-aisc': 'aisc360-22' };

/** The project's own choice, else the steel code it designs to, else the family of its load codes, else CIRSOC 301. */
export function steelSheetCode(): SteelSheetCode {
  const d = designData();
  const own = d.steelSheets?.code;
  if (own && STEEL_SHEET_CODES[own]) return own;
  return FROM_FOREIGN[d.foreignCodes?.steel ?? ''] ?? FROM_FAMILY[loadFamilyOf(regulationsStore.roles as never) ?? ''] ?? 'cirsoc301-2018';
}

export type SheetError = 'steelSheet.error.needSolve' | 'steelSheet.error.solveFailed' | 'engine.unavailable' | 'steelSheet.error.engine' | ReturnType<typeof designCombinationsWithheld> & string;

/** A profile the user put in a group from the sheet, waiting for the solve that checks it. */
export interface ManualChange { groupKey: string; from: string; to: string; elementIds: number[] }

function createSteelSheets() {
  let sheet = $state<SteelSheet | null>(null);
  let stamp = $state<{ epoch: number; version: number; solve: number } | null>(null);
  let error = $state<SheetError | null>(null);
  let fix = $state<FixRun | null>(null);
  let manual = $state<ManualChange[]>([]);
  let busy = $state(false);

  const fresh = () => stamp !== null && stamp.epoch === modelStore.loadEpoch && stamp.version === modelStore.modelVersion && stamp.solve === verificationStore.solveGeneration;
  const stampNow = () => { stamp = { epoch: modelStore.loadEpoch, version: modelStore.modelVersion, solve: verificationStore.solveGeneration }; };
  const guarded = (fn: () => void): void => {
    error = null;
    try { fn(); } catch (err) {
      if (!isEngineError(err)) throw err;
      error = isEngineUnavailable(err) ? 'engine.unavailable' : 'steelSheet.error.engine';
    }
  };

  return {
    get code() { return steelSheetCode(); },
    /** The last check, while the model and the results it was made on are the ones on screen. */
    get sheet() { return sheet && stamp?.epoch === modelStore.loadEpoch ? sheet : null; },
    get outOfDate() { return sheet !== null && !fresh(); },
    /** The results on screen can be checked: solved, with every combination the design reads. */
    get readable() { return !!resultsStore.results3D && !designCombinationsWithheld(); },
    /** Solved again with no edit since: the check can simply be read again on the new results. */
    get resolvedSince() { return sheet !== null && stamp !== null && stamp.epoch === modelStore.loadEpoch && stamp.version === modelStore.modelVersion && stamp.solve !== verificationStore.solveGeneration && !!resultsStore.results3D; },
    get error() { return error; },
    get fix() { return fix && stamp?.epoch === modelStore.loadEpoch ? fix : null; },
    get manual() { return stamp?.epoch === modelStore.loadEpoch ? manual : []; },
    get busy() { return busy; },

    setCode(code: SteelSheetCode): void {
      if (code === steelSheetCode()) return;
      patchOwnDesignData({ steelSheets: { ...designData().steelSheets, code } });
      fix = null;
      if (resultsStore.results3D) this.verify();
    },

    /** Check every steel member against the results on screen. */
    verify(): void {
      guarded(() => {
        if (!resultsStore.results3D) { error = 'steelSheet.error.needSolve'; return; }
        const withheld = designCombinationsWithheld();
        if (withheld) { error = withheld; return; }
        sheet = buildSheet(steelSheetCode());
        manual = [];
        stampNow();
      });
    },

    /** Solve the model again, then check: what a changed profile needs. */
    recalculate(): void {
      busy = true;
      try {
        if (!solveForDesign()) { error = 'steelSheet.error.solveFailed'; return; }
        this.verify();
      } finally { busy = false; }
    },

    /** Correct the failing groups, round after round, as one undo step (`steel-sheets/fix.ts`). */
    correctFailing(): void {
      busy = true;
      try {
        guarded(() => {
          if (!resultsStore.results3D && !solveForDesign()) { error = 'steelSheet.error.solveFailed'; return; }
          const run = fixFailing(steelSheetCode(), solveForDesign);
          fix = run;
          sheet = run.sheet;
          manual = [];
          if (run.stopped === 'solveFailed') error = 'steelSheet.error.solveFailed';
          stampNow();
        });
      } finally { busy = false; }
    },

    /** The group's family, lightest first, each profile with how it would do against the analysis the sheet was checked on. */
    candidates(group: SheetGroup): Array<{ profile: SteelProfile; trial: Trial | null }> {
      if (!group.profile || !fresh() || !resultsStore.results3D || designCombinationsWithheld()) return [];
      const checker = checkerFor(steelSheetCode());
      return familyByWeight(group.profile.family as ProfileFamily).map((profile) => ({ profile, trial: checker.trial(group.elementIds, profile) }));
    },

    /** Put `profile` in the group. The sheet is out of date until it is recalculated. */
    changeProfile(group: SheetGroup, profile: SteelProfile): void {
      if (!group.profile || profile.name === group.profile.name) return;
      modelStore.batch(() => writeProfile(group.sectionId, group.elementIds, profile, !group.name));
      manual = [...manual.filter((m) => m.groupKey !== group.key), { groupKey: group.key, from: group.profile.name, to: profile.name, elementIds: group.elementIds }];
    },

    clear(): void { sheet = null; stamp = null; fix = null; manual = []; error = null; },
  };
}

export const steelSheets = createSteelSheets();
