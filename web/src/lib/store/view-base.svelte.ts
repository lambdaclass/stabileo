import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { resultsStore } from './results.svelte';
import { historyStore, type ModelSnapshot, type SnapshotKind } from './history.svelte';
import { onSwitchReset, resetSwitchBackup } from './switch-2d';
import { is3DWorkspace } from '../utils/workspace';
import { GRAVITY_SELF_WEIGHT, planSelfWeight } from '../engine/analysis-settings';
import { t } from '../i18n';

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
  /** The self-weight switch as the view was installed: a change to it is kept with the base. */
  landedWeight?: string;
}

type Weight = Pick<ViewBase, 'includeSelfWeight' | 'selfWeightCaseId'>;

let current = $state.raw<ViewBase | null>(null);
let warned = false;
let landedVersion = -1;

const weightKey = (on: boolean, caseId: number | null | undefined) => `${on}|${caseId ?? ''}`;

/** Key order and id counters change when a tab is restored, without the model changing; detailing is redone by every design run. */
export function modelFingerprint(s: ModelSnapshot): string {
  return JSON.stringify({ ...s, detailing: undefined, name: undefined, projectInfo: undefined, analysisMode: undefined, drawPlane2D: undefined, nextId: undefined },
    (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
}

const shownWeight = (): Weight => ({ includeSelfWeight: uiStore.includeSelfWeight, selfWeightCaseId: uiStore.selfWeightCaseId });

const WEIGHT_PREFIX = /^(true|false)\|(\d*)(?=\{)/;

function normalised(base: ViewBase): ViewBase {
  const m = WEIGHT_PREFIX.exec(base.landed);
  if (base.landed.includes('"projectInfo":')) {
    const { projectInfo: _, ...rest } = JSON.parse(m ? base.landed.slice(m[0].length) : base.landed) as Record<string, unknown>;
    base = { ...base, landed: `${m?.[0] ?? ''}${JSON.stringify(rest)}` };
  }
  if (!m) return base;
  return { ...base, landed: base.landed.slice(m[0].length), landedWeight: base.landedWeight ?? m[0] };
}

const customRule = (rule: NonNullable<ModelSnapshot['analysis']>['selfWeight']) => rule !== undefined && rule.length > 0
  && !(rule.length === 1 && rule[0].direction === GRAVITY_SELF_WEIGHT.direction && rule[0].factor === GRAVITY_SELF_WEIGHT.factor
    && rule[0].elements === undefined && rule[0].groupId === undefined && rule[0].exceptGroupId === undefined);

type Rule = NonNullable<NonNullable<ModelSnapshot['analysis']>['selfWeight']>;

const ruleCases = (rule: Rule) => new Set(rule.map((r) => r.caseId));

function ruleMovedTo(rule: Rule, caseId: number | null, landedWeight: string, snapshot: ModelSnapshot): Rule | undefined {
  if (caseId === null || landedWeight.split('|')[1] === String(caseId)) return undefined;
  const cases = ruleCases(rule);
  if (cases.size !== 1 || cases.has(caseId) || !(snapshot.loadCases ?? []).some((c) => c.id === caseId)) return undefined;
  return rule.map((r) => ({ ...r, caseId }));
}

export function selfWeightCaseLocked(): boolean {
  const rule = current?.mode === 'pro' ? current.snapshot.analysis?.selfWeight : undefined;
  return rule !== undefined && customRule(rule) && ruleCases(rule).size > 1;
}

export function chooseSelfWeightCase(caseId: number): boolean {
  if (selfWeightCaseLocked()) {
    uiStore.toast(t('view.selfWeightCaseLocked'), 'info');
    return false;
  }
  uiStore.selfWeightCaseId = caseId;
  return true;
}

/**
 * The base as it is kept, with the self-weight switch the view ends with when it was changed there.
 * A PRO base's rule follows the switch: off clears it, even a custom one.
 */
export function baseWithWeight(base: ViewBase, shown: Weight): Weight & { snapshot: ModelSnapshot } {
  const kept = { snapshot: base.snapshot, includeSelfWeight: base.includeSelfWeight, selfWeightCaseId: base.selfWeightCaseId };
  const landedWeight = normalised(base).landedWeight;
  if (landedWeight === undefined || weightKey(shown.includeSelfWeight, shown.selfWeightCaseId) === landedWeight) return kept;
  const out = { ...kept, includeSelfWeight: shown.includeSelfWeight, selfWeightCaseId: shown.selfWeightCaseId };
  if (base.mode !== 'pro') return out;
  const withRule = (selfWeight: NonNullable<ModelSnapshot['analysis']>['selfWeight']) =>
    ({ ...out, snapshot: { ...base.snapshot, analysis: { ...base.snapshot.analysis, selfWeight } } });
  if (!shown.includeSelfWeight) return withRule([]);
  const rule = base.snapshot.analysis?.selfWeight;
  if (customRule(rule)) {
    const moved = ruleMovedTo(rule!, shown.selfWeightCaseId, landedWeight, base.snapshot);
    return moved ? withRule(moved) : out;
  }
  const cases = base.snapshot.loadCases ?? [];
  const caseId = shown.selfWeightCaseId !== null && cases.some((c) => c.id === shown.selfWeightCaseId)
    ? shown.selfWeightCaseId
    : planSelfWeight(cases as Parameters<typeof planSelfWeight>[0], true).selfWeight[0]?.caseId;
  if (caseId === undefined) return kept;
  return withRule([{ caseId, ...GRAVITY_SELF_WEIGHT }]);
}

export const viewBase = {
  get current(): ViewBase | null { return current; },
  /** What the tab being restored carried; `undefined` for a tab that shows its own model. */
  adopt(base: ViewBase | undefined): void {
    current = base ? normalised(base) : null;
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
  current = { ...current, landed: modelFingerprint(modelStore.snapshot()), landedWeight: weightKey(uiStore.includeSelfWeight, uiStore.selfWeightCaseId) };
  historyStore.setStacks([], [], [], []);
  landedVersion = modelStore.modelVersion;
}

/** A view that was begun and never installed, because the reduction refused. */
export function abandonView(): void {
  if (current && !current.landed) current = null;
}

export function viewEdited(): boolean {
  if (!current?.landed || modelStore.modelVersion === landedVersion) return false;
  return modelFingerprint(modelStore.snapshot()) !== current.landed;
}

/** The same question for a model that is not on the canvas: the one a tab had accepted under a draft. */
export function viewEditedAs(snapshot: ModelSnapshot): boolean {
  return !!current?.landed && modelFingerprint(snapshot) !== current.landed;
}

/** The base back on screen, whole, with its own undo; the view is dropped. */
export function restoreBase(): ViewBase | null {
  const base = current;
  if (!base) return null;
  const kept = baseWithWeight(base, shownWeight());
  const info = modelStore.snapshot().projectInfo;
  const name = modelStore.model.name;
  current = null;
  warned = false;
  for (const note of uiStore.toasts.filter((n) => n.actionId === 'view-to-tab')) uiStore.dismissToast(note.id);
  resetSwitchBackup();
  resultsStore.clear();
  resultsStore.clear3D();
  modelStore.restore({ ...kept.snapshot, projectInfo: info, analysisMode: base.mode });
  modelStore.model.name = name;
  uiStore.analysisMode = base.mode;
  uiStore.includeSelfWeight = kept.includeSelfWeight;
  uiStore.selfWeightCaseId = kept.selfWeightCaseId;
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
  if (!tab.viewBase) return tab;
  const base = normalised(tab.viewBase);
  if (base.landed && modelFingerprint(tab.modelSnapshot) !== base.landed) {
    return { ...tab, viewBase: { ...base, undo: { undo: [], redo: [], undoKinds: [], redoKinds: [] } } };
  }
  const kept = baseWithWeight(base, { includeSelfWeight: tab.includeSelfWeight, selfWeightCaseId: tab.selfWeightCaseId ?? null });
  return {
    ...tab, modelSnapshot: { ...kept.snapshot, projectInfo: tab.modelSnapshot.projectInfo }, analysisMode: base.mode, viewBase: undefined, simplified2D: null,
    includeSelfWeight: kept.includeSelfWeight, selfWeightCaseId: kept.selfWeightCaseId,
  };
}

