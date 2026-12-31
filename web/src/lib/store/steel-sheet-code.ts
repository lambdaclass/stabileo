/** The one steel code the project is checked by: the sheets, their demands, the joints and the deflection limits all read it here. */
import { steelCodeInForce } from '../steel-sheets/code-in-force';
import type { SteelSheetCode } from '../steel-sheets/codes';
import { designData } from './design-data';
import { regulationsStore } from './regulations.svelte';

export function steelSheetCode(): SteelSheetCode {
  const d = designData();
  return steelCodeInForce({ own: d.steelSheets?.code, foreign: d.foreignCodes?.steel, roles: regulationsStore.roles }).code;
}
