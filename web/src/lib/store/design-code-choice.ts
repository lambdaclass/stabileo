import { regulationsStore } from './regulations.svelte';
import { SHEET_CODES, sheetCodeOfOption, type SheetCode } from '../rc-sheets/types';
import { STEEL_SHEET_CODES, STEEL_SHEET_CODE_LIST, type SteelSheetCode } from '../steel-sheets/codes';

/**
 * The project's concrete and steel roles and the sheets' own code pickers name one code: choosing in either writes
 * both. Only what changes is written, so a choice already in place neither stamps a new regulation revision nor
 * redesigns anything.
 */
export function bindConcreteOfSheet(code: SheetCode): void {
  const option = SHEET_CODES[code].option;
  if (regulationsStore.roles.concrete.adapterId !== option) regulationsStore.requestChange('concrete', option);
}

export function bindSteelOfSheet(code: SteelSheetCode): void {
  const option = STEEL_SHEET_CODES[code].adapterId;
  if (regulationsStore.roles.steel.adapterId !== option) regulationsStore.requestChange('steel', option);
}

export const concreteSheetOf = (adapterId: string | null | undefined): SheetCode | undefined => sheetCodeOfOption(adapterId);

export const steelSheetOf = (adapterId: string | null | undefined): SteelSheetCode | undefined =>
  STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].adapterId === adapterId);

/** The sheet codes a project role choice moves; the reinforcement sheets follow only where they are built. */
export function sheetsFollowing(role: 'concrete' | 'steel' | string, adapterId: string, rcSheetsOn: boolean): { concrete?: SheetCode; steel?: SteelSheetCode } {
  if (role === 'concrete') return rcSheetsOn ? { concrete: concreteSheetOf(adapterId) } : {};
  if (role === 'steel') return { steel: steelSheetOf(adapterId) };
  return {};
}
