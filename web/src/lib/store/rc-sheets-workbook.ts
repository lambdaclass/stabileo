import { modelStore } from './model.svelte';
import { heldWords } from './combination-gaps.svelte';
import type { SheetRows } from './rc-sheets.svelte';
import { rcSheetsWorkbook } from '../rc-sheets/workbook';
import type { WorkbookSheet } from '../export/workbook-cells';
import { sheetsSchedule } from './rc-sheets-schedule';
import { structurePlansOf } from './rc-structure-plan';
import { settingOut } from '../rc-sheets/fixed-points';
import { handSetUnverifiedRows, unverifiedRows } from './rc-sheets-verified';

export function sheetsWorkbook(rows: SheetRows, tr: (k: string) => string): WorkbookSheet[] {
  const unverified = { left: new Set(unverifiedRows(rows).map((r) => r.key)), marked: new Set(handSetUnverifiedRows(rows).map((r) => r.key)) };
  return rcSheetsWorkbook(rows, heldWords(tr), sheetsSchedule(rows), settingOut(structurePlansOf(rows), rows.levels ?? [], modelStore.grid?.axes ?? []), unverified);
}
