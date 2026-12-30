/**
 * What left the reinforcement sheets: each drawing set, workbook, schedule and BVBS file, recorded
 * with the project (`exportRecordStore`, kept by save and never by undo) and stamped with the model
 * and design data it was drawn from, so that a file issued before the model changed says so.
 */
import { exportRecordStore } from './export-record.svelte';
import { sheetsStateFingerprint, wholeStateFingerprint } from './rc-sheets-state';
import { sheetsStale } from './rc-sheets-view.svelte';
import { RC_RETOUCH_NOT_APPLICABLE } from '../flow/rc-selection';
import { EXPORT_CANNOT_ASSERT, type ExportKind, type ExportRecord } from '../flow/rc-export-record';

export const SHEETS_SERIES = 'rc-sheets';

export type SheetsExportKind = Extract<ExportKind, 'rcPlans' | 'rcWorkbook' | 'rcScheduleCsv' | 'bvbs'>;

/** `from`: the state the file was drawn from, when drawing it took time. */
export function recordSheetsExport(kind: SheetsExportKind, filename: string, scope: string, at = new Date().toISOString(), from = sheetsStateFingerprint()): ExportRecord | null {
  return exportRecordStore.record(SHEETS_SERIES, {
    kind, revision: 0, at, filename, error: null, elements: [], retouched: RC_RETOUCH_NOT_APPLICABLE,
    limitations: EXPORT_CANNOT_ASSERT, state: 'ready', fingerprint: from, staleSheets: from === sheetsStateFingerprint() && sheetsStale(), scope,
  });
}

export interface SheetsExport extends ExportRecord {
  /** Drawn from the model and design data as they are now, from sheets that were up to date. */
  current: boolean;
}

/** The sheets' exports, newest first (reactive). */
export function sheetsExports(): SheetsExport[] {
  const records = exportRecordStore.exports.filter((r) => r.seriesId === SHEETS_SERIES);
  if (!records.length) return [];
  const now = sheetsStateFingerprint();
  let whole: string | undefined;
  const ofNow = (f: string | undefined) => f === now || f === (whole ??= wholeStateFingerprint());
  return records.map((r) => ({ ...r, current: !r.staleSheets && ofNow(r.fingerprint) })).reverse();
}
