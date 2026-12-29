import { isCompositeCase, loadCasesWithDirectEffects, symbolOfCase, type CombinationCase } from './combination-cases';

interface Loaded {
  loadCases?: ReadonlyArray<CombinationCase & { solve?: boolean; spectral?: unknown; notional?: unknown }>;
  loads?: ReadonlyArray<{ data: { caseId?: unknown } & Record<string, unknown> }>;
  combinations?: ReadonlyArray<{ factors: ReadonlyArray<{ caseId: number; factor: number }> }>;
  analysis?: unknown;
}

/**
 * The cases with loads that no combination takes, in a model that has combinations: what design and
 * the checks never see. A case taken into another one, or kept only to build others, is not left out.
 */
export function loadCasesOutOfCombinations(m: Loaded): Array<{ id: number; name: string; alternatives?: string; pattern?: boolean }> {
  const cases = m.loadCases ?? [], combos = m.combinations ?? [];
  if (!combos.length) return [];
  const taken = new Set(combos.flatMap((c) => c.factors.filter((f) => f.factor !== 0).map((f) => f.caseId)));
  for (const c of cases) for (const i of (c.includes ?? []) as ReadonlyArray<{ caseId: number }>) taken.add(i.caseId);
  const loaded = loadCasesWithDirectEffects({ loadCases: cases, loads: m.loads ?? [], analysis: m.analysis as never });
  return cases.filter((c) => loaded.has(c.id) && !taken.has(c.id) && c.solve !== false && !isCompositeCase(c) && symbolOfCase(c) !== null);
}
