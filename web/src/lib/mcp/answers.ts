/** What every tool that builds or changes a model answers with, and the clean-up a new model gets. */
import { modelStore } from '../store/model.svelte';
import { untouchedDefaults, DEFAULT_CASE_NAME_KEYS } from '../model/default-loads';
import { t } from '../i18n';
import { modelSummary } from './results';
import { modelView } from './view';
import type { StoredModel } from './workspace';

/** The default cases and combinations nobody loaded or edited, which would only crowd the results. */
export function dropUntouchedDefaults(): void {
  const { cases, combinations } = untouchedDefaults(modelStore.model.loadCases, modelStore.combinations, modelStore.loads as never, (type) => t(DEFAULT_CASE_NAME_KEYS[type]));
  for (const id of combinations) modelStore.removeCombination(id);
  for (const id of cases) modelStore.removeLoadCase(id);
}

export const nowIso = () => new Date().toISOString();

/** The model's summary and its drawing, the answer of every tool that builds or changes one. */
export function built(m: StoredModel, extra: Record<string, unknown> = {}) {
  return { data: { model: m.id, name: m.name, revision: m.revision, ...extra, summary: modelSummary() }, view: modelView(m.id, m.name) };
}
