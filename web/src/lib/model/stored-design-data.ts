import { retainedSheetOptions } from './retained-sheet-options';
import { readSheetOptions } from './sheet-option-reader';
import { unifiedPlates } from '../features';
import { DESIGN_KINDS, LEGACY_DEFAULT_COVERS, migrateDesignData, TABLE_DEFAULT_COVERS, tableCovers, usesMeshBarLists, type StoredDesignData } from './design-data';

const sheetAssumptionKeys = ['minTieSpacingMm', 'maxAggregateMm', 'presumedBearingKPa', 'presumedPile', 'foundingElevation'] as const;
export type ArchivedSheetAssumptions = Partial<Record<(typeof sheetAssumptionKeys)[number], unknown>>;

const STATED_BY_DEFAULT = ['stirrupDiaMm', 'wallBarDiaMm', 'rebarGrade', 'rebarFy', 'longDiametersMm', 'stirrupDiametersMm', 'slabDiametersMm', 'wallDiametersMm', 'minTieSpacingMm', 'maxAggregateMm', 'presumedBearingKPa'] as const;

export function migrateStoredDesignData(raw: unknown): StoredDesignData | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const e = raw as Record<string, unknown>;
  const full = migrateDesignData(raw);
  const out: Record<string, unknown> = { version: 1 };
  for (const [k, v] of Object.entries(full)) {
    if (k === 'version' || k === 'covers' || k === 'exposure') continue;
    if (unifiedPlates() && (k === 'stirrupDiaMm' || k === 'wallBarDiaMm') && e[k] !== v) continue;
    if ((STATED_BY_DEFAULT as readonly string[]).includes(k) && !(k in e)) continue;
    out[k] = v;
  }
  for (const k of ['covers', 'exposure'] as const) {
    const own = e[k] && typeof e[k] === 'object' ? e[k] as Record<string, unknown> : {};
    const kinds = DESIGN_KINDS.filter((kind) => kind in own && full[k][kind] === own[kind]);
    if (kinds.length) out[k] = Object.fromEntries(kinds.map((kind) => [kind, full[k][kind]]));
  }
  if (!usesMeshBarLists()) {
    for (const key of ['slabDiametersMm', 'wallDiametersMm'] as const) if (Object.hasOwn(e, key)) out[key] = e[key];
  }
  if (!readSheetOptions) {
    for (const key of sheetAssumptionKeys) {
      if (Object.hasOwn(e, key)) out[key] = e[key];
    }
    if (e.rcSheets && typeof e.rcSheets === 'object' && !Array.isArray(e.rcSheets)) out.rcSheets = { ...e.rcSheets };
    const options = retainedSheetOptions(e.designOptions, e.rcSheets);
    if (options) out.designOptions = options;
  }
  return out as StoredDesignData;
}

/**
 * A stored project as it was designed: the defaults it was saved under (the `coverDefaults` mark:
 * Table 20.5.1.3.1's covers; none: 25 mm) are stated for every kind it left unstated whenever this
 * build's defaults differ.
 */
export function withSavedCovers<S extends { designData?: StoredDesignData; coverDefaults?: 'table' }>(snapshot: S): S {
  const savedUnderTable = snapshot.coverDefaults === 'table';
  if (savedUnderTable === tableCovers()) return snapshot;
  const stated = migrateStoredDesignData(snapshot.designData)?.covers ?? {};
  const raw = snapshot.designData && typeof snapshot.designData === 'object' ? snapshot.designData : { version: 1 as const };
  const basis = savedUnderTable ? TABLE_DEFAULT_COVERS : LEGACY_DEFAULT_COVERS;
  return { ...snapshot, coverDefaults: 'table', designData: { ...raw, covers: { ...basis, ...stated } } };
}
