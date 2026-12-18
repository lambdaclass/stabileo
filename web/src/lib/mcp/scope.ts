/** Which load case or combination a call means, named exactly: never the first one by default when there are several. */
import { modelStore } from '../store/model.svelte';
import { ToolRefusal } from './workspace';

export type Scope = { kind: 'case' | 'combo'; id: number };

const listCases = () => modelStore.model.loadCases.map((c) => `${c.id} "${c.name}" (${c.type || 'no type'})`).join(', ');
const listCombos = () => modelStore.combinations.map((c) => `${c.id} "${c.name}"`).join(', ') || 'none';

/**
 * One rule for naming cases and combinations, the same everywhere: an id, or a name compared
 * without regard to capitals, or (cases only) a type. Anything that matches more than one, or
 * a number that is one entry's id and another's name, is refused instead of picked.
 */
function resolve<T extends { id: number; name: string; type?: string }>(items: T[], key: unknown, what: string, list: () => string, byType: boolean): T {
  const k = String(key).trim();
  const lower = k.toLowerCase();
  const byId = items.filter((c) => String(c.id) === k);
  const byName = items.filter((c) => c.name.trim().toLowerCase() === lower);
  const hits = new Set([...byId, ...byName]);
  if (hits.size > 1) throw new ToolRefusal(`"${k}" names more than one ${what}${byId.length && byName.length ? ' (an id and another\'s name)' : ''}.`, `Name one by id: ${list()}.`);
  if (hits.size === 1) return [...hits][0]!;
  if (byType) {
    const t = items.filter((c) => String(c.type ?? '').toLowerCase() === lower && lower !== '');
    if (t.length > 1) throw new ToolRefusal(`"${k}" names more than one ${what}.`, `Name one by id: ${list()}.`);
    if (t.length === 1) return t[0]!;
  }
  throw new ToolRefusal(`No ${what} "${k}".`, `The ${what}s are ${list()}.`);
}

export function caseIdOf(key: unknown): number {
  return resolve(modelStore.model.loadCases, key, 'load case', listCases, true).id;
}

export function comboIdOf(key: unknown): number {
  return resolve(modelStore.combinations, key, 'combination', listCombos, false).id;
}

/** A name a new case or combination may take: not empty, not a bare number (it would read as an id), not another's name in any capitalisation. */
export function checkNewName(name: unknown, taken: string[], what: string): string {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n) throw new ToolRefusal(`A ${what} needs a name.`);
  if (/^\d+$/.test(n)) throw new ToolRefusal(`"${n}" cannot name a ${what}: a bare number reads as an id.`, 'Use a word, e.g. "Case 2".');
  if (taken.some((t) => t.trim().toLowerCase() === n.toLowerCase())) throw new ToolRefusal(`Two ${what}s would be called "${n}".`, 'Names are compared without regard to capitals.');
  return n;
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
