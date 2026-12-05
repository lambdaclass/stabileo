import { withIfcGrid } from '../ifc/ifc-grid';
import type { MemoriaElement } from '../report/memoria/types';
import { rowBars, sheetsMemoriaElements } from '../rc-sheets-readers/memoria';
import { sheetsForDocuments } from './rc-sheets-reinforcement';
import { columnFixedPoints, sheetRowElements, sheetsIfcBars } from './rc-sheets-ifc';
import { rowsCode, sheetsSchedule } from './rc-sheets-schedule';
import { incompleteRows, unverifiedRows } from './rc-sheets-verified';

const IFC_BARS: Record<string, string> = {
  'rcSheets.col.bottom': 'bottom', 'rcSheets.col.top': 'top', 'rcSheets.col.stirrups': 'stirrups', 'rcSheets.col.bars': 'bars', 'rcSheets.col.ties': 'ties',
  'rcSheets.planFig.kind.span': 'span', 'memo.rc.supportTop': 'top at supports', 'rcSheets.line.kind.span': 'span bottom extras', 'rcSheets.line.kind.bent': 'bent-up bars', 'rcSheets.col.torsionLong': 'longitudinal torsion bars', 'rcSheets.face.bottomX': 'bottom X', 'rcSheets.face.bottomY': 'bottom Y', 'rcSheets.face.topX': 'top X', 'rcSheets.face.topY': 'top Y',
};
const barsText = (r: Parameters<typeof rowBars>[0]) => rowBars(r, k => IFC_BARS[k] ?? k).map(([k, v]) => `${IFC_BARS[k] ?? k}: ${v}`).join('; ');
function report(tr: Parameters<typeof sheetsMemoriaElements>[2], n2: (value: number) => string) {
  const sheets = sheetsForDocuments();
  if (!sheets) return null;
  return {
    elements: sheetsMemoriaElements(sheets, rowsCode(sheets), tr, n2),
    quantities: () => sheetsSchedule(sheets).byDiameter.map(row => ({ diameter: row.dia, length: row.length, mass: row.kg })),
  };
}

function ifc<T extends { fail: boolean; open: boolean }>(
  elements: readonly MemoriaElement[],
  state: Map<number, T>,
  stateOfMemo: (element: MemoriaElement) => T,
) {
  const sheets = sheetsForDocuments();
  if (!sheets) return null;
  const sheetEls = new Map(elements.filter((e) => e.id.startsWith('rc-')).map((e) => [e.id.slice(3), e]));
  const sheetOf = new Map<number, { row: string; bars: string }>();
  const notBuiltKeys = new Set(unverifiedRows(sheets).map((r) => r.key));
  const sharedWith = new Map(incompleteRows(sheets).map((r) => [r.key, r.with]));
  const builtText = (r: Parameters<typeof rowBars>[0] & { key: string }) => (notBuiltKeys.has(r.key) ? 'not verified, not built' : `${barsText(r)}${sharedWith.has(r.key) ? ` (incomplete: shares bars with ${sharedWith.get(r.key)!.join(', ')}, which do not verify; those bars are left out)` : ''}`);
  const rowsByKey = new Map<string, Parameters<typeof rowBars>[0]>([...sheets.beam, ...sheets.column].map((r) => [r.key, r]));
  for (const [key, ids] of sheetRowElements(sheets)) {
    const e = sheetEls.get(key), r = rowsByKey.get(key);
    if (!e || !r) continue;
    const sheet = stateOfMemo(e);
    for (const id of ids) {
      const own = state.get(id);
      state.set(id, own ? { ...own, fail: own.fail || sheet.fail, open: own.open || sheet.open } : sheet);
      sheetOf.set(id, { row: e.name, bars: builtText(r) });
    }
  }
  const sheetProps = (kind: 'slab' | 'wall', name: string): Record<string, string | number> => {
    const own = (kind === 'slab' ? sheets.slab : sheets.wall).filter((r) => r.name === name);
    const st = own.map((r) => sheetEls.get(r.key)).filter((e): e is MemoriaElement => !!e).map(stateOfMemo);
    if (!st.length) return {};
    return { Reinforcement: own.map((r) => `${r.level ? `${r.level}: ` : ''}${builtText(r)}`).join(' | '), DesignState: st.some((x) => x.fail) ? 'fails' : st.some((x) => x.open) ? 'not fully verified' : 'satisfies' };
  };
  return { members: sheetOf, surfaceProps: sheetProps, bars: () => sheetsIfcBars(sheets), mass: () => sheetsSchedule(sheets).total.kg };
}

export const sheetDocuments = { report, ifc, columnFixedPoints, withIfcGrid };
