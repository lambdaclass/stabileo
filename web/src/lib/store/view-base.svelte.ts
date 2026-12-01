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
let landedVersion = -1;
let landedWeight = '';

const weightKey = (on: boolean, caseId: number | null | undefined) => `${on}|${caseId ?? ''}`;

/** Key order and id counters change when a tab is restored, without the model changing; detailing is redone by every design run. */
function fingerprint(s: ModelSnapshot, weight: string): string {
  return weight + JSON.stringify({ ...s, detailing: undefined, name: undefined, analysisMode: undefined, drawPlane2D: undefined, nextId: undefined },
    (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}

const shownWeight = () => weightKey(uiStore.includeSelfWeight, uiStore.selfWeightCaseId);

export const viewBase = {
  get current(): ViewBase | null { return current; },
  /** What the tab being restored carried; `undefined` for a tab that shows its own model. */
  adopt(base: ViewBase | undefined): void {
    current = base ?? null;
    warned = false;
    landedVersion = -1;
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
  current = { ...current, landed: fingerprint(modelStore.snapshot(), shownWeight()) };
  historyStore.setStacks([], [], [], []);
  landedVersion = modelStore.modelVersion;
  landedWeight = shownWeight();
}

/** A view that was begun and never installed, because the reduction refused. */
export function abandonView(): void {
  if (current && !current.landed) current = null;
}

export function viewEdited(): boolean {
  if (!current?.landed || (modelStore.modelVersion === landedVersion && shownWeight() === landedWeight)) return false;
  return fingerprint(modelStore.snapshot(), shownWeight()) !== current.landed;
}

/** The base back on screen, whole, with its own undo; the view is dropped. */
export function restoreBase(): ViewBase | null {
  const base = current;
  if (!base) return null;
  const name = modelStore.model.name;
  current = null;
  warned = false;
  for (const note of uiStore.toasts.filter((n) => n.actionId === 'view-to-tab')) uiStore.dismissToast(note.id);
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

/**
 * How a tab showing a view is kept in a saved session: as its own model, in its own mode, since
 * the view is only a way of looking at it. A view edited since it was shown is kept as it is,
 * its base without the undo history a session never keeps.
 */
export function storedViewTab<T extends { modelSnapshot: ModelSnapshot; analysisMode: string; viewBase?: ViewBase; simplified2D?: unknown; includeSelfWeight: boolean; selfWeightCaseId?: number | null }>(tab: T): T {
  const base = tab.viewBase;
  if (!base) return tab;
  if (base.landed && fingerprint(tab.modelSnapshot, weightKey(tab.includeSelfWeight, tab.selfWeightCaseId)) !== base.landed) {
    return { ...tab, viewBase: { ...base, undo: { undo: [], redo: [], undoKinds: [], redoKinds: [] } } };
  }
  return {
    ...tab, modelSnapshot: base.snapshot, analysisMode: base.mode, viewBase: undefined, simplified2D: null,
    includeSelfWeight: base.includeSelfWeight, selfWeightCaseId: base.selfWeightCaseId,
  };
}

