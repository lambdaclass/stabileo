import { i18n, inSentence, t, tp, tpn } from '../i18n';
import { modelStore } from './model.svelte';
import { unifiedPlates } from '../features';
import { rcSheetNotices } from '../rc-sheets/sheet-notices';
import { unmeshableWalls } from '../rc-sheets/wall-mesh-notice';
import { applyTableCovers, sheetCoverShortfalls } from './rc-sheets-covers';
import { seismicAdvice, setRcOption, sheetCode, wallsToMeshForSheets, type SheetRows } from './rc-sheets.svelte';
import type { SheetNotice } from './sheet-notices.svelte';

/** The concrete sheets' notices as the model and the rows stand; `rows` null while there are none. Reactive. */
export function currentRcNotices(rows: SheetRows | null): SheetNotice[] {
  void modelStore.designData;
  return rcSheetNotices({
    words: { t, tp, tpn, inSentence: (l) => inSentence(l, i18n.locale), locale: i18n.locale },
    covers: sheetCoverShortfalls(), applyCovers: () => { applyTableCovers(); },
    seismic: seismicAdvice(), chapter21: sheetCode() === 'e060-2009', setSeismic: (on) => setRcOption('seismic', on),
    left: rows?.left ?? [],
    ...(rows && rows.basis !== 'combinations' && rows.basis !== 'none' ? { basis: rows.basis } : {}),
    ...(rows && !wallsToMeshForSheets().length ? { wallsNoMesh: unmeshableWalls(rows.wall, unifiedPlates()) } : {}),
  });
}
