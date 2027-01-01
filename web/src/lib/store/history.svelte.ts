import { projectSetup } from './project-setup.svelte';
import type { ProjectSetup } from '../model/project-setup';
import type { StoredRegulations } from '../codes/roles';
import type { RevisionVector } from '../codes/revisions';
import type { DetailingStore } from '../engine/detailing/assembly';
import type { ProjectCodeSettings } from '../codes/project-code-settings';
// Undo/Redo history store using full model snapshots
import { storedDesignData } from './design-data';
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { pruneDeletedMembers, pruneStaleSelection } from './selection-prune';
import type { Release, ProvidedReinforcement } from './model.svelte';
import type { Element3DMetadata } from '../model/element-3d-metadata';
import type { ModelProvenance } from '../model/provenance';
import type { StoredFooting } from '../model/foundation/footing-nodes';
import type { FootingMatPreferences } from '../model/footing';
import type { ProjectGeotechnical } from '../model/geotechnical';
import type { ExportRecord } from '../flow/rc-export-record';
import type { StoredJointDesigns } from '../connection/joint-choices';

export interface ModelSnapshot {
  name?: string;
  /**
   * How the space workspace was showing the model when this entry was taken
   * (history only). A flat plane model and a flat space model are stored
   * alike; undoing the edit that turned a standing plane model into a space
   * one must also stand it up again (materialize-space.ts).
   */
  presentation3D?: import('../geometry/coordinate-system').ViewportPresentation3D;
  analysisMode?: '2d' | '3d' | 'pro' | 'edu';
  drawPlane2D?: import('../geometry/plane-projection').DrawPlane;
  /** Where the model came from (e.g. CAD-derived draft) and review status. */
  provenance?: ModelProvenance;
  /** Local-axis convention. 'zUpStrongAxis' is the corrected (and only) one;
   *  absent on models saved before this metadata existed. */
  localAxisConvention?: 'zUpStrongAxis';
  nodes: Array<[number, { id: number; x: number; y: number; z?: number }]>;
  materials: Array<[number, { id: number; name: string; e: number; nu: number; rho: number }]>;
  sections: Array<[number, { id: number; name: string; a: number; iz: number; b?: number; h?: number; shape?: string; tw?: number; tf?: number; t?: number; iy?: number; j?: number }]>;
  elements: Array<[number, {
    id: number;
    type: 'frame' | 'truss';
    nodeI: number;
    nodeJ: number;
    materialId: number;
    sectionId: number;
    releaseI: Release;
    releaseJ: Release;
    // PRO: provided reinforcement. Always present at runtime (snapshot() spreads
    // the full Element), but was missing from this type until restoreReinforcementOnly()
    // needed to read it directly instead of via an `as never as ...` cast.
    reinforcement?: ProvidedReinforcement;
  } & Element3DMetadata]>;
  supports: Array<[number, { id: number; nodeId: number; type: string; angle?: number; isGlobal?: boolean; kx?: number; ky?: number; kz?: number; dx?: number; dz?: number; dry?: number; dy?: number; drz?: number; drx?: number; krx?: number; kry?: number; krz?: number }]>;
  loads: Array<{ type: string; data: Record<string, unknown> }>;
  loadCases?: Array<{ id: number; type?: string; name: string; group?: string }>;
  combinations?: Array<{ id: number; name: string; factors: Array<{ caseId: number; factor: number }> }>;
  plates?: Array<[number, { id: number; nodes: [number, number, number]; materialId: number; thickness: number }]>;
  quads?: Array<[number, { id: number; nodes: [number, number, number, number]; materialId: number; thickness: number }]>;
  footprintLinks?: import('../model/building/footprint-link-owners').SavedFootprintLink[];
  constraints?: Array<{ type: string; [key: string]: unknown }>;
  /**
   * Named, persisted groups. Absent on every model saved before they existed, and on any
   * model that has none — absent and empty mean the same thing for groups.
   *
   * Typed loosely on purpose: `kind` and `data` are carried verbatim so a group written by
   * a build that knows a kind this one does not survives the round trip instead of being
   * dropped by the reader that failed to recognise it.
   */
  groups?: Array<[number, {
    id: number; name: string; kind: string; origin: 'user' | 'derived';
    members: { nodes?: number[]; elements?: number[]; plates?: number[]; quads?: number[] };
    data?: Record<string, unknown>;
  }]>;
  /** Dynamic analysis settings (the time history). Absent: none stated. */
  dynamics?: { timeHistory?: import('../engine/dynamics/time-history-spec').TimeHistorySpec; spectra?: import('../engine/spectral-case').UserSpectrum[] };
  deflectionLimits?: import('../engine/deflection-limits').DeflectionLimits;
  analysis?: import('../engine/analysis-settings').AnalysisSettings;
  projectInfo?: import('../model/project-info').ProjectInfo;
  notes?: import('../model/annotations').ViewNote[];
  /** Background drawings laid at levels (`model/underlay.ts`). Absent: none. */
  underlays?: import('../model/underlay').Underlay[];
  designData?: import('../model/design-data').StoredDesignData;
  coverDefaults?: 'table';
  designDecisions?: import('../design-contract/decisions').StoredDecisions;
  /** Structural grid and named levels. Absent: none defined. */
  grid?: import('../model/grid').StructuralGrid;
  /** Named camera views. Absent: none saved. */
  views?: Array<{ id: number; name: string; position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; display?: import('./model.svelte').SavedViewDisplay }>;
  /** The active combination list and named envelopes. Absent: all combinations, none named. */
  resultScopes?: { active?: number[]; envelopes?: Array<{ id: number; name: string; purpose: string; comboIds: number[]; caseIds?: number[] }> };
  /** The project's own combination rules. Absent: none. */
  combinationRules?: import('../engine/loads/combination-rules').CombinationRule[];
  /** The stated mass source. Absent when the project has not stated one. */
  massSource?: {
    kind?: string; presetId?: string; params?: Record<string, string | number | boolean>;
    factors?: Array<{ caseId: number; factor: number }>;
  };
  /** Joint/spring/bearing primitives. Each entry is [id, ConnectorElement-shaped object]. */
  connectors?: Array<[number, { id: number; nodeI: number; nodeJ: number; kAxial?: number; kShear?: number; kMoment?: number; kShearZ?: number; kBendY?: number; kBendZ?: number }]>;
  /** Isolated spread footings. Each entry is [id, Footing]. Absent before foundations. */
  footings?: Array<[number, StoredFooting]>;
  /** Project ground conditions, referenced by footings rather than copied into them. */
  geotechnical?: ProjectGeotechnical;
  /**
   * Bottom-mat design preferences. Absent on snapshots taken before PR18-A, which
   * `migrateFootingMatPreferences` reads as 16 mm / 16 mm / AUTO_CODE_COMPLIANT.
   *
   * On the FOUNDATION channel: `restoreFoundationOnly` restores it, because
   * `setFootingMatPreferences` is what pushes the entry.
   */
  footingMatPreferences?: FootingMatPreferences;
  nextId: { node: number; material: number; section: number; element: number; support: number; load: number; loadCase?: number; combination?: number; plate?: number; quad?: number; group?: number; connector?: number; footing?: number; soilProfile?: number; spectrum?: number };
  /** Jurisdiction, adopted regulation editions and concrete data. Absent on
   *  models saved before this existed — see migrateCodeSettings. */
  codeSettings?: ProjectCodeSettings;
  /** Code-neutral regulation stack. */
  regulations?: StoredRegulations;
  /** Revision vector every downstream result is stamped against. */
  revisions?: RevisionVector;
  /** Coordinated detailing assemblies. Absent on models saved before PR17. */
  detailing?: DetailingStore;
  /**
   * What was emitted from this project, and which members were retouched by hand.
   *
   * Both are OPTIONAL and their absence is meaningful, which is why they are read through
   * `hydrateProjectProvenance` rather than by `restore()`:
   *
   *   `exports` absent    we have no record of what was exported. Never "nothing was".
   *   `manualEdits` absent   we do not know what was retouched. Never "none were".
   *
   * They ride on the snapshot so that saving, autosave and tab capture all carry them without
   * four separate wirings — but `restore()` deliberately ignores them. See the note there:
   * undo must not un-happen an export.
   */
  exports?: ExportRecord[];
  manualEdits?: number[];
  /**
   * Which build last solved the project (`provenance/solve-stamp.ts`). Absent: not known — a
   * project saved before stamps existed, read as solved with the oldest version. Adopted on open
   * like `exports`, never by undo.
   */
  solvedWith?: import('../provenance/solve-stamp').SolveStamp;
  pendingRecheckNotice?: import('./recheck.svelte').PendingRecheckNotice;
  /**
   * The joint designs the project carries — the bolts, plate, weld and battens chosen per node.
   *
   * Choices only; every capacity and every outline is recomputed from the model on read, so a
   * restored joint cannot report a check against a member that no longer exists. Absent on
   * snapshots taken before this existed, which reads as no joints designed.
   */
  jointDesigns?: StoredJointDesigns;
}

/** An entry taken before a step that also changes how the project is read (another one opened, a template applied) keeps how it was read. */
type HistoryEntry = ModelSnapshot & { setup?: ProjectSetup };

export interface SelfWeightSetting { on: boolean; caseId: number | null }

const MAX_HISTORY = 50;

/** A step taken in the plane workspace has no space view to come back to: its model is a plane one. */
const presentationNow = () => (uiStore.is3DWorkspace ? uiStore.viewportPresentation3D : undefined);

/**
 * What kind of transaction produced a history entry.
 *  - 'structural': a real model mutation — undo/redo goes through the FULL
 *    `modelStore.restore()` path (bumps modelVersion, fires `_onMutation`, wipes
 *    results/verification). This is the historical, safe-by-default behaviour.
 *  - 'reinforcement': a `reinforcementTransaction` edit — reinforcement never
 *    affects the structural analysis, so undo/redo goes through the silent
 *    `modelStore.restoreReinforcementOnly()` path instead: only the changed
 *    elements' `reinforcement` field is touched, and only their cached
 *    provided-rebar verification is dropped. Results/demand data/revisions
 *    survive untouched.
 *  - 'views': a named-view save/rename/remove — undo/redo goes through the
 *    silent `modelStore.restoreViewsOnly()` path: only `model.views` is
 *    restored, no modelVersion bump, no mutation hook, so the solve survives.
 *  - 'design': a physical element's kind or grouping, a group's name — undo/redo goes through
 *    `modelStore.restoreDesignOnly()`: groups and design data only; the solve survives and the
 *    design is invalidated.
 */
export type SnapshotKind = 'structural' | 'reinforcement' | 'foundation' | 'views' | 'design';

/**
 * The selection when an entry was pushed, so an undo puts back what was selected before the edit
 * and a redo what was selected after it. Placing a copy selects the copy; undoing it gives the
 * user back the selection they started from, not the ids of entities that no longer exist.
 *
 * Registered from `store/index.ts`: this store does not import the UI store.
 */
export interface SelectionState { nodes: number[]; elements: number[]; shells: string[] }
interface SelectionAccess { get(): SelectionState; set(s: SelectionState): void }

function createHistoryStore() {
  let undoStack = $state<ModelSnapshot[]>([]);
  let redoStack = $state<ModelSnapshot[]>([]);
  // Parallel to undoStack/redoStack (same index ↔ same entry): what kind of
  // transaction pushed that entry. Not itself reactive state — nothing reads it
  // from a component; it only drives undo()/redo()'s internal branch.
  let undoKinds: SnapshotKind[] = [];
  let redoKinds: SnapshotKind[] = [];
  // Parallel as well: the selection that goes with each entry. Null where it is not known (stacks
  // restored from a tab saved before this existed), and then an undo leaves the selection alone.
  let undoSel: (SelectionState | null)[] = [];
  let redoSel: (SelectionState | null)[] = [];
  let selection: SelectionAccess | null = null;
  const selNow = () => selection?.get() ?? null;
  // The supports and loads selected are not part of the entry; whatever the step took away is let go.
  const selRestore = (s: SelectionState | null) => { if (s && selection) selection.set(s); pruneStaleSelection(); pruneDeletedMembers(); };
  /*
   * Self-weight as the step taken from an entry changed it. The setting is kept outside the model
   * and a step leaves it alone, except this one: an applied AI draft set it along with the model,
   * so the two go back and forth together while `mark` is still the UI store's, which is to say
   * while nobody has set it since. Kept beside the entries, by identity: nothing of it is saved.
   */
  const selfWeightSteps = new WeakMap<object, { before: SelfWeightSetting; after: SelfWeightSetting; mark: number }>();
  // A setting somebody set since is theirs: it stays, and the tie ends there instead of going on to the other stack.
  const carrySelfWeight = (left: ModelSnapshot, to: 'before' | 'after', onto: ModelSnapshot | undefined) => {
    const tied = selfWeightSteps.get(left);
    if (!tied || !onto || uiStore.selfWeightMark !== tied.mark) return;
    uiStore.includeSelfWeight = tied[to].on;
    uiStore.selfWeightCaseId = tied[to].caseId;
    selfWeightSteps.set(onto, { ...tied, mark: uiStore.selfWeightMark });
  };

  // Such a step takes the units and axes back with it; every other one leaves them alone.
  const swapSetup = (into: HistoryEntry, left: HistoryEntry) => {
    if (!into.setup) return;
    left.setup = projectSetup.capture();
    projectSetup.adopt(into.setup);
  };

  /** That its steel is checked with the stability analysis of NBR 8800 is a record of the project, not an edit: a step taken back keeps it. */
  const stabilityOnRecord = () => modelStore.model.designData?.steelSheets?.stability === true;
  const carryStability = (on: boolean) => {
    if (!on || stabilityOnRecord()) return;
    const d = storedDesignData();
    modelStore.model.designData = { ...d, steelSheets: { ...d.steelSheets, stability: true } };
  };

  const store = {
    get canUndo() { return undoStack.length > 0; },
    get canRedo() { return redoStack.length > 0; },
    get undoCount() { return undoStack.length; },
    get redoCount() { return redoStack.length; },
    /**
     * The entry on top of the undo stack, to tell later whether a step was taken since: compared
     * by identity, as a count would not (it stops growing at MAX_HISTORY, and an undo then an
     * edit leave it where it was). Only for that; it is not a model to restore.
     */
    get lastStep(): object | null { return undoStack[undoStack.length - 1] ?? null; },

    /**
     * Push the current model onto the undo stack.
     *
     * `notifyMutation` (default true) preserves the historical behaviour: bump
     * modelVersion so App.svelte's reactive effect clears stale results. Pass
     * `false` for a reinforcement-only transaction — reinforcement does not affect
     * the analysis, so bumping would destroy valid results and force a re-solve.
     *
     * `kind` (default 'structural') tags the entry for undo()/redo() so a
     * reinforcement-only edit can later be undone/redone through the silent path.
     * Defaulting to 'structural' is the safe choice for any caller that doesn't
     * pass it explicitly: worst case is a full restore, never a skipped one.
     */
    pushState(opts?: { notifyMutation?: boolean; kind?: SnapshotKind; withSetup?: boolean }): void {
      const snapshot: HistoryEntry = { ...modelStore.snapshot(), presentation3D: presentationNow(), ...(opts?.withSetup ? { setup: projectSetup.capture() } : {}) };
      const kind: SnapshotKind = opts?.kind ?? 'structural';
      undoStack.push(snapshot);
      undoKinds.push(kind);
      undoSel.push(selNow());
      if (undoStack.length > MAX_HISTORY) {
        undoStack.shift();
        undoKinds.shift();
        undoSel.shift();
      }
      redoStack = [];
      redoKinds = [];
      redoSel = [];
      if (opts?.notifyMutation !== false) {
        modelStore.bumpModelVersion();
      }
    },

    undo(): void {
      if (undoStack.length === 0) return;
      modelStore.settlePending('restore');
      const current: ModelSnapshot = { ...modelStore.snapshot(), presentation3D: presentationNow() };
      const stability = stabilityOnRecord();
      const kind = undoKinds.pop() ?? 'structural';
      const prev = undoStack.pop()!;
      const prevSel = undoSel.pop() ?? null;
      swapSetup(prev, current);
      redoStack.push(current);
      redoKinds.push(kind);
      redoSel.push(selNow());
      if (kind === 'reinforcement') {
        modelStore.restoreReinforcementOnly(prev);
      } else if (kind === 'foundation') {
        modelStore.restoreFoundationOnly(prev);
      } else if (kind === 'views') {
        modelStore.restoreViewsOnly(prev);
      } else if (kind === 'design') {
        modelStore.restoreDesignOnly(prev);
      } else {
        modelStore.restore(prev);
      }
      if (prev.presentation3D) uiStore.viewportPresentation3D = prev.presentation3D;
      else if (uiStore.is3DWorkspace) uiStore.choosePresentation3D();
      selRestore(prevSel);
      carrySelfWeight(prev, 'before', redoStack[redoStack.length - 1]);
      carryStability(stability);
    },

    redo(): void {
      if (redoStack.length === 0) return;
      modelStore.settlePending('restore');
      const current: ModelSnapshot = { ...modelStore.snapshot(), presentation3D: presentationNow() };
      const stability = stabilityOnRecord();
      const kind = redoKinds.pop() ?? 'structural';
      const next = redoStack.pop()!;
      const nextSel = redoSel.pop() ?? null;
      swapSetup(next, current);
      undoStack.push(current);
      undoKinds.push(kind);
      undoSel.push(selNow());
      if (kind === 'reinforcement') {
        modelStore.restoreReinforcementOnly(next);
      } else if (kind === 'foundation') {
        modelStore.restoreFoundationOnly(next);
      } else if (kind === 'views') {
        modelStore.restoreViewsOnly(next);
      } else if (kind === 'design') {
        modelStore.restoreDesignOnly(next);
      } else {
        modelStore.restore(next);
      }
      if (next.presentation3D) uiStore.viewportPresentation3D = next.presentation3D;
      else if (uiStore.is3DWorkspace) uiStore.choosePresentation3D();
      selRestore(nextSel);
      carrySelfWeight(next, 'after', undoStack[undoStack.length - 1]);
      carryStability(stability);
    },

    /** Ties the self-weight an applied draft set to the draft's own step, wherever it is in the stack by now: undoing that step gives `before` back and redoing it `after`, each only while nobody has set it since. */
    tieSelfWeight(step: object | null, before: SelfWeightSetting, after: SelfWeightSetting): void {
      const entry = undoStack.find((s) => s === step);
      if (entry) selfWeightSteps.set(entry, { before, after, mark: uiStore.selfWeightMark });
    },

    clear(): void {
      undoStack = [];
      redoStack = [];
      undoKinds = [];
      redoKinds = [];
      undoSel = [];
      redoSel = [];
    },

    /** Wire the selection in (see `SelectionState`). */
    setSelectionAccess(access: SelectionAccess | null): void { selection = access; },

    /** Get current stacks for tab serialization */
    getStacks(): { undo: ModelSnapshot[]; redo: ModelSnapshot[]; undoKinds: SnapshotKind[]; redoKinds: SnapshotKind[] } {
      return { undo: [...undoStack], redo: [...redoStack], undoKinds: [...undoKinds], redoKinds: [...redoKinds] };
    },

    /** Restore stacks from tab state. Kind arrays are optional for backward
     *  compatibility with any pre-existing serialized TabState; missing entries
     *  default to 'structural' (the safe, pre-Fix-A behaviour). */
    setStacks(undo: ModelSnapshot[], redo: ModelSnapshot[], uKinds?: SnapshotKind[], rKinds?: SnapshotKind[]): void {
      undoStack = undo;
      redoStack = redo;
      undoKinds = uKinds ?? undo.map(() => 'structural' as SnapshotKind);
      redoKinds = rKinds ?? redo.map(() => 'structural' as SnapshotKind);
      undoSel = undo.map(() => null);
      redoSel = redo.map(() => null);
    },
  };

  // Wire into model store after module initialization settles so this store
  // can survive circular imports in tests/SSR.
  queueMicrotask(() => {
    // modelStore wraps this fn for the notifying ('structural') path — bumping
    // modelVersion and firing _onMutation BEFORE calling it — and calls it raw
    // (tagged 'reinforcement') for the silent path used by reinforcementTransaction.
    modelStore?._setHistoryPush?.((kind, withSetup) => store.pushState({ notifyMutation: false, kind, withSetup }));
  });

  return store;
}

export const historyStore = createHistoryStore();
