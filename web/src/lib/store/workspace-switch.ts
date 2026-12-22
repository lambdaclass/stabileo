import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { tabManager } from './tabs.svelte';
import { resultsStore } from './results.svelte';
import type { ModelSnapshot } from './history.svelte';
import type { SelfWeightLoad } from '../engine/analysis-settings';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import { hasBackup, needsPlaneChoice, restore3D, switchPlain } from './switch-2d';
import { seedProStarterLibrary } from '../pro/pro-starter-library';
import { shellsAsMembers } from '../model/shells-as-members';
import { tp } from '../i18n';
import { beginView, markViewLanded, restoreBase, viewBase, viewBadge, viewEdited, type BaseMode } from './view-base.svelte';

/** The three ways of working on one tab's model. Educational is not one of them: it keeps its own. */
export type Workspace = 'plane' | 'space' | 'pro';

export function currentWorkspace(): Workspace {
  if (uiStore.appMode === 'pro') return 'pro';
  return uiStore.is3DWorkspace ? 'space' : 'plane';
}

/** What a PRO model holds that Basic computes differently, or not at all. */
export interface ProOnly {
  shells: number;
  shellLoads: number;
  constraints: number;
  connectors: number;
  /** A self-weight rule Basic's on/off toggle cannot state: scoped, sideways, or in several cases. */
  selfWeightRule: boolean;
}

const SHELL_LOADS = new Set(['surface3d', 'thermalQuad3d']);

/** Whether Basic's toggle reproduces this rule, and how. */
export function basicSelfWeight(rule: SelfWeightLoad[] | undefined): { on: boolean; caseId: number | null } | null {
  if (rule === undefined) return { on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId };
  if (rule.length === 0) return { on: false, caseId: null };
  if (rule.length > 1) return null;
  const [r] = rule;
  const plain = r.direction === GRAVITY_SELF_WEIGHT.direction && r.factor === GRAVITY_SELF_WEIGHT.factor
    && r.elements === undefined && r.groupId === undefined && r.exceptGroupId === undefined;
  return plain ? { on: true, caseId: r.caseId } : null;
}

export function proOnlyContent(): ProOnly {
  return {
    shells: modelStore.plates.size + modelStore.quads.size,
    shellLoads: modelStore.loads.filter((l) => SHELL_LOADS.has(l.type)).length,
    constraints: modelStore.constraints.length,
    connectors: modelStore.model.connectors?.size ?? 0,
    selfWeightRule: basicSelfWeight(modelStore.analysis?.selfWeight) === null,
  };
}

/** Whether Basic leaves out part of this PRO model, rather than only reading its shells as members. */
export function basicLeavesOut(snapshot: ModelSnapshot): boolean {
  return (snapshot.constraints?.length ?? 0) > 0 || (snapshot.connectors?.length ?? 0) > 0
    || snapshot.loads.some((l) => l.type === 'thermalQuad3d')
    || basicSelfWeight(snapshot.analysis?.selfWeight) === null;
}

/** A cut, or a view that leaves something out, keeps its notice on screen; only a plain view's may be closed. */
export function viewNoticeClosable(): boolean {
  const base = viewBase.current;
  if (!base || uiStore.simplified2DMode || uiStore.simplified2DStats) return false;
  return base.mode !== 'pro' || !basicLeavesOut(base.snapshot);
}

export function needsBasicCopy(p: ProOnly = proOnlyContent()): boolean {
  return p.shells + p.shellLoads + p.constraints + p.connectors > 0 || p.selfWeightRule;
}

/** A derived model's name: the tab's own, then what it was taken as. */
const nameWith = (suffix: string) => `${modelStore.model.name || ''} (${suffix})`.trim();

/** Basic's toggle set from PRO's rule; a rule it cannot state is left out, not widened to every member. */
function adoptBasicWeight(weight: ReturnType<typeof basicSelfWeight>): void {
  uiStore.includeSelfWeight = weight?.on ?? false;
  uiStore.selfWeightCaseId = weight?.caseId ?? null;
}

/** A model taken from this tab opens in a tab of its own, to be edited; a plane cut keeps its plane and its banner there. */
function openDerivedTab(name: string, derived: ModelSnapshot, mode: '2d' | '3d' | 'pro', cut: { stats: typeof uiStore.simplified2DStats; plane: typeof uiStore.drawPlane2D } | null): void {
  tabManager.openCopy(name, { ...derived, name }, mode);
  if (!cut?.stats) return;
  uiStore.drawPlane2D = cut.plane;
  uiStore.simplified2DStats = cut.stats;
}

/** A cut taken up to space or PRO is a model of its own from then on. */
function forgetCut(): void {
  uiStore.simplified2DMode = false;
  uiStore.simplified2DStats = null;
}

/** Basic reads its toggle, PRO its rule: carry the rule into the toggle so the results stay the same. */
function carrySelfWeightToBasic(): void {
  const basic = basicSelfWeight(modelStore.analysis?.selfWeight);
  if (!basic) return;
  uiStore.includeSelfWeight = basic.on;
  uiStore.selfWeightCaseId = basic.caseId;
}

/** Up to space: the same model, now with depth. A model cut out of a space one gets the original back. */
export function enterSpace(): void {
  const left = leaveView();
  if (left) {
    if (left.base === 'pro') viewProInBasic();
    return;
  }
  if (hasBackup()) restore3D();
  else {
    forgetCut();
    resultsStore.clear();
    resultsStore.clear3D();
    uiStore.analysisMode = '3d';
  }
}

/** Up to PRO: the same model, a cut's space original included. An empty one starts with PRO's material pair, as a new PRO tab does. */
export function enterPro(): void {
  if (leaveView()?.base === 'pro') return;
  if (hasBackup()) restore3D();
  else forgetCut();
  const empty = modelStore.nodes.size === 0 && modelStore.elements.size === 0;
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = 'pro';
  if (empty) seedProStarterLibrary();
}

/** Down from PRO, in place: only when nothing in the model changes meaning on the way. */
export function leaveProInPlace(): void {
  carrySelfWeightToBasic();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = '3d';
}

/** Down to the plane: what to decide about the third dimension, or nothing when the model is flat. */
export function enterPlane(): 'ask' | 'done' {
  if (needsPlaneChoice()) return 'ask';
  switchPlain();
  return 'done';
}

/**
 * The model as Basic reads it: slabs as a grillage of equivalent members and walls as wide columns
 * (`model/shells-as-members.ts`), their loads on those members; what Basic does not compute at all
 * (constraints, connectors, a scoped self-weight rule) is left out.
 */
export function basicCopySnapshot(snapshot: ModelSnapshot): ModelSnapshot {
  const conversion = shellsAsMembers(snapshot);
  const converted = conversion.snapshot;
  if (conversion.unweighed.length) uiStore.toast(tp('shellConv.unweighed', { ids: conversion.unweighed.join(', ') }), 'error');
  const { selfWeight: _rule, ...analysis } = converted.analysis ?? {};
  const groups = converted.groups?.map(([id, g]) => [id, {
    ...g, members: { ...g.members, plates: undefined, quads: undefined },
  }]) as ModelSnapshot['groups'];
  return {
    ...converted,
    groups,
    plates: [],
    quads: [],
    constraints: [],
    connectors: [],
    loads: converted.loads.filter((l) => !SHELL_LOADS.has(l.type)),
    analysis: Object.keys(analysis).length ? analysis : undefined,
  };
}

/** A simplified copy of this PRO tab in Basic, in a tab of its own; the PRO tab stays as it was. */
export function openBasicCopy(nameSuffix: string): boolean {
  const weight = basicSelfWeight(modelStore.analysis?.selfWeight);
  const name = nameWith(nameSuffix);
  if (!tabManager.openCopy(name, { ...basicCopySnapshot(modelStore.snapshot()), name }, '3d')) return false;
  adoptBasicWeight(weight);
  return true;
}

/**
 * PRO seen in Basic 3D, in this tab: what Basic does not compute leaves the screen and stays in
 * the tab's base, which comes back whole on the way up to PRO.
 */
export function viewProInBasic(): void {
  const weight = basicSelfWeight(modelStore.analysis?.selfWeight);
  const nodeIds = uiStore.showNodeLabels3D;
  beginView();
  const name = modelStore.model.name;
  resultsStore.clear();
  resultsStore.clear3D();
  modelStore.restore({ ...basicCopySnapshot(modelStore.snapshot()), analysisMode: '3d' });
  modelStore.model.name = name;
  uiStore.analysisMode = '3d';
  uiStore.showNodeLabels3D = nodeIds;
  adoptBasicWeight(weight);
  markViewLanded();
}

export function viewName(): string {
  return viewBadge(viewBase.current?.mode, uiStore.analysisMode);
}

/** The view on screen goes to a tab of its own, to be edited there; this tab gets its base back. */
export function moveViewToNewTab(): void {
  if (!viewBase.current || tabManager.refuseWhileHeld()) return;
  const derived = modelStore.snapshot();
  const mode = uiStore.analysisMode as '2d' | '3d';
  const cut = uiStore.simplified2DMode ? { stats: uiStore.simplified2DStats, plane: uiStore.drawPlane2D } : null;
  const name = nameWith(viewName());
  restoreBase();
  openDerivedTab(name, derived, mode, cut);
}

/**
 * Back to the tab's own model. A view that was edited is not thrown away: it is kept in a tab of
 * its own, named after it, whose name comes back so the caller can say where it went.
 */
export function leaveView(): { base: BaseMode; keptAs: string | null } | null {
  const base = viewBase.current;
  if (!base) return null;
  const keptAs = keepEditedView();
  restoreBase();
  return { base: base.mode, keptAs };
}

/** An edited view is copied to a tab of its own before anything replaces it, and the user is told where. */
export function keepEditedView(): string | null {
  if (!viewEdited()) return null;
  const name = nameWith(viewName());
  tabManager.keepCopy(name, { ...modelStore.snapshot(), name }, uiStore.analysisMode,
    uiStore.simplified2DMode ? uiStore.simplified2DStats : null);
  uiStore.toast(tp('view.keptInTab', { name }), 'info');
  return name;
}

/**
 * A cut or projection just taken in place goes to a tab of its own, and this tab gets its space
 * model back: the 3D original is never replaced, so nothing has to be remembered to restore it.
 */
export function moveCutToNewTab(suffix: string): void {
  if (tabManager.refuseWhileHeld()) return;
  const derived = modelStore.snapshot();
  const cut = { stats: uiStore.simplified2DStats, plane: uiStore.drawPlane2D };
  const name = nameWith(suffix);
  restore3D();
  openDerivedTab(name, derived, '2d', cut);
}
