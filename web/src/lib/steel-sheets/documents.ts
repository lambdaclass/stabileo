/**
 * What the calculation report and the IFC export read of the steel sheet in force: each member's
 * rows under the sheet's code, with the working written out in the report's language, and why a
 * member does not pass. Nothing while the sheet is out of date or not yet read, and then the
 * documents fall back to the project's CIRSOC verification.
 */
import type { CheckRow } from '../design-contract';
import { teAt } from '../i18n/engine-text';
import { steelSheets } from '../store/steel-sheets.svelte';

export interface SheetDocumentMember { rows: CheckRow[]; notes: string[] }

export function steelSheetDocuments(locale: string): Map<number, SheetDocumentMember> | null {
  const sheet = steelSheets.sheet;
  if (!sheet || steelSheets.outOfDate) return null;
  const out = new Map<number, SheetDocumentMember>();
  for (const m of sheet.pieces.flatMap((p) => p.members)) {
    out.set(m.elementId, {
      rows: m.rows.map((r) => (r.derivationMessages?.length ? { ...r, derivation: r.derivationMessages.map((x) => teAt(x, locale)) } : r)),
      notes: m.reasons.map((x) => teAt(x, locale)),
    });
  }
  return out;
}
