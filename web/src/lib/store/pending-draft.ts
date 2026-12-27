import type { ModelSnapshot } from './history.svelte';

/** The model a tab had accepted before a draft was put on its canvas, with the self-weight setting the draft may have turned. */
export interface AcceptedModel {
  model: ModelSnapshot;
  selfWeight: { on: boolean; caseId: number | null } | null;
}

const watched = new Map<string, () => AcceptedModel | null>();

/**
 * A draft put on a tab's canvas to be accepted or left is not that tab's model yet. Whoever
 * holds one says here which model the tab had accepted, and everything that saves, syncs or
 * exports the tab as a project writes that one while the draft waits.
 */
export const pendingDrafts = {
  watch(tabId: string, accepted: () => AcceptedModel | null): void { watched.set(tabId, accepted); },
  unwatch(tabId: string): void { watched.delete(tabId); },
  acceptedIn(tabId: string | null | undefined): AcceptedModel | null { return watched.get(tabId ?? '')?.() ?? null; },
};

/** A tab as a saved session keeps it: with the model it had accepted, when a draft waits on it. */
export function storedDraftTab<T extends { id: string; modelSnapshot: ModelSnapshot }>(tab: T): T {
  const accepted = pendingDrafts.acceptedIn(tab.id);
  if (!accepted) return tab;
  const weight = accepted.selfWeight ? { includeSelfWeight: accepted.selfWeight.on, selfWeightCaseId: accepted.selfWeight.caseId } : {};
  return { ...tab, modelSnapshot: accepted.model, ...weight };
}
