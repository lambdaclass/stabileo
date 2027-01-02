import { strToU8, zipSync } from 'fflate';
import { i18n, t } from '../i18n';
import { tAt } from '../i18n/store.svelte';
import { currentRevision } from '../model/project-info';
import { saveFile } from '../export/save-file';
import type { DrawingInput } from '../sheets/compose';
import { formatGeometry, type SheetFormat } from '../sheets/formats';
import { drawTable } from '../sheets/plans/table';
import { buildSheetSet, type SetSheet, type SheetSetInput } from '../sheets/sheet-set';
import { dxf2004Bytes, sheetToDxf2004 } from '../sheets/to-dxf2004';
import { sheetsToPdf } from '../sheets/to-pdf';
import { sheetToSvg } from '../sheets/to-svg';
import { architecture } from '../store/architecture';
import { designData } from '../store/design-data';
import { unitQ } from '../store/display-units.svelte';
import { modelStore } from '../store/model.svelte';
import { keptDimensions, outerDimensions } from './dimensions';
import { figure, inUnit, sayArea, sayLength } from './format';
import { LETTERS, paperStyle, toPaper, withoutHidden, type PaperOptions, notesDrawn } from './paper';
import { currentBuilding } from './project';
import { notesOn } from './revisions/notes';
import { foldText } from './works/paper';
import { steelBars } from './steel/bars';
import type { FabBar } from './steel/fab';
import { currentSteel } from './steel/current';
import { currentShop } from './steel/shop/current';
import { erectionSheets } from './steel/shop/erection';
import { singleSheets, unitSheets } from './steel/shop/sheets';
import type { ShopModel } from './steel/shop/units';
import { stairsOnPlan } from './stairs';
import { openingRows, roomRows } from './quantities';
import { CUT_HEIGHT, FACADES, facadeLine, planDrawing, sectionDrawing, type Facade } from './views';

type Tr = (key: string, params?: Record<string, string | number>) => string;
/** What a set can hold: `plan:<level>`, `section:<id>`, `facade:<side>`, `table:rooms`, `table:openings`. */
export type SheetItem = `plan:${string}` | `section:${string}` | `facade:${Facade}` | `table:${'rooms' | 'openings'}` | `steel:${'erection' | 'units' | 'singles'}`;
export interface SheetChoice { items: readonly SheetItem[]; format: SheetFormat; /** 0, the largest usual one that fits. */ scale: number; dimensions: boolean }

/** Every drawing the building has to give, with its name. */
export function sheetItems(tr: Tr): Array<{ id: SheetItem; name: string }> {
  const b = currentBuilding(), a = architecture(), stands = (id: string) => b.elements.some((e) => e.levelId === id && ['wall', 'column', 'room'].includes(e.kind));
  return [
    ...b.levels.filter((l) => stands(l.id)).map((l) => ({ id: `plan:${l.id}` as const, name: l.name })),
    ...(a.sections ?? []).map((s) => ({ id: `section:${s.id}` as const, name: `${tr('bim.kind.section')} ${s.name}-${s.name}` })),
    ...(b.elements.some((e) => e.solids.length) ? FACADES.map((f) => ({ id: `facade:${f}` as const, name: tr(`bim.facade.${f}`) })) : []),
    ...(roomRows(b).length ? [{ id: 'table:rooms' as const, name: tr('bim.table.rooms') }] : []), ...(openingRows(b).length ? [{ id: 'table:openings' as const, name: tr('bim.table.openings') }] : []),
    ...(steelBars().bars.length ? [{ id: 'steel:erection' as const, name: tr('bim.shop.erectionSheets') }, { id: 'steel:units' as const, name: tr('bim.shop.unitSheets') }, { id: 'steel:singles' as const, name: tr('bim.shop.singleSheets') }] : []),
  ];
}

const USUAL = [20, 50, 75, 100, 200, 250, 500];
const FROM = 50;
export const SCALES = USUAL;

/** The drawing at the scale asked, or at the largest of the usual ones, from 1:50, that lets it stand on the format. */
function fitted(make: (scale: number) => DrawingInput, c: SheetChoice): DrawingInput {
  if (c.scale) return make(c.scale);
  const { drawable: d } = formatGeometry(c.format), list = USUAL.filter((s) => s >= FROM);
  let last = make(list[0]!);
  for (const s of list) { last = s === list[0] ? last : make(s); if (last.width / s <= d.x1 - d.x0 && last.height / s <= d.y1 - d.y0 - 8) break; }
  return last;
}

export function sheetDrawings(c: SheetChoice, tr: Tr): DrawingInput[] {
  const b = currentBuilding(), notes = (id: string) => notesOn(id, b), a = architecture(), names = new Map(sheetItems(tr).map((i) => [i.id, i.name])), axes = modelStore.grid?.axes ?? [];
  const say = { length: sayLength, area: sayArea, figure: (v: number) => figure(v, 'length', 2) }, unit = tr('bim.sheets.unit', { u: unitQ('length') });
  let steel: { bars: ReadonlyMap<string, FabBar>; shop: ShopModel } | undefined;
  return c.items.flatMap((id): DrawingInput[] => {
    const title = names.get(id);
    if (!title) return [];
    const [kind, ref] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)], group = tr(`bim.sheet.${kind}`);
    if (kind === 'steel') {
      if (!steel) { const m = currentSteel(); steel = { bars: m.bars, shop: currentShop(m) }; }
      const drawn = ref === 'erection' ? erectionSheets(steel.bars, steel.shop, c.format) : ref === 'units' ? unitSheets(steel.shop) : singleSheets(steel.shop);
      return drawn.map((d) => (d.scale ? { ...d, primitives: [...d.primitives, ...notesDrawn(notes(d.key), d.scale)] } : d));
    }
    const base = (scale: number): Omit<PaperOptions, 'length' | 'area'> => ({ key: id, title, group, scale, notes: notes(id) });
    if (kind === 'plan') {
      const d = planDrawing(b, ref, { types: a.openingTypes ?? [], ...stairsOnPlan(ref, CUT_HEIGHT), beams: false });
      return [fitted((scale) => toPaper(d, { ...base(scale), ...(c.dimensions ? { title: `${title}, ${unit}` } : {}), ...say, axes, sections: a.sections ?? [], dimensions: [...(c.dimensions ? outerDimensions(b, ref, (12 * scale) / 1000, (8 * scale) / 1000) : []), ...keptDimensions(a.dimensions ?? [], b, ref)] }), c)];
    }
    if (kind === 'section' || kind === 'facade') {
      const line = kind === 'section' ? a.sections!.find((s) => s.id === ref)! : facadeLine(b, ref as Facade);
      if (!line) return [];
      const d = sectionDrawing(b, line), seen = { ...d, areas: withoutHidden(d.areas) };
      return [fitted((scale) => toPaper(seen, { ...base(scale), ...say }), c)];
    }
    return [{ ...tableOf(ref as 'rooms' | 'openings', c.format, tr), key: id, title, group, paper: true }];
  });
}

function tableOf(which: 'rooms' | 'openings', format: SheetFormat, tr: Tr): Pick<DrawingInput, 'primitives' | 'width' | 'height' | 'origin'> {
  const b = currentBuilding(), levels = new Map(b.levels.map((l) => [l.id, l.name])), right = 'right' as const;
  const len = (v: number) => figure(v, 'length', 2);
  const [columns, rows] = which === 'rooms'
    ? [[{ label: tr('bim.number'), width: 27 }, { label: tr('bim.name'), width: 72 }, { label: tr('bim.level'), width: 45 }, { label: inUnit(tr('bim.area'), 'planArea'), width: 42, align: right }, { label: inUnit(tr('bim.perimeter'), 'length'), width: 42, align: right }, { label: tr('bim.finish.floor'), width: 57 }, { label: tr('bim.finish.walls'), width: 57 }, { label: tr('bim.finish.ceiling'), width: 57 }],
      roomRows(b).map((r) => [r.number, r.name, levels.get(r.levelId) ?? '', figure(r.area, 'planArea', 2), len(r.perimeter), r.finishes.floor ?? '', r.finishes.walls ?? '', r.finishes.ceiling ?? ''])]
    : [[{ label: tr('bim.typeLabel'), width: 45 }, { label: tr('bim.kindLabel'), width: 42 }, { label: inUnit(tr('bim.width'), 'length'), width: 39, align: right }, { label: inUnit(tr('bim.height'), 'length'), width: 39, align: right }, { label: inUnit(tr('bim.sill'), 'length'), width: 45, align: right }, { label: tr('bim.count'), width: 33, align: right }],
      openingRows(b).map((r) => [r.type, tr(`bim.kind.${r.kind}`), len(r.width), len(r.height), len(r.sill), String(r.count)])];
  const g = formatGeometry(format).drawable, k = Math.min(1, (g.x1 - g.x0) / columns.reduce((s, c) => s + c.width, 0)), fitted = columns.map((c) => ({ ...c, width: c.width * k }));
  const fold = (s: string, j: number) => foldText(s, fitted[j]!.width - 3, LETTERS.text), heads = fitted.map((c, j) => fold(c.label, j)), cells = rows.map((r) => r.map(fold)), high = (r: string[][]) => Math.max(...r.map((c) => c.length)) * LETTERS.text * 1.4 + 2.6;
  const table = drawTable({ columns: fitted.map((c, j) => ({ ...c, label: heads[j]!.join('\n') })), rows: cells.map((r) => r.map((c) => c.join('\n'))), textHeight: LETTERS.text, headerHeight: high(heads), rowHeight: Math.max(7.5, ...cells.map(high)) });
  return { primitives: table.primitives, width: table.width, height: table.height, origin: { x: 0, y: 0 } };
}

/** The set on paper, with the project's own title block. */
export function buildingSheets(c: SheetChoice, tr: Tr, kept: Pick<SheetSetInput, 'numberOf' | 'revisions'> & { drawings?: DrawingInput[] } = {}): SetSheet[] {
  const info = modelStore.model.projectInfo, block = modelStore.model.detailing?.titleBlock ?? {}, rev = currentRevision(info), office = designData().sheets?.titleBlock;
  const project = info?.job || block.project || modelStore.model.name || t('tabBar.newStructure');
  return buildSheetSet({
    drawings: kept.drawings ?? sheetDrawings(c, tr), ...(kept.numberOf ? { numberOf: kept.numberOf } : {}), ...(kept.revisions ? { revisions: kept.revisions } : {}), settings: { format: c.format, prefix: 'A-', start: 1 },
    project: { ...(block.office ? { office: block.office } : {}), project, ...(info?.client ? { client: info.client } : {}), ...(info?.jobNumber ? { jobNumber: info.jobNumber } : {}), ...(info?.site ? { site: info.site } : {}), ...(info?.designer ? { designer: info.designer.name } : {}), ...(info?.checker ? { checker: info.checker.name } : {}), ...(info?.approver ? { approver: info.approver.name } : {}) },
    ...(rev ? { projectRevision: { code: rev.code, ...(rev.date ? { date: rev.date } : {}), ...(rev.note ? { note: rev.note } : {}) } } : {}),
    label: (k) => tAt(k, i18n.locale),
    ...(office ? { titleBlock: { ...office, values: { obra: project, ...(info?.jobNumber ? { expediente: info.jobNumber } : {}), ...(info?.site ? { ubicacion: info.site } : {}), ...(info?.client ? { propietario: info.client } : {}), ...(info?.designer ? { profesional: info.designer.name } : {}), ...(rev?.date ? { fecha: rev.date } : {}), ...office.values } } } : {}),
  });
}

export const sheetPicture = (s: SetSheet): string => sheetToSvg(s.width, s.height, s.primitives, paperStyle);
export const sheetsPdfBytes = (sheets: readonly SetSheet[], title: string): Uint8Array => sheetsToPdf(sheets, title, paperStyle);
export const sheetsDxfZip = (sheets: readonly SetSheet[]): Uint8Array => zipSync(Object.fromEntries(sheets.map((s) => [`${s.number}.dxf`, dxf2004Bytes(sheetToDxf2004(s, paperStyle))])));
export const sheetsSvgZip = (sheets: readonly SetSheet[]): Uint8Array => zipSync(Object.fromEntries(sheets.map((s) => [`${s.number}.svg`, strToU8(sheetPicture(s))])));

export function saveSheets(name: string, sheets: readonly SetSheet[], format: 'pdf' | 'dxf'): void {
  const bytes = format === 'pdf' ? sheetsPdfBytes(sheets, name) : sheetsDxfZip(sheets);
  saveFile(format === 'pdf' ? `${name}.pdf` : `${name}-dxf.zip`, () => new Blob([bytes as BlobPart], { type: format === 'pdf' ? 'application/pdf' : 'application/zip' }));
}
