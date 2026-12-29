import table from './e030-districts.json';
import type { Zone } from './inputs';

type Tree = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;
const TREE = table as Tree;

/** Annex II, as the table prints it: department, province and district, separated by a slash, to their seismic zone. */
export const DEPARTMENTS: readonly string[] = Object.keys(TREE);
export const provincesOf = (department: string): readonly string[] => (Object.hasOwn(TREE, department) ? Object.keys(TREE[department]!) : []);
export const districtsOf = (department: string, province: string): readonly string[] =>
  Object.hasOwn(TREE, department) && Object.hasOwn(TREE[department]!, province) ? Object.keys(TREE[department]![province]!) : [];
export const districtKey = (department: string, province: string, district: string): string => `${department}/${province}/${district}`;

export interface District { department: string; province: string; district: string; zone: Zone }
export function district(key: string | undefined): District | undefined {
  if (typeof key !== 'string') return undefined;
  const [department, province, name, ...rest] = key.split('/');
  if (rest.length || !department || !province || !name) return undefined;
  const zone = districtsOf(department, province).includes(name) ? TREE[department]![province]![name] : undefined;
  return zone === undefined ? undefined : { department, province, district: name, zone: zone as Zone };
}
export const districtCount = (): number => DEPARTMENTS.reduce((n, d) => n + provincesOf(d).reduce((m, p) => m + districtsOf(d, p).length, 0), 0);
