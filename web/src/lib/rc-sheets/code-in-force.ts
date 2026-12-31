/** The concrete code a project's data puts in force, and which of them says so: what the sheets design to and what a saved project is told changed read it from here. */
import { designOnlyHome } from '../codes/jurisdictions';
import { loadFamilyOfRegulations, type LoadFamilyChoice } from '../codes/families/stacks';
import type { ProjectRegulations } from '../codes/roles';
import { SHEET_CODES, sheetCodeOfOption, type SheetCode } from './types';

const FROM_LOAD_FAMILY: Record<LoadFamilyChoice, SheetCode> = {
  cirsoc: 'cirsoc201-2025',
  eurocode: 'en1992-1-1',
  uk: 'bs-en1992-1-1',
  us: 'aci318-19',
  turkey: 'ts500-2000',
  ecuador: 'aci318-19',
  brazil: 'nbr6118-2023',
  mexico: 'ntc-concreto-2023',
  india: 'is456-2000',
  colombia: 'nsr10-c-2010',
  peru: 'e060-2009',
  bangladesh: 'bnbc2020-concrete',
  pakistan: 'aci318-19',
  chile: 'ds60-2011',
  bolivia: 'aci318-19',
  vietnam: 'tcvn5574-2018',
  indonesia: 'sni2847-2019',
};
const FROM_PROJECT: Record<string, SheetCode> = { aci318: 'aci318-19', ec2: 'en1992-1-1', 'ec2-uk': 'bs-en1992-1-1' };

export interface ConcreteCodeData { own?: string; foreign?: string; roles?: Partial<ProjectRegulations> | null }

/**
 * The project's own choice, else the concrete code it designs to, else the one an engineer bound to its regulations,
 * else the code of the country its steel names, else the one of its load codes, else CIRSOC 201. A concrete role left
 * at its default (revision 0) does not outvote the loads chosen after it.
 */
export function concreteCodeInForce(d: ConcreteCodeData): { code: SheetCode; from: 'own' | 'foreign' | 'role' | 'home' | 'loads' | 'default'; /** The code the regulations state without anyone having chosen it, where the loads put another in force. */ unsettled?: SheetCode } {
  if (d.own && Object.hasOwn(SHEET_CODES, d.own)) return { code: d.own as SheetCode, from: 'own' };
  if (d.foreign && Object.hasOwn(FROM_PROJECT, d.foreign)) return { code: FROM_PROJECT[d.foreign]!, from: 'foreign' };
  const bound = d.roles?.concrete, role = sheetCodeOfOption(bound?.adapterId);
  if (role && ((bound?.appliedAtRevision ?? 0) > 0 || designOnlyHome(bound?.adapterId))) return { code: role, from: 'role' };
  const home = bound?.adapterId ? undefined : designOnlyHome(d.roles?.steel?.adapterId)?.options.map(sheetCodeOfOption).find((c) => c);
  if (home) return { code: home, from: 'home' };
  const loads = codeOfLoads(d.roles);
  return role && role !== loads.code ? { ...loads, unsettled: role } : loads;
}

/** The concrete code the project's load codes go with. */
export function codeOfLoads(roles: ConcreteCodeData['roles']): { code: SheetCode; from: 'loads' | 'default' } {
  const family = roles?.basis ? loadFamilyOfRegulations(roles as ProjectRegulations) : null;
  return family ? { code: FROM_LOAD_FAMILY[family], from: 'loads' } : { code: 'cirsoc201-2025', from: 'default' };
}
