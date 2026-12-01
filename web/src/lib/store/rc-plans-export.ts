/**
 * The reinforcement drawings downloaded from the sheets workspace: the rows on screen drawn to
 * scale (`rc-sheets/plans`), composed onto sheets with the project's name and the author and
 * licence the person writes in, and saved as DXF and/or PDF, zipped when there are several files.
 */
import { modelStore } from './model.svelte';
import { designData } from './design-data';
import { downloadBlob } from './file';
import { rowsCode } from './rc-sheets-schedule';
import type { SheetRows } from './rc-sheets.svelte';
import { i18n } from '../i18n';
import { decimalFor, makeFmt } from '../rc-sheets/format';
import type { Tr } from '../rc-sheets/plans/draw';
import { structurePlansOf } from './rc-structure-plan';
import { recordSheetsExport } from './rc-sheets-exports';
import { planDownload, planDrawings, planFiles, planSheets, type PlanFamily, type PlanFormat, type PlanProject, type PlanScales, type PlanSelection } from '../rc-sheets/plans/sheets';
import { noArrangement } from './rc-sheets-resize';

export interface PlanExportRequest {
  selection: PlanSelection; format: PlanFormat; scales: PlanScales;
  dxf: boolean; pdf: boolean;
  author: string; licence: string;
}

const projectName = () => modelStore.model.projectInfo?.job || modelStore.model.name || 'Stabileo';
const baseName = (tr: Tr) => `${(modelStore.model.name || 'stabileo').replace(/[^\w.-]+/g, '-')}-${tr('rcSheets.plans.fileName')}`;

/** The author the title block starts from: the project's designer. */
export const defaultPlanAuthor = (): string => modelStore.model.projectInfo?.designer?.name ?? '';

const unarranged = (rows: SheetRows) => {
  const spans = (group: number) => rows.beam.filter((r) => r.demand.line?.group === group);
  const of = (family: PlanFamily, list: ReadonlyArray<{ key: string; name: string; level?: string | undefined }>, none: (i: number) => boolean) =>
    list.flatMap((r, i) => (none(i) ? [{ family, key: r.key, name: r.name, level: r.level }] : []));
  return [
    ...of('beam', rows.line, (i) => noArrangement(rows.line[i]!, spans(rows.line[i]!.group))),
    ...of('vertical', rows.column, (i) => noArrangement(rows.column[i]!)),
    ...of('vertical', rows.wall, (i) => noArrangement(rows.wall[i]!)),
    ...of('footing', rows.footing, (i) => noArrangement(rows.footing[i]!)),
    ...of('stair', rows.stair, (i) => noArrangement(rows.stair[i]!)),
  ];
};

/** The elements the selection asks for that have no possible reinforcement: they are not drawn. */
export function refusedPlans(rows: SheetRows, sel: PlanSelection): string[] {
  return unarranged(rows).filter((r) => (sel.element ? r.key === sel.element : sel.families.includes(r.family) && (!sel.levels || sel.levels.includes(r.level ?? '')))).map((r) => r.name);
}

export function buildPlanExport(rows: SheetRows, req: PlanExportRequest, tr: Tr, project: PlanProject, base: string) {
  const dd = designData();
  const refused = new Set(unarranged(rows).map((r) => r.key));
  if (refused.size) {
    const keep = <R extends { key: string }>(list: R[]) => list.filter((r) => !refused.has(r.key));
    rows = { ...rows, line: keep(rows.line), column: keep(rows.column), wall: keep(rows.wall), footing: keep(rows.footing), stair: keep(rows.stair) };
  }
  const { drawings, levels } = planDrawings({ ...rows, structure: req.selection.element ? [] : structurePlansOf(rows) }, req.selection, {
    format: req.format, scales: req.scales, code: rowsCode(rows), endZones: dd.columnEndZones === true, slabCover: dd.covers.slab,
    fmt: makeFmt(decimalFor(i18n.locale)), tr,
  });
  if (!drawings.length) return { sheets: 0, file: null };
  const sheets = planSheets(drawings, levels, req.format, project, tr);
  return { sheets: sheets.length, file: planDownload(planFiles(sheets, { dxf: req.dxf, pdf: req.pdf }, base, project.name), base) };
}

/** Downloads the drawings asked for and says how many sheets they took; 0 when there was nothing to draw. */
export function exportRcPlans(rows: SheetRows, req: PlanExportRequest, tr: Tr, date = new Date().toISOString().slice(0, 10)): number {
  const info = modelStore.model.projectInfo;
  const project: PlanProject = {
    name: projectName(), author: req.author.trim(), licence: req.licence.trim(), date,
    ...(info?.client ? { client: info.client } : {}), ...(info?.checker?.name ? { checker: info.checker.name } : {}), ...(info?.approver?.name ? { approver: info.approver.name } : {}),
  };
  const r = buildPlanExport(rows, req, tr, project, baseName(tr));
  if (!r.file) return 0;
  downloadBlob(new Blob([r.file.data as BlobPart], { type: r.file.mime }), r.file.name);
  const sel = req.selection;
  recordSheetsExport('rcPlans', r.file.name, sel.element ?? [sel.families.map((f) => tr(`rcSheets.tab.${f}`)).join(', '), ...(sel.levels ? [sel.levels.map((l) => l || '—').join(', ')] : [])].join(' · '));
  return r.sheets;
}
