/** What every tool that builds or changes a model answers with, and the clean-up a new model gets. */
import { modelStore } from '../store/model.svelte';
import { untouchedDefaults, DEFAULT_CASE_NAME_KEYS } from '../model/default-loads';
import { t } from '../i18n';
import { modelSummary } from './results';
import { modelView } from './view';
import type { StoredModel } from './workspace';

/** The default cases and combinations nobody loaded or edited, which would only crowd the results; the dead-load case stays, for the self-weight. */
export function dropUntouchedDefaults(): void {
  const { cases, combinations } = untouchedDefaults(modelStore.model.loadCases, modelStore.combinations, modelStore.loads as never, (type) => t(DEFAULT_CASE_NAME_KEYS[type]));
  const keptDead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
  for (const id of combinations) modelStore.removeCombination(id);
  for (const id of cases) if (id !== keptDead) modelStore.removeLoadCase(id);
}

/** Where the self-weight goes: the app adds it to every dead-load (D) case, so the answer names them, and says when there is none to take it. */
export function selfWeightNote(on: boolean): Record<string, unknown> {
  if (!on) return { self_weight: false };
  const dead = modelStore.model.loadCases.filter((c) => c.type === 'D');
  if (!dead.length) return { self_weight: 'requested but not applied: the model has no dead-load (D) case to carry it' };
  return {
    self_weight: { in_cases: dead.map((c) => `${c.id} "${c.name}"`) },
    ...(dead.length > 1 ? { self_weight_warning: `Self-weight is added to each of the ${dead.length} dead-load cases: a combination that adds them counts it ${dead.length} times.` } : {}),
  };
}

export const nowIso = () => new Date().toISOString();

/** The model's summary and its drawing, the answer of every tool that builds or changes one. */
export function built(m: StoredModel, extra: Record<string, unknown> = {}) {
  return { data: { model: m.id, name: m.name, revision: m.revision, ...extra, summary: modelSummary() }, view: modelView(m.id, m.name) };
}
