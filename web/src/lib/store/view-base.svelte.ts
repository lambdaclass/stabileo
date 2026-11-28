import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { resultsStore } from './results.svelte';
import { historyStore, type ModelSnapshot, type SnapshotKind } from './history.svelte';
import { onSwitchReset, resetSwitchBackup } from './switch-2d';
import { is3DWorkspace } from '../utils/workspace';

export type BaseMode = 'pro' | '3d';

/**
 * A tab's own model, kept whole while the tab shows it in a mode that cannot hold all of it.
 * Saving writes this, not the view; leaving the view puts it back.
 */
export interface ViewBase {
  mode: BaseMode;
  snapshot: ModelSnapshot;
  includeSelfWeight: boolean;
  selfWeightCaseId: number | null;
  undo: { undo: ModelSnapshot[]; redo: ModelSnapshot[]; undoKinds: SnapshotKind[]; redoKinds: SnapshotKind[] };
  /** The view as it was installed, to tell whether it has been edited since. */
  landed: string;
}

let current = $state.raw<ViewBase | null>(null);
let warned = false;

function fingerprint(s: ModelSnapshot): string {
  return JSON.stringify({ ...s, detailing: undefined, name: undefined, analysisMode: undefined, drawPlane2D: undefined });
}

export const viewBase = {
  get current(): ViewBase | null { return current; },
  /** What the tab being restored carried; `undefined` for a tab that shows its own model. */
  adopt(base: ViewBase | undefined): void {
    current = base ?? null;
    warned = false;
  },
  get warned(): boolean { return warned; },
  set warned(v: boolean) { warned = v; },
};

onSwitchReset(() => viewBase.adopt(undefined));

/** Take the model on screen as the tab's base, unless the tab already shows a view of one. */
export function beginView(): void {
  if (current) return;
  current = {
    mode: uiStore.appMode === 'pro' ? 'pro' : '3d',
    snapshot: modelStore.snapshot(),
    includeSelfWeight: uiStore.includeSelfWeight,
    selfWeightCaseId: uiStore.selfWeightCaseId,
    undo: historyStore.getStacks(),
    landed: '',
  };
  warned = false;
}

/** The view is on screen: what it is now counts as unedited, and its undo starts here. */
export function markViewLanded(): void {
  if (!current) return;
  current = { ...current, landed: fingerprint(modelStore.snapshot()) };
  historyStore.setStacks([], [], [], []);
}

/** A view that was begun and never installed, because the reduction refused. */
export function abandonView(): void {
  if (current && !current.landed) current = null;
}

export function viewEdited(): boolean {
  return !!current && !!current.landed && fingerprint(modelStore.snapshot()) !== current.landed;
}

/** The base back on screen, whole, with its own undo; the view is dropped. */
export function restoreBase(): ViewBase | null {
  const base = current;
  if (!base) return null;
  const name = modelStore.model.name;
  current = null;
  warned = false;
  resetSwitchBackup();
  resultsStore.clear();
  resultsStore.clear3D();
  modelStore.restore({ ...base.snapshot, analysisMode: base.mode });
  modelStore.model.name = name;
  uiStore.analysisMode = base.mode;
  uiStore.includeSelfWeight = base.includeSelfWeight;
  uiStore.selfWeightCaseId = base.selfWeightCaseId;
  historyStore.setStacks(base.undo.undo, base.undo.redo, base.undo.undoKinds, base.undo.redoKinds);
  return base;
}

export function viewBadge(base: BaseMode | undefined, shown: string): string {
  const label = (m: string) => (m === 'pro' ? 'PRO' : is3DWorkspace(m) ? '3D' : '2D');
  return base ? `${label(base)} → ${label(shown)}` : label(shown);
}
