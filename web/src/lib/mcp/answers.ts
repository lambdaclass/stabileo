/** What every tool that builds or changes a model answers with, and the clean-up a new model gets. */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import type { AnalysisSettings } from '../engine/analysis-settings';
import { untouchedDefaults, DEFAULT_CASE_NAME_KEYS } from '../model/default-loads';
import { t } from '../i18n';
import { modelSummary } from './results';
import { modelView } from './view';
import { takePreparation } from './plates';
import { ruleText } from './project-rules';
import { needsProSolve } from './solve-mode';
import type { StoredModel } from './workspace';

/** The default cases and combinations nobody loaded or edited, which would only crowd the results; the dead-load case stays, for the self-weight. */
export function dropUntouchedDefaults(): void {
  const { cases, combinations } = untouchedDefaults(modelStore.model.loadCases, modelStore.combinations, modelStore.loads as never, (type) => t(DEFAULT_CASE_NAME_KEYS[type]));
  const keptDead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
  for (const id of combinations) modelStore.removeCombination(id);
  for (const id of cases) if (id !== keptDead) modelStore.removeLoadCase(id);
}

/**
 * The self-weight rule every analysis of this server is given: the one the app's Solve gives the
 * model (`modelStore.solveAnalysis`), so static, P-Delta and buckling place it alike.
 */
export function selfWeightPlan(on: boolean): { analysis: AnalysisSettings | undefined; cases: number[] } {
  const analysis = modelStore.solveAnalysis(needsProSolve(), on);
  return { analysis, cases: [...new Set((analysis?.selfWeight ?? []).map((w) => w.caseId))] };
}

/** Where the self-weight went, and what about it a reader would not expect. */
export function selfWeightNote(on: boolean): Record<string, unknown> {
  if (!on) return { self_weight: false };
  if (needsProSolve()) return { self_weight: { in_cases: selfWeightPlan(true).cases.map((id) => `${id} "${modelStore.model.loadCases.find((c) => c.id === id)?.name ?? ''}"`), rule: `as the model states it: ${modelStore.model.analysis!.selfWeight!.map(ruleText).join('; ')}` } };
  const { cases } = selfWeightPlan(true);
  const all = modelStore.model.loadCases;
  if (!cases.length) return { self_weight: 'requested but not applied: the model has no load case to carry it' };
  const named = cases.map((id) => all.find((c) => c.id === id)).filter((c) => !!c);
  const dead = all.filter((c) => c.type === 'D');
  const warnings: string[] = [];
  const notDead = uiStore.selfWeightCaseId !== null ? [] : named.filter((c) => c!.type !== 'D');
  if (notDead.length) warnings.push(`The model has no dead-load (D) case, so the self-weight goes in case ${notDead.map((c) => `${c!.id} "${c!.name}" (${c!.type || 'no type'})`).join(', ')}, the first one, as the app does. Add a D case to keep it with the permanent loads.`);
  if (dead.length > 1 && uiStore.selfWeightCaseId === null) warnings.push(`Only the first dead-load case carries the self-weight; ${dead.filter((c) => !cases.includes(c.id)).map((c) => `${c.id} "${c.name}"`).join(', ')} do${dead.length > 2 ? '' : 'es'} not.`);
  return {
    self_weight: { in_cases: named.map((c) => `${c!.id} "${c!.name}"`), rule: uiStore.selfWeightCaseId !== null ? 'the case the project file chose for it' : 'the first dead-load (D) case, else the first case, as the app\'s Basic 3D Solve' },
    ...(warnings.length ? { self_weight_warning: warnings.join(' ') } : {}),
  };
}

export const nowIso = () => new Date().toISOString();

/** The model's summary and its drawing, the answer of every tool that builds or changes one. */
export function built(m: StoredModel, extra: Record<string, unknown> = {}) {
  const mesh = takePreparation();
  return { data: { model: m.id, name: m.name, revision: m.revision, ...extra, ...(mesh ? { plates_meshed: mesh.meshed, ...(mesh.members_cut ? { members_cut_by_mesh: mesh.members_cut.slice(0, 100) } : {}) } : {}), summary: modelSummary() }, view: modelView(m.id, m.name) };
}
