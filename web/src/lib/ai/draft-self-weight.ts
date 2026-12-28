import { t } from '../i18n';
import { historyStore } from '../store/history.svelte';
import { uiStore } from '../store/ui.svelte';
import type { Assumption } from './assumptions';
import { parseAction } from './capabilities/actions';
import type { ToolCall } from './conversation';

/** What the tool of a new beam was told of the members' own weight: true or false as asked, null when it was not said and the project keeps its setting. */
export function selfWeightTold(call: ToolCall | null | undefined): boolean | null {
  if (!call) return null;
  const { interpretation: _said, ...params } = call.input as Record<string, unknown>;
  let action;
  try { action = parseAction(call.name, params); } catch { return null; }
  if (action?.action !== 'create_beam' && action?.action !== 'create_cantilever') return null;
  return action.params.self_weight ?? null;
}

/** Sets the project as the tool said, keeping what it was in `held` for the draft to give back; told nothing, it touches nothing. */
export function takeSelfWeight(held: { selfWeightBeforeDraft: { on: boolean; caseId: number | null } | null; selfWeightAsDrafted: number | null }, told: boolean | null): void {
  if (told === null) return;
  held.selfWeightBeforeDraft ??= { on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId };
  uiStore.includeSelfWeight = told;
  held.selfWeightAsDrafted = uiStore.selfWeightMark;
}

/**
 * On applying: leaves what the draft did to the project's self-weight on the draft's undo step, so
 * undoing the applied model gives the setting back and redoing it sets it again. Nothing is tied
 * when it was set again while the draft waited: it is the person's then.
 */
export function tieSelfWeight(held: { selfWeightBeforeDraft: { on: boolean; caseId: number | null } | null; selfWeightAsDrafted: number | null; draftStep: object | null }): void {
  const before = held.selfWeightBeforeDraft;
  const after = { on: uiStore.includeSelfWeight, caseId: uiStore.selfWeightCaseId };
  if (!before || uiStore.selfWeightMark !== held.selfWeightAsDrafted) return;
  if (before.on === after.on && before.caseId === after.caseId) return;
  historyStore.tieSelfWeight(held.draftStep, { ...before }, after);
}

/** Writes on the draft what its tool was told and what the calculation will read, among what the model assumes. */
export function saySelfWeight(draft: { assumptions?: Assumption[]; selfWeight?: boolean | null }, told: boolean | null): void {
  draft.selfWeight = told;
  draft.assumptions = [...(draft.assumptions ?? []), selfWeightAssumption(told, uiStore.includeSelfWeight)];
}

/** `on` is the setting the calculation will read; it is the tool's only while it is still what the tool said. */
export function selfWeightAssumption(told: boolean | null, on: boolean): Assumption {
  const asTold = told === on;
  return {
    key: 'selfWeight',
    label: t('ai.as.selfWeight'),
    value: t(on ? (asTold ? 'ai.as.selfWeightCounted' : 'ai.as.selfWeightCountedKept') : (asTold ? 'ai.as.selfWeightLeftOut' : 'ai.as.selfWeightLeftOutKept')),
    source: asTold ? 'assistant' : 'app',
  };
}
