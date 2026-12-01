import { caseSolverLoads3D, comboSolverLoads3D, type ModelData } from './solver-service';
import type { SolverInput3D, SolverLoad3D } from './types-3d';
import type { LoadCase, LoadCombination } from '../store/model.svelte';

export type LoadSource = 'all' | `case:${number}` | `combo:${number}`;

type SourceModel = ModelData & { loadCases: LoadCase[]; combinations: LoadCombination[] };

export function loadSourceOptions(cases: readonly LoadCase[], combos: readonly LoadCombination[]): Array<{ value: LoadSource; kind: 'all' | 'case' | 'combo'; id?: number }> {
  return [
    { value: 'all', kind: 'all' },
    ...combos.map((c) => ({ value: `combo:${c.id}` as LoadSource, kind: 'combo' as const, id: c.id })),
    ...cases.map((c) => ({ value: `case:${c.id}` as LoadSource, kind: 'case' as const, id: c.id })),
  ];
}

function parse(source: LoadSource): { kind: 'case' | 'combo'; id: number } | null {
  if (source === 'all') return null;
  const [kind, id] = source.split(':');
  return { kind: kind as 'case' | 'combo', id: Number(id) };
}

function casesOf(model: SourceModel, source: { kind: 'case' | 'combo'; id: number }): LoadCase[] | null {
  if (source.kind === 'case') {
    const lc = model.loadCases.find((c) => c.id === source.id);
    return lc ? [lc] : null;
  }
  const combo = model.combinations.find((c) => c.id === source.id);
  if (!combo) return null;
  const ids = new Set(combo.factors.filter((f) => f.factor !== 0).map((f) => f.caseId));
  const cases = model.loadCases.filter((c) => ids.has(c.id));
  return cases.length === ids.size && cases.length > 0 ? cases : null;
}

/** Why a source cannot be solved as one static load set, as an i18n key; null when it can. */
export function loadSourceRefusal(model: SourceModel, source: LoadSource): string | null {
  const s = parse(source);
  if (!s) return null;
  const cases = casesOf(model, s);
  if (!cases) return 'proAnalysis.loadsGone';
  if (s.kind === 'combo') {
    const combo = model.combinations.find((c) => c.id === s.id)!;
    if (combo.method === 'srss' || combo.method === 'abs') return 'proAnalysis.loadsNotLinear';
  }
  if (cases.some((c) => c.spectral)) return 'proAnalysis.loadsSpectral';
  const ids = new Set(cases.map((c) => c.id));
  if (model.loads.some((l) => l.type === 'displacement3d' && ids.has((l.data as { caseId?: number }).caseId ?? 1))) return 'proAnalysis.loadsImposed';
  return null;
}

/**
 * The input with only the chosen case's loads, or the combination's factored ones. The input must be
 * built without the cases' imposed displacements (`loadSourceRefusal` refuses a source that has them).
 */
export function withLoadSource(model: SourceModel, input: SolverInput3D, source: LoadSource, includeSelfWeight: boolean, leftHand: boolean): SolverInput3D {
  const s = parse(source);
  if (!s) return input;
  const refusal = loadSourceRefusal(model, source);
  if (refusal) throw new Error(refusal);
  const cases = casesOf(model, s)!;
  const perCase = caseSolverLoads3D(model, cases, includeSelfWeight, leftHand, input);
  const loads: SolverLoad3D[] = s.kind === 'case'
    ? perCase.get(s.id) ?? []
    : comboSolverLoads3D(model.combinations.find((c) => c.id === s.id)!, perCase);
  return { ...input, loads };
}
