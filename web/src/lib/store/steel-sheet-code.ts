/** The one steel code the project is checked by: the sheets, their demands, the joints and the deflection limits all read it here. */
import { loadFamilyOf } from '../codes/families';
import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES, type SteelSheetCode } from '../steel-sheets/codes';
import { designData } from './design-data';
import { regulationsStore } from './regulations.svelte';

const FROM_FOREIGN: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', aisc360: 'aisc360-22', ec3: 'en1993-1-1', 'ec3-uk': 'en1993-1-1' };
const FROM_FAMILY: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', eurocode: 'en1993-1-1', uk: 'en1993-1-1', 'aci-aisc': 'aisc360-22', colombia: 'nsr10-f2', india: 'is800-2007', brazil: 'nbr8800-2024', peru: 'e090-2006', chile: 'nch427-2016', mexico: 'ntc-acero-2023', bangladesh: 'bnbc2020-steel', ecuador: 'nec15-steel', turkey: 'cythye-2018', indonesia: 'sni1729-2020', pakistan: 'aisc360-22', bolivia: 'aisc360-22', vietnam: 'en1993-1-1' };

/** The project's own choice, else the steel code it designs to, else the steel code of its regulations, else the family of its load codes, else CIRSOC 301. */
export function steelSheetCode(): SteelSheetCode {
  const d = designData();
  const own = d.steelSheets?.code;
  if (own && STEEL_SHEET_CODES[own]) return own;
  const bound = (regulationsStore.roles as { steel?: { adapterId?: string | null } } | undefined)?.steel?.adapterId;
  const fromRole = STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].adapterId === bound);
  return FROM_FOREIGN[d.foreignCodes?.steel ?? ''] ?? fromRole ?? FROM_FAMILY[loadFamilyOf(regulationsStore.roles as never) ?? ''] ?? 'cirsoc301-2018';
}
