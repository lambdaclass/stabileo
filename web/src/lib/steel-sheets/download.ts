import { modelStore } from '../store/model.svelte';
import { cutSettings, orderRounding, steelSheets } from '../store/steel-sheets.svelte';
import { fatigueRows, fatigueSettings } from '../store/fatigue-check';
import { floorVibration } from '../store/floor-vibration';
import { usesNbrStability } from '../store/steel-demand-basis';
import { fatigueTable } from './fatigue-table';
import { vibrationTable } from './vibration-table';
import { cutList } from './cut-list';
import { cutPiecesOf, steelSheetsWorkbook } from './export';
import { codeValidated } from './maturity';
import { heldSheets, heldWords } from '../store/combination-gaps.svelte';

/** The sheet in force as one workbook; false when there is no current sheet or the file was not written. */
export async function downloadSteelWorkbook(t: (k: string) => string): Promise<boolean> {
  const sheet = steelSheets.sheet;
  if (!sheet || steelSheets.outOfDate || steelSheets.busy) return false;
  const { exportToExcel } = await import('../export/excel');
  const settings = cutSettings();
  const list = cutList(cutPiecesOf(sheet.pieces, t), settings);
  const validated = codeValidated(sheet.code);
  const said = heldWords(t);
  const state = (v: string) => said(v === 'ok' && !validated ? 'steelSheet.verdict.provisional' : `steelSheet.verdict.${v}`);
  const name = (modelStore.model.name || 'stabileo').replace(/[^\w.-]+/g, '-');
  return exportToExcel({
    filename: `${name}-${t('steelSheet.fileName')}.xlsx`, onlyExtras: true, provenance: false,
    extraSheets: heldSheets(steelSheetsWorkbook(sheet.pieces, steelSheets.proposals, list, { ...settings, round: orderRounding() }, t, state, ...(usesNbrStability() ? [vibrationTable(floorVibration(sheet.pieces), t, state), fatigueTable(fatigueRows(sheet.pieces), fatigueSettings().cycles, t, state)] as const : []))),
  });
}
