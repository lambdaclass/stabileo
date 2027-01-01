/** The steel code a project's data puts in force, and which of them says so: what the app checks by and what a saved project is told changed read it from here. */
import { loadFamilyOf } from '../codes/families';
import { designOnlyHome } from '../codes/jurisdictions';
import type { ProjectRegulations } from '../codes/roles';
import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES, type SteelSheetCode } from './codes';

const FROM_FOREIGN: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', aisc360: 'aisc360-22', ec3: 'en1993-1-1', 'ec3-uk': 'en1993-1-1' };
const FROM_FAMILY: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', eurocode: 'en1993-1-1', uk: 'en1993-1-1', 'aci-aisc': 'aisc360-22', colombia: 'nsr10-f2', india: 'is800-2007', brazil: 'nbr8800-2024', peru: 'e090-2006', chile: 'nch427-2016', mexico: 'ntc-acero-2023', bangladesh: 'bnbc2020-steel', ecuador: 'nec15-steel', turkey: 'cythye-2018', indonesia: 'sni1729-2020', pakistan: 'aisc360-22', bolivia: 'aisc360-22', vietnam: 'en1993-1-1' };

export interface SteelCodeData { own?: string; foreign?: string; roles?: Partial<ProjectRegulations> | null }

/** The project's own choice, else the steel code it designs to, else the steel code of its regulations, else that of the country its concrete names, else the family of its load codes, else CIRSOC 301. */
export function steelCodeInForce(d: SteelCodeData): { code: SteelSheetCode; from: 'own' | 'foreign' | 'role' | 'home' | 'loads' | 'default' } {
  if (d.own && Object.hasOwn(STEEL_SHEET_CODES, d.own)) return { code: d.own as SteelSheetCode, from: 'own' };
  if (d.foreign && Object.hasOwn(FROM_FOREIGN, d.foreign)) return { code: FROM_FOREIGN[d.foreign]!, from: 'foreign' };
  const bound = d.roles?.steel?.adapterId, role = bound ? STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].adapterId === bound) : undefined;
  if (role) return { code: role, from: 'role' };
  const options = bound ? undefined : designOnlyHome(d.roles?.concrete?.adapterId)?.options, home = options && STEEL_SHEET_CODE_LIST.find((c) => options.includes(STEEL_SHEET_CODES[c].adapterId));
  if (home) return { code: home, from: 'home' };
  const family = loadFamilyOf((d.roles ?? {}) as ProjectRegulations), code = family ? FROM_FAMILY[family] : undefined;
  return code ? { code, from: 'loads' } : { code: 'cirsoc301-2018', from: 'default' };
}
