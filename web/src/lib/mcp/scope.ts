/** Which load case or combination a call means, named exactly: never the first one by default when there are several. */
import { modelStore } from '../store/model.svelte';
import { ToolRefusal } from './workspace';

export type Scope = { kind: 'case' | 'combo'; id: number };

const listCases = () => modelStore.model.loadCases.map((c) => `${c.id} "${c.name}" (${c.type || 'no type'})`).join(', ');
const listCombos = () => modelStore.combinations.map((c) => `${c.id} "${c.name}"`).join(', ') || 'none';

/** A load case by id, exact name or type; a type two cases share is refused as ambiguous. */
export function caseIdOf(key: unknown): number {
  const cases = modelStore.model.loadCases;
  const k = String(key).trim();
  const byId = cases.find((c) => String(c.id) === k);
  if (byId) return byId.id;
  const byName = cases.filter((c) => c.name.toLowerCase() === k.toLowerCase());
  if (byName.length === 1) return byName[0]!.id;
  const byType = cases.filter((c) => String(c.type).toLowerCase() === k.toLowerCase());
  if (byName.length > 1 || byType.length > 1) {
    throw new ToolRefusal(`"${k}" names more than one load case.`, `Name one by id: ${listCases()}.`);
  }
  if (byType.length === 1) return byType[0]!.id;
  throw new ToolRefusal(`No load case "${k}".`, `The cases are ${listCases()}.`);
}

export function comboIdOf(key: unknown): number {
  const k = String(key).trim();
  const hit = modelStore.combinations.find((c) => String(c.id) === k) ?? modelStore.combinations.find((c) => c.name.toLowerCase() === k.toLowerCase());
  if (!hit) throw new ToolRefusal(`No combination "${k}".`, `The combinations are ${listCombos()}.`);
  return hit.id;
}

/** The cases that carry something: loads, or self-weight in a dead case when it is on. */
export function loadedCases(selfWeight: boolean): number[] {
  const firstDead = modelStore.model.loadCases.find((c) => c.type === 'D')?.id;
  return modelStore.model.loadCases
    .filter((c) => modelStore.loads.some((l) => ((l.data as { caseId?: number }).caseId ?? 1) === c.id) || (selfWeight && c.id === firstDead))
    .map((c) => c.id);
}

/**
 * The case or combination the arguments name. With neither, only a model whose loads are all in
 * one case and that has no combinations has an answer; anything else is asked for by name.
 */
export function scopeOf(args: Record<string, unknown>, selfWeight: boolean): Scope {
  const hasCase = args.case !== undefined && args.case !== null && args.case !== '';
  const hasCombo = args.combination !== undefined && args.combination !== null && args.combination !== '';
  if (hasCase && hasCombo) throw new ToolRefusal('Give a case or a combination, not both.');
  if (hasCombo) return { kind: 'combo', id: comboIdOf(args.combination) };
  if (hasCase) return { kind: 'case', id: caseIdOf(args.case) };
  const loaded = loadedCases(selfWeight);
  if (modelStore.combinations.length === 0 && loaded.length === 1) return { kind: 'case', id: loaded[0]! };
  throw new ToolRefusal('Say which load case or combination.', `Cases: ${listCases()}. Combinations: ${listCombos()}.`);
}

export function scopeName(s: Scope): string {
  if (s.kind === 'combo') return `combination ${s.id} "${modelStore.combinations.find((c) => c.id === s.id)?.name ?? ''}"`;
  return `case ${s.id} "${modelStore.model.loadCases.find((c) => c.id === s.id)?.name ?? ''}"`;
}

/** The case's or combination's own name, for a label. */
export function scopeLabel(s: Scope): string {
  return (s.kind === 'combo' ? modelStore.combinations.find((c) => c.id === s.id)?.name : modelStore.model.loadCases.find((c) => c.id === s.id)?.name) ?? String(s.id);
}
