/** Which load case or combination a call means, named exactly: never the first one by default when there are several. */
import { modelStore } from '../store/model.svelte';
import { ToolRefusal } from './refusal';
import { selfWeightPlan } from './answers';
import { spectralComputed } from './solve-mode';

export type Scope = { kind: 'case' | 'combo'; id: number };

class NotFound extends ToolRefusal {}

const listCases = () => modelStore.model.loadCases.map((c) => `${c.id} "${c.name}" (${c.type || 'no type'})`).join(', ');
const listCombos = () => modelStore.combinations.map((c) => `${c.id} "${c.name}"`).join(', ') || 'none';

/**
 * One rule for naming cases and combinations, the same everywhere: an id, or a name compared
 * without regard to capitals, or (cases only) a type. A key that reaches more than one entry by
 * any of these (one's id and another's name, a name and another's type, a type two cases share)
 * is refused instead of picked.
 */
function resolve<T extends { id: number; name: string; type?: string }>(items: T[], key: unknown, what: string, list: () => string, byType: boolean): T {
  const k = String(key ?? '').trim();
  if (!k) throw new ToolRefusal(`Name the ${what}.`, `The ${what}s are ${list()}.`);
  const lower = k.toLowerCase();
  const byId = items.filter((c) => String(c.id) === k);
  const byName = items.filter((c) => c.name.trim().toLowerCase() === lower);
  const typed = byType ? items.filter((c) => String(c.type ?? '').toLowerCase() === lower) : [];
  const hits = new Set([...byId, ...byName, ...typed]);
  if (hits.size === 1) return [...hits][0]!;
  if (hits.size > 1) {
    const how = [byId.length ? 'an id' : '', byName.length ? `${byName.length > 1 ? 'several names' : 'a name'}` : '', typed.length ? `${typed.length > 1 ? 'a type several share' : 'a type'}` : ''].filter(Boolean).join(', ');
    throw new ToolRefusal(`"${k}" names more than one ${what} (${how}).`, `Name one by id: ${list()}.`);
  }
  throw new NotFound(`No ${what} "${k}".`, `The ${what}s are ${list()}.`);
}

export function caseIdOf(key: unknown): number {
  return resolve(modelStore.model.loadCases, key, 'load case', listCases, true).id;
}

export function comboIdOf(key: unknown): number {
  return resolve(modelStore.combinations, key, 'combination', listCombos, false).id;
}

/** A case or a combination named by one key, for an argument that takes either: refused when the key names one of each. */
export function caseOrComboOf(key: unknown): Scope {
  const tries = [{ kind: 'combo' as const, f: comboIdOf }, { kind: 'case' as const, f: caseIdOf }].map(({ kind, f }) => {
    try { return { kind, id: f(key) }; } catch (e) { if (e instanceof NotFound) return null; throw e; }
  }).filter((x): x is Scope => !!x);
  if (tries.length > 1) throw new ToolRefusal(`"${String(key)}" names both a combination and a load case.`, `Combinations: ${listCombos()}. Cases: ${listCases()}. Use the id of one, with the argument for its kind.`);
  if (!tries.length) throw new ToolRefusal(`No combination or load case "${String(key)}".`, `Combinations: ${listCombos()}. Cases: ${listCases()}.`);
  return tries[0]!;
}

/** The case a load goes in when the call names none: the only case, or a refusal when there are several. */
export function defaultCaseId(key: unknown): number {
  if (key !== undefined && key !== null && key !== '') return caseIdOf(key);
  const cases = modelStore.model.loadCases;
  if (cases.length === 1) return cases[0]!.id;
  if (!cases.length) return 1;
  throw new ToolRefusal('Say which load case the load goes in: the model has several.', `Cases: ${listCases()}.`);
}

/** A name a new case or combination may take: not empty, not a bare number (it would read as an id), not another's name in any capitalisation. */
export function checkNewName(name: unknown, taken: string[], what: string): string {
  const n = typeof name === 'string' ? name.trim() : '';
  if (!n) throw new ToolRefusal(`A ${what} needs a name.`);
  if (/^\d+$/.test(n)) throw new ToolRefusal(`"${n}" cannot name a ${what}: a bare number reads as an id.`, 'Use a word, e.g. "Case 2".');
  if (taken.some((t) => t.trim().toLowerCase() === n.toLowerCase())) throw new ToolRefusal(`Two ${what}s would be called "${n}".`, 'Names are compared without regard to capitals.');
  return n;
}

/** The cases that carry something: loads, or the self-weight when it is on. */
export function loadedCases(selfWeight: boolean): number[] {
  const weighted = selfWeightPlan(selfWeight).cases;
  return modelStore.model.loadCases
    .filter((c) => (c.spectral && spectralComputed()) || modelStore.loads.some((l) => ((l.data as { caseId?: number }).caseId ?? 1) === c.id) || weighted.includes(c.id))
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

/** Why a scope of the solved model has no result. */
export function noResult(s: Scope): string {
  const cases = s.kind === 'case' ? [s.id] : (modelStore.combinations.find((c) => c.id === s.id)?.factors ?? []).filter((f) => f.factor !== 0).map((f) => f.caseId);
  const spectral = modelStore.model.loadCases.some((c) => c.spectral && cases.includes(c.id));
  return `${scopeName(s)} has no result: ${spectral && !spectralComputed() ? 'it takes a response-spectrum case, which is not computed here' : 'it carries no load'}.`;
}

export function scopeName(s: Scope): string {
  if (s.kind === 'combo') return `combination ${s.id} "${modelStore.combinations.find((c) => c.id === s.id)?.name ?? ''}"`;
  return `case ${s.id} "${modelStore.model.loadCases.find((c) => c.id === s.id)?.name ?? ''}"`;
}

/** The case's or combination's own name, for a label. */
export function scopeLabel(s: Scope): string {
  return (s.kind === 'combo' ? modelStore.combinations.find((c) => c.id === s.id)?.name : modelStore.model.loadCases.find((c) => c.id === s.id)?.name) ?? String(s.id);
}
