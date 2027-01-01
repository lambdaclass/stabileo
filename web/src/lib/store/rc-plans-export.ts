/**
 * The reinforcement drawings downloaded from the sheets workspace: the rows on screen drawn to
 * scale (`rc-sheets/plans`), composed onto sheets with the project's name and the author and
 * licence the person writes in, and saved as DXF and/or PDF, zipped when there are several files.
 */
import { heldWords } from './combination-gaps.svelte';
import { modelStore } from './model.svelte';
import { currentRevision } from '../model/project-info';
import { designData } from './design-data';
import { downloadBlob } from './file';
import { rowsCode } from './rc-sheets-schedule';
import { concreteOfRow, type SheetRows } from './rc-sheets.svelte';
import { i18n } from '../i18n';
import { decimalFor, makeFmt } from '../rc-sheets/format';
import type { Tr } from '../rc-sheets/plans/draw';
import { structurePlansOf } from './rc-structure-plan';
import type { StructurePlan } from '../rc-sheets/structure-plan';
import { recordSheetsExport } from './rc-sheets-exports';
import { planDownload, planDrawings, planFiles, planSheets, type PlanFormat, type PlanProject, type PlanScales, type PlanSelection } from '../rc-sheets/plans/sheets';
import { handSetUnverifiedRows, incompleteRows, unverifiedRows, verifiedRows } from './rc-sheets-verified';

export interface PlanExportRequest {
  selection: PlanSelection; format: PlanFormat; scales: PlanScales;
  dxf: boolean; pdf: boolean;
  author: string; licence: string;
}

const projectName = () => modelStore.model.projectInfo?.job || modelStore.model.name || 'Stabileo';
const baseName = (tr: Tr) => `${(modelStore.model.name || 'stabileo').replace(/[^\w.-]+/g, '-')}-${tr('rcSheets.plans.fileName')}`;

/** The author the title block starts from: the project's designer. */
export const defaultPlanAuthor = (): string => modelStore.model.projectInfo?.designer?.name ?? '';

export function refusedPlans(rows: SheetRows, sel: PlanSelection): string[] {
  return unverifiedRows(rows).filter((r) => (sel.element ? r.key === sel.element : sel.families.includes(r.family) && (!sel.levels || sel.levels.includes(r.level ?? '')))).map((r) => r.name);
}

export function incompletePlans(rows: SheetRows, sel: PlanSelection): { name: string; with: string }[] {
  return incompleteRows(rows).filter((r) => (sel.element ? r.key === sel.element : sel.families.includes('slab') && (!sel.levels || sel.levels.includes(r.level ?? '')))).map((r) => ({ name: r.name, with: r.with.join(', ') }));
}

export function planRows(rows: SheetRows, sel: PlanSelection, structure: readonly StructurePlan[] = sel.element ? [] : structurePlansOf(rows)) {
  const out = new Set(unverifiedRows(rows).map((r) => r.key));
  const unverified = handSetUnverifiedRows(rows).map((r) => r.key), marked = new Set(unverified);
  const geometryOnly = (it: StructurePlan['items'][number]) => (out.has(it.key) ? { ...it, bars: '', notVerified: true, ...(it.kind === 'column' ? { rebars: [] } : {}) } : marked.has(it.key) ? { ...it, notVerified: true } : it);
  const incomplete = incompleteRows(rows).map(({ key, name, with: w }) => ({ key, name, with: w }));
  return { ...verifiedRows(rows), axes: modelStore.grid?.axes ?? [], refusedFootings: rows.footing.filter((r) => out.has(r.key)), structure: structure.map((sp) => ({ ...sp, items: sp.items.map(geometryOnly) })), ...(unverified.length ? { unverified } : {}), ...(incomplete.length ? { incomplete } : {}) };
}

export function buildPlanExport(rows: SheetRows, req: PlanExportRequest, tr: Tr, project: PlanProject, base: string) {
  const dd = designData();
  const { drawings, levels } = planDrawings(planRows(rows, req.selection), req.selection, {
    format: req.format, scales: req.scales, code: rowsCode(rows), endZones: dd.columnEndZones === true, slabCover: dd.covers.slab,
    fmt: makeFmt(decimalFor(i18n.locale)), tr,
    data: { fy: dd.rebarFy, concreteOf: concreteOfRow, ...(dd.exposure ? { exposure: String(dd.exposure) } : {}) },
  });
  if (!drawings.length) return { sheets: 0, file: null };
  const sheets = planSheets(drawings, levels, req.format, project, heldWords(tr, tr('codeCombos.pendingLong')));
  return { sheets: sheets.length, file: planDownload(planFiles(sheets, { dxf: req.dxf, pdf: req.pdf }, base, project.name), base) };
}

/** Downloads the drawings asked for and says how many sheets they took; 0 when there was nothing to draw. */
export function exportRcPlans(rows: SheetRows, req: PlanExportRequest, tr: Tr, date = new Date().toISOString().slice(0, 10)): number {
  const info = modelStore.model.projectInfo, revision = currentRevision(info);
  const project: PlanProject = {
    name: projectName(), author: req.author.trim(), licence: req.licence.trim(), date,
    ...(info?.client ? { client: info.client } : {}), ...(info?.checker?.name ? { checker: info.checker.name } : {}),
    ...(info?.jobNumber ? { jobNumber: info.jobNumber } : {}), ...(info?.site ? { site: info.site } : {}), ...(revision ? { revision } : {}), ...(info?.approver?.name ? { approver: info.approver.name } : {}),
  };
  const r = buildPlanExport(rows, req, tr, project, baseName(tr));
  if (!r.file) return 0;
  downloadBlob(new Blob([r.file.data as BlobPart], { type: r.file.mime }), r.file.name);
  const sel = req.selection;
  recordSheetsExport('rcPlans', r.file.name, sel.element ?? [sel.families.map((f) => tr(`rcSheets.tab.${f}`)).join(', '), ...(sel.levels ? [sel.levels.map((l) => l || '—').join(', ')] : [])].join(' · '));
  return r.sheets;
}
