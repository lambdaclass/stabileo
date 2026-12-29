import table from './nbds-towns.json';

const TREE = table as Readonly<Record<string, Readonly<Record<string, number>>>>;

/** Annex I, Table 6: the peak ground acceleration of 475 years in 273 towns, % of g, by department. */
export const DEPARTMENTS: readonly string[] = Object.keys(TREE);
export const townsOf = (department: string): readonly string[] => (Object.hasOwn(TREE, department) ? Object.keys(TREE[department]!) : []);
export const townKey = (department: string, town: string): string => `${department}/${town}`;

export interface Town { department: string; town: string; s0: number }
export function townOf(key: string | undefined): Town | undefined {
  if (typeof key !== 'string') return undefined;
  const cut = key.indexOf('/');
  const department = key.slice(0, cut), town = key.slice(cut + 1);
  if (cut < 1 || !Object.hasOwn(TREE, department) || !Object.hasOwn(TREE[department]!, town)) return undefined;
  return { department, town, s0: Math.round(TREE[department]![town]! * 100) / 1e4 };
}
export const townCount = (): number => DEPARTMENTS.reduce((n, d) => n + townsOf(d).length, 0);
