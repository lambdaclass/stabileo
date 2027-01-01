/**
 * What the calculation report and the IFC export read of the steel sheet in force: each member's
 * rows under the sheet's code, with the working written out in the report's language, why a
 * member does not pass, and that the module is in testing while its code is not validated. Nothing while the sheet is out of date or not yet read, and then the
 * documents fall back to the project's CIRSOC verification.
 */
import type { CheckRow } from '../design-contract';
import { teAt } from '../i18n/engine-text';
import { steelSheets } from '../store/steel-sheets.svelte';
import { codeValidated } from './maturity';

export interface SheetDocumentMember { rows: CheckRow[]; notes: string[]; heldBy: string[] }

export function steelSheetDocuments(locale: string): Map<number, SheetDocumentMember> | null {
  const sheet = steelSheets.sheet;
  if (!sheet || steelSheets.outOfDate) return null;
  const out = new Map<number, SheetDocumentMember>();
  const testing = codeValidated(sheet.code) ? [] : [teAt({ key: 'rcSheets.testingNotice' }, locale)];
  for (const m of sheet.pieces.flatMap((p) => p.members)) {
    const reasons = m.reasons.map((x) => teAt(x, locale)), held = m.verdict === 'incomplete' || (m.verdict === 'skipped' && m.rows.length > 0);
    out.set(m.elementId, {
      rows: m.rows.map((r) => (r.derivationMessages?.length ? { ...r, derivation: r.derivationMessages.map((x) => teAt(x, locale)) } : r)),
      notes: held ? testing : [...testing, ...reasons],
      heldBy: held ? reasons : [],
    });
  }
  return out;
}

/**
 * The members of a sheet that is out of date, with the note the documents give each: what they show
 * of those members is not the sheet's, so the reader is told to recalculate it.
 */
export function staleSteelSheet(locale: string): { ids: ReadonlySet<number>; note: string } | null {
  const sheet = steelSheets.sheet;
  if (!sheet || !steelSheets.outOfDate) return null;
  return { ids: new Set(sheet.pieces.flatMap((p) => p.elementIds)), note: teAt({ key: 'steelSheet.report.stale' }, locale) };
}
