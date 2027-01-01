import { combinationDefinition } from '../engine/loads/combination-definition';
import { loadNameIn, namesDirection, type AxesFrame } from './frame';

type Factors = readonly { caseId: number; factor: number }[];
type CaseList = readonly (NamedCase & { id: number; type?: string })[];
export interface NamedCase { id?: number; name: string; axisNamed?: boolean; pattern?: boolean; spectral?: unknown; includes?: Factors }
export interface NamedCombination { id?: number; name: string; origin?: unknown; axisNamed?: boolean; nameTyped?: boolean; factors?: Factors }

/** One case's own name. What writes them all down takes `caseNamesIn`, which keeps them apart. */
export function caseNameIn(f: AxesFrame, c: NamedCase, cases?: CaseList, depth = 0): string {
  if (!c.axisNamed || f.identity) return c.name;
  return (c.includes?.length && cases && depth < 4 && withPartsNamed(c.name, c.includes, cases, (x) => caseNameIn(f, x, cases, depth + 1))) || loadNameIn(f, c.name, !!c.pattern || !!c.spectral);
}

/** A name with each case it lists by the name that case goes by; null when it says an axis beside them. */
function withPartsNamed(name: string, factors: Factors, cases: CaseList, shown: (c: CaseList[number]) => string): string | null {
  const parts = new Map(cases.filter((c) => factors.some((x) => x.caseId === c.id) && namesDirection(c.name)).map((c) => [c.name, shown(c)]));
  if (parts.size === 0) return namesDirection(name) ? null : name;
  const listed = new RegExp([...parts.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
  return namesDirection(name.replace(listed, '')) ? null : name.replace(listed, (n) => parts.get(n)!);
}

export function combinationNameIn(f: AxesFrame, c: NamedCombination, cases: CaseList, shown: (c: CaseList[number]) => string = (x) => caseNameIn(f, x, cases)): string {
  if (!(c.origin || c.axisNamed) || c.nameTyped || f.identity) return c.name;
  const { factors } = c;
  if (!factors?.length || cases.length === 0) return c.name;
  return withPartsNamed(c.name, factors, cases, shown)
    ?? combinationDefinition(factors, cases.map((lc) => (factors.some((x) => x.caseId === lc.id) ? { ...lc, name: shown(lc) } : lc)));
}

/**
 * Sheets, files and reports know a case or a combination by its name. Where the user's axes would spell a generated
 * name as one already there (theirs, typed «Wind +Z»), it carries its number: names that differ in the model differ here.
 */
function apart<T extends { id: number; name: string }>(items: readonly T[], plain: (c: T) => string): Map<number, string> {
  const names = items.map(plain), taken = new Map<string, string>(), out = new Map<number, string>();
  items.forEach((c, i) => { if (names[i] === c.name) taken.set(c.name, c.name); });
  items.forEach((c, i) => {
    let own = names[i]!;
    if (own === c.name) return;
    while ((taken.get(own) ?? c.name) !== c.name) own += ` (#${c.id})`;
    taken.set(own, c.name);
    if (own !== names[i]) out.set(c.id, own);
  });
  return out;
}

export const casesApart = (f: AxesFrame, cases: CaseList): Map<number, string> => (f.identity ? new Map() : apart(cases, (c) => caseNameIn(f, c, cases)));
export const combinationsApart = (f: AxesFrame, combinations: readonly (NamedCombination & { id: number })[], cases: CaseList, own = casesApart(f, cases)): Map<number, string> =>
  (f.identity ? new Map() : apart(combinations, (c) => combinationNameIn(f, c, cases, (x) => own.get(x.id) ?? caseNameIn(f, x, cases))));

export function caseNamesIn(f: AxesFrame, cases: CaseList): Map<number, string> {
  const own = casesApart(f, cases);
  return new Map(cases.map((c) => [c.id, own.get(c.id) ?? caseNameIn(f, c, cases)]));
}

export function combinationNamesIn(f: AxesFrame, combinations: readonly (NamedCombination & { id: number })[], cases: CaseList): Map<number, string> {
  const named = caseNamesIn(f, cases), own = combinationsApart(f, combinations, cases);
  return new Map(combinations.map((c) => [c.id, own.get(c.id) ?? combinationNameIn(f, c, cases, (x) => named.get(x.id)!)]));
}

const unnumbered = (name: string) => name.replace(/(?: \(#\d+\))+$/, '');

/** The names a file kept beside those it shows: where the reader left them alone, they go on following the axes. */
export function followAxes<T extends { id: number; name: string; axisNamed?: boolean }>(items: readonly T[], kept: ReadonlyMap<number, string>, shown: (c: T) => string): void {
  for (const c of items) {
    const name = kept.get(c.id);
    if (name === undefined || !namesDirection(name)) continue;
    const generated = { ...c, name, axisNamed: true };
    if (unnumbered(shown(generated)) === unnumbered(c.name)) Object.assign(c, { name, axisNamed: true });
  }
}
