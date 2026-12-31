import { combinationDefinition } from '../engine/loads/combination-definition';
import { loadGenerationOwner } from '../model/loads/generation-owner';
import { globalAxes } from '../features';
import { readSetup } from '../model/project-setup';
import { modelStore, type LoadCase } from '../store/model.svelte';
import { axesStore } from './axes.svelte';
import { axisTokensIn, loadNameIn, namesDirection, type AxesFrame } from './frame';

export { axisTokensIn };

type Factors = readonly { caseId: number; factor: number }[];
type CaseList = readonly (NamedCase & { id: number; type?: string })[];
export interface NamedCase { name: string; axisNamed?: boolean; pattern?: boolean; spectral?: unknown; includes?: Factors }
export interface NamedCombination { name: string; origin?: unknown; nameTyped?: boolean; factors?: Factors }

/** `cases`: the model's, for a case made of others, which its name lists by theirs. */
export function caseNameIn(f: AxesFrame, c: NamedCase, cases?: CaseList, depth = 0): string {
  if (!c.axisNamed || f.identity) return c.name;
  return (c.includes?.length && cases && depth < 4 && withPartsNamed(f, c.name, c.includes, cases, depth + 1)) || loadNameIn(f, c.name, !!c.pattern || !!c.spectral);
}

/** A name with each case it lists by the name that case goes by; null when it says an axis beside them. */
function withPartsNamed(f: AxesFrame, name: string, factors: Factors, cases: CaseList, depth = 0): string | null {
  const parts = new Map(cases.filter((c) => factors.some((x) => x.caseId === c.id) && namesDirection(c.name)).map((c) => [c.name, caseNameIn(f, c, cases, depth)]));
  if (parts.size === 0) return namesDirection(name) ? null : name;
  const listed = new RegExp([...parts.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  return namesDirection(name.replace(listed, '')) ? null : name.replace(listed, (n) => parts.get(n)!);
}

export function combinationNameIn(f: AxesFrame, c: NamedCombination, cases: CaseList): string {
  if (!c.origin || c.nameTyped || f.identity) return c.name;
  const { factors } = c;
  if (!factors?.length || cases.length === 0) return c.name;
  return withPartsNamed(f, c.name, factors, cases)
    ?? combinationDefinition(factors, cases.map((lc) => (factors.some((x) => x.caseId === lc.id) ? { ...lc, name: caseNameIn(f, lc, cases) } : lc)));
}

/**
 * A project saved before its axes could be chosen carries the cases Stabileo named with no mark. While the frame
 * is still the default those letters are the model's, so the first change of axes marks them: a case a load plan
 * wrote into, a notional one, a combination solved as a case or a crane's. One whose name the user typed in another
 * frame is left alone. `earlier`: the project was saved then, whatever axes it is read in now.
 */
export function markGeneratedCases(earlier = false): void {
  if (!earlier && !axesStore.frame.identity) return;
  const written = new Set(modelStore.loads.filter((l) => loadGenerationOwner((l.data as { generatedBy?: unknown }).generatedBy) === 'plan').map((l) => l.data.caseId ?? 1));
  for (const c of modelStore.model.loadCases) if (written.has(c.id) || c.notional || c.generated || c.alternatives === 'crane') modelStore.markLoadCaseAxisNamed(c.id);
}

/** A project that states neither units nor axes was saved before its axes could be chosen. */
export function markCasesOfEarlierProject(setup: unknown): void { if (!readSetup(setup)) markGeneratedCases(true); }

/** The cases of a draft, whose author names them in the model's axes; one it did not rename stays as it was. */
export function draftCases<T extends { loadCases?: readonly LoadCase[] }>(draft: T, before: { loadCases?: readonly LoadCase[] } | null): T {
  if (!globalAxes() || !Array.isArray(draft.loadCases)) return draft;
  const loadCases = draft.loadCases.map(({ axisNamed: _, ...c }) => {
    const same = before?.loadCases?.find((x) => x.id === c.id && x.name === c.name);
    return (same ? same.axisNamed : namesDirection(c.name)) ? { ...c, axisNamed: true } : c;
  });
  return { ...draft, loadCases };
}

export const caseNameShown = (c: NamedCase): string => caseNameIn(axesStore.frame, c, modelStore.model.loadCases);
export const combinationNameShown = (c: NamedCombination): string => combinationNameIn(axesStore.frame, c, modelStore.model.loadCases);

/** The name a case or a combination goes by on screen, a sheet or a report. */
export const caseNameOf = (id: number): string | undefined => { const c = modelStore.model.loadCases.find((x) => x.id === id); return c && caseNameShown(c); };
export const combinationNameOf = (id: number): string | undefined => { const c = modelStore.model.combinations.find((x) => x.id === id); return c && combinationNameShown(c); };
export const caseNames = (): Map<number, string> => new Map(modelStore.model.loadCases.map((c) => [c.id, caseNameShown(c)]));

/** The same cases or combinations under the names they go by, for what writes them down. Never to save them. */
export const namedCases = <T extends NamedCase>(cases: readonly T[]): T[] => (axesStore.frame.identity ? [...cases] : cases.map((c) => (c.axisNamed ? { ...c, name: caseNameShown(c), axisNamed: undefined } : c)));
export function namedCombinations<T extends NamedCombination>(combinations: readonly T[]): T[] {
  return axesStore.frame.identity ? [...combinations] : combinations.map((c) => ({ ...c, name: combinationNameShown(c) }));
}
export const combinationNames = (): Map<number, string> => new Map(namedCombinations(modelStore.model.combinations).map((c) => [c.id, c.name]));
