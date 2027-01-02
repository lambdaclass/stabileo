import { loadGenerationOwner } from '../model/loads/generation-owner';
import { globalAxes } from '../features';
import { readSetup } from '../model/project-setup';
import { modelStore, type LoadCase } from '../store/model.svelte';
import { axesStore } from './axes.svelte';
import { axisTokensIn, namesDirection } from './frame';
import { namesApart } from './names-apart.svelte';
import { caseNameIn, caseNamesIn, combinationNameIn, combinationNamesIn, type NamedCase, type NamedCombination } from './names-in';

export { axisTokensIn };

export { caseNameIn, caseNamesIn, combinationNameIn, combinationNamesIn } from './names-in';
export type { NamedCase, NamedCombination } from './names-in';

/**
 * A project saved before its axes could be chosen carries the cases Stabileo named with no mark. While the frame
 * is still the default those letters are the model's, so the first change of axes marks them: a case a load plan
 * wrote into, a notional one, a combination solved as a case or a crane's. One whose name the user typed in another
 * frame is left alone. `earlier`: the project was saved then, whatever axes it is read in now.
 */
export function markGeneratedCases(earlier = false): void {
  if (!earlier && !axesStore.frame.identity) return;
  const written = new Set(modelStore.loads.filter((l) => loadGenerationOwner((l.data as { generatedBy?: unknown }).generatedBy) === 'plan').map((l) => l.data.caseId ?? 1));
  for (const c of modelStore.model.loadCases) if (!c.nameTyped && (written.has(c.id) || c.notional || c.generated || c.alternatives === 'crane')) modelStore.markLoadCaseAxisNamed(c.id);
}

/** A project that states neither units nor axes was saved before its axes could be chosen. */
export function markCasesOfEarlierProject(setup: unknown): void { if (!readSetup(setup)) markGeneratedCases(true); }

interface WithCases { loadCases?: readonly Pick<LoadCase, 'id' | 'name' | 'axisNamed'>[] }

/** The cases of a draft, whose author names them in the model's axes; one it did not rename stays as it was. */
export function draftCases<T extends WithCases>(draft: T, before: WithCases | null): T {
  if (!globalAxes() || !Array.isArray(draft.loadCases)) return draft;
  const loadCases = draft.loadCases.map(({ axisNamed: _, ...c }) => {
    const same = before?.loadCases?.find((x) => x.id === c.id && x.name === c.name);
    return (same ? same.axisNamed : namesDirection(c.name)) ? { ...c, axisNamed: true } : c;
  });
  return { ...draft, loadCases };
}

const inModel = <T extends { id: number; name: string }>(list: readonly T[], c: { id?: number; name: string }): boolean => list.some((x) => x.id === c.id && x.name === c.name);

export function caseNameShown(c: NamedCase): string {
  const f = axesStore.frame;
  if (f.identity) return c.name;
  const own = c.id === undefined ? undefined : namesApart.cases.get(c.id);
  return own !== undefined && inModel(modelStore.model.loadCases, c) ? own : caseNameIn(f, c, modelStore.model.loadCases);
}

export function combinationNameShown(c: NamedCombination): string {
  const f = axesStore.frame;
  if (f.identity) return c.name;
  const own = c.id === undefined ? undefined : namesApart.combinations.get(c.id);
  return own !== undefined && inModel(modelStore.model.combinations, c) ? own : combinationNameIn(f, c, modelStore.model.loadCases, caseNameShown);
}

/** The name a case or a combination goes by on screen, a sheet or a report. */
export const caseNameOf = (id: number): string | undefined => { const c = modelStore.model.loadCases.find((x) => x.id === id); return c && caseNameShown(c); };
export const combinationNameOf = (id: number): string | undefined => { const c = modelStore.model.combinations.find((x) => x.id === id); return c && combinationNameShown(c); };
export const caseNames = (): Map<number, string> => caseNamesIn(axesStore.frame, modelStore.model.loadCases);
export const combinationNames = (): Map<number, string> => combinationNamesIn(axesStore.frame, modelStore.model.combinations, modelStore.model.loadCases);

/** The same cases or combinations under the names they go by, for what writes them down. Never to save them. */
function underNames<T extends { id?: number; name: string }>(list: readonly T[], model: readonly { id: number; name: string }[], names: Map<number, string>, alone: (c: T) => string): string[] {
  const kept = new Map(model.map((c) => [c.id, c.name]));
  return list.map((c) => (c.id !== undefined && kept.get(c.id) === c.name ? names.get(c.id)! : alone(c)));
}
export function namedCases<T extends NamedCase>(cases: readonly T[]): T[] {
  if (axesStore.frame.identity) return [...cases];
  const names = underNames(cases, modelStore.model.loadCases, caseNames(), caseNameShown);
  return cases.map((c, i) => (c.axisNamed ? { ...c, name: names[i]!, axisNamed: undefined } : c));
}
export function namedCombinations<T extends NamedCombination>(combinations: readonly T[]): T[] {
  if (axesStore.frame.identity) return [...combinations];
  const names = underNames(combinations, modelStore.model.combinations, combinationNames(), combinationNameShown);
  return combinations.map((c, i) => ({ ...c, name: names[i]! }));
}
