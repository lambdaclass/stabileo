/**
 * The project workbook, from the stores to a file.
 *
 * Gathers the model, the input the engine was given, every solved case and combination, the
 * statics and the combinations with no second-order equilibrium, builds the sheets
 * (`export/project-workbook.ts`) and writes them: an xlsx while it fits (`fitsInXlsx`: the
 * 1 048 576 rows of a sheet, and a budget of cells the xlsx library writes in seconds), and
 * otherwise a zip with one CSV per sheet. A large model read at stations passes both, and
 * dropping rows to fit would publish a workbook that looks complete.
 */
import { nextTurn } from '../utils/page-turn';
import { ContainmentExportError } from '../export/containment';
import { Zip, ZipDeflate, zipSync, strToU8 } from 'fflate';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { uiStore } from './ui.svelte';
import { staticsRows } from './statics-rows';
import { unstableCombinations } from './active-results';
import { elementStationDeflections } from './service-deflection';
import { downloadBlob } from './file';
import { i18n, t, tp } from '../i18n';
import { buildSolverInput3D } from '../engine/solver-service';
import { PlateAnalysisError } from '../engine/plate-analysis-refusal';
import { sectionStressModel, type SectionStressModel } from '../engine/member-stresses';
import { toCsv } from '../engine/result-tables';
import type { StationSpec } from '../engine/station-forces';
import { exportToExcel } from '../export/excel';
import { projectWorkbookParts, type ProjectWorkbookInput } from '../export/project-workbook';
import type { WorkbookModel } from '../export/workbook-model';
import { combinationKind, type WorkbookSource } from '../export/workbook-results';
import { isStreamed, materialize, partSize, partsFitInXlsx, safeText, type WorkbookPart, type WorkbookSheet } from '../export/workbook-cells';
import { csvCell } from '../engine/result-query';
import { specificationRows } from '../pro/specification-list';
import { APP_VERSION, BUILD_COMMIT } from '../build-info';
import { designSheets, physicalForceRows } from './design-exchange';
import { prestressOutputs } from './prestressed.svelte';
import { bridgeRebarNow, rebarSheets } from './bridge-rebar.svelte';
import { prestressSheets } from '../prestressed/outputs';
import { detailingStore } from './detailing.svelte';
import { currentResultProvenance, provenanceLabels, captureProvenanceToken, provenanceForExport, assertExportCurrent, ExportChangedError, type ProvenanceToken } from './result-provenance';
import type { ResultProvenance } from '../provenance/result-provenance';
import { provenanceTextLines } from '../provenance/result-provenance';
import { axesStore } from '../axes/axes.svelte';
import { caseNameShown, combinationNameShown } from '../axes/case-names';

function workbookModel(): WorkbookModel {
  const m = modelStore.model;
  return {
    analysisMode: uiStore.analysisMode,
    nodes: modelStore.nodes, elements: modelStore.elements, supports: modelStore.supports,
    loads: modelStore.loads, materials: modelStore.materials, sections: modelStore.sections,
    quads: modelStore.quads, plates: modelStore.plates, constraints: m.constraints,
    connectors: m.connectors, analysis: modelStore.analysis, groups: m.groups,
    includeSelfWeight: uiStore.includeSelfWeight,
    loadCases: m.loadCases, combinations: modelStore.combinations,
    namedGroups: [...(m.groups?.values() ?? [])].map((g) => ({ id: g.id, name: g.name, kind: g.kind, members: g.members })),
    pointMasses: m.massSource?.points,
    massSource: m.massSource,
  } as WorkbookModel;
}

/** Which solved sets go in: the cases and the combinations by id; absent means all of them. */
export interface SourcePick { cases?: ReadonlySet<number>; combinations?: ReadonlySet<number> }

/** Every solved case and combination; the single result on screen when nothing else was solved. */
function workbookSources(pick: SourcePick = {}): WorkbookSource[] {
  const caseName = new Map(modelStore.model.loadCases.map((c) => [c.id, caseNameShown(c)]));
  const comboName = new Map(modelStore.combinations.map((c) => [c.id, combinationNameShown(c)]));
  const out: WorkbookSource[] = [
    ...[...resultsStore.perCase3D].filter(([id]) => !pick.cases || pick.cases.has(id))
      .map(([id, results]) => ({ kind: 'case' as const, id, name: caseName.get(id) ?? String(id), results })),
    // An SRSS or ABS combination under its own kind: magnitudes, not signed forces (`combinationKind`).
    ...[...resultsStore.perCombo3D].filter(([id]) => !pick.combinations || pick.combinations.has(id))
      .map(([id, results]) => ({ kind: combinationKind(results), id, name: comboName.get(id) ?? String(id), results })),
  ];
  if (out.length === 0 && !pick.cases && !pick.combinations && resultsStore.results3D) {
    out.push({ kind: 'single', id: 0, name: t('pro.statics.singleSolve'), results: resultsStore.results3D });
  }
  return out;
}

/** The workbook's sheets for the project as it stands. Exported for the tests. */
/**
 * What a caller can narrow: the model's sheets, the results', sheets of its own, which sheets by
 * name (`sheets`), which solved sets (`sources`) and the design sheets (`design`: elements,
 * checks and verdict; absent, they go in).
 */
export interface WorkbookOptions {
  model?: boolean; results?: boolean; extra?: readonly WorkbookSheet[];
  sheets?: ReadonlySet<string>; sources?: SourcePick; design?: boolean;
}

/**
 * The design sheets, stamped when they describe an earlier model.
 *
 * The memoria, the IFC, the sheets and the exchange say it on screen (`OutdatedNotice`, from
 * `detailingStore.modelStale`); a workbook leaves the app, so the stamp goes in the file: a first
 * row on each design sheet, above its header, naming why and when the file was exported.
 */
export function stampOutdatedDesign(sheets: readonly WorkbookSheet[], exported: string, stale = detailingStore.modelStale): WorkbookSheet[] {
  if (!stale) return [...sheets];
  const stamp = safeText(t('outdated.workbookStamp').replace('{time}', exported));
  return sheets.map((s) => ({ ...s, rows: [[stamp], ...s.rows] }));
}

export function currentWorkbookSheets(stations: StationSpec, opts: WorkbookOptions = {}, record?: ResultProvenance): WorkbookSheet[] {
  return currentWorkbookParts(stations, opts, record).map(materialize);
}

export function currentWorkbookParts(stations: StationSpec, opts: WorkbookOptions = {}, record?: ResultProvenance): WorkbookPart[] {
  const modelOnly = opts.results === false && opts.design === false;
  if (!modelOnly) {
    const disposition = uiStore.is3DWorkspace ? resultsStore.knownIssues3D : resultsStore.knownIssues;
    if (disposition.refused) throw new ContainmentExportError(disposition.messages.join('\n'));
  }
  const model = workbookModel();
  let solved: ProjectWorkbookInput['solved'] = null;
  try {
    if (!modelOnly || opts.model !== false) solved = buildSolverInput3D(model, false, false);
  } catch (error) {
    if (!(error instanceof PlateAnalysisError)) throw error;
    if (!modelOnly) throw new ContainmentExportError(error.message);
  }
  const exported = new Date().toISOString();
  const input: ProjectWorkbookInput = {
    model,
    solved,
    projectName: modelStore.model.name,
    projectInfo: modelStore.projectInfo,
    meta: { exported, commit: `${APP_VERSION} (${BUILD_COMMIT})`, provenance: provenanceTextLines(record ?? currentResultProvenance(), provenanceLabels()) },
    results: {
      sources: workbookSources(opts.sources),
      stations,
      statics: staticsRows(),
      unstable: unstableCombinations(),
      comboNames: new Map(modelStore.combinations.map((c) => [c.id, combinationNameShown(c)])),
      deflections: elementStationDeflections,
      shells: { nodes: modelStore.nodes, plates: modelStore.plates, quads: modelStore.quads },
      stressModel: memberStressModels(),
    },
    tr: t,
    axes: axesStore.choice,
    include: { model: opts.model, results: opts.results, sheets: opts.sheets },
    // The model's specifications, grouped by value as Specifications › List shows them; the
    // fields themselves are already in the Members, Supports and Quads sheets.
    extra: [
      ...(opts.model === false ? [] : [specificationsSheet()]),
      // The design as it stands: decisions and results per element, every check, and the forces
      // of each physical member along it.
      ...(opts.design === false ? [] : stampOutdatedDesign(designSheets(t, i18n.locale), exported)),
      ...(opts.results === false || !resultsStore.results3D ? [] : [{ name: 'Physical member forces', rows: physicalForceRows() }]),
      // Prestressed girders and the bridge: their checks along the span, losses, bearings and live load.
      ...(opts.results === false ? [] : prestressSheets(prestressOutputs(), (k, p) => (p ? tp(k, p) : t(k)))),
      ...(opts.results === false ? [] : (() => { const r = bridgeRebarNow(); return r ? rebarSheets(r.rb, r.schedule, r.ranks) : []; })()),
      ...(opts.extra ?? []),
    ],
  };
  const parts = projectWorkbookParts(input);
  if (!modelOnly) {
    const disposition = uiStore.is3DWorkspace ? resultsStore.knownIssues3D : resultsStore.knownIssues;
    const index = parts.findIndex(p => p.name === 'Warnings');
    const warnings = index < 0 ? undefined : materialize(parts[index]!);
    const messages = [...new Set([...(warnings?.rows.flat().map(String) ?? []), ...disposition.messages])];
    const sheet = { name: 'Warnings', rows: messages.map(message => [safeText(message)]) };
    if (index >= 0) parts[index] = sheet;
    else if (messages.length) parts.splice(2, 0, sheet);
  }
  return parts;
}

/** How large the workbook would be and whether it fits in an xlsx file, without producing its rows. */
export function workbookEstimate(stations: StationSpec, opts: WorkbookOptions = {}): { cells: number; xlsx: boolean } | null {
  let parts: WorkbookPart[];
  try { parts = currentWorkbookParts(stations, opts); }
  catch (error) {
    if (error instanceof ContainmentExportError) return null;
    throw error;
  }
  return { cells: parts.reduce((n, p) => n + partSize(p).cells, 0), xlsx: partsFitInXlsx(parts) };
}

/** What each member's stresses are read on, worked out once per section. */
export function memberStressModels(): (elementId: number) => SectionStressModel | null {
  const bySection = new Map<number, SectionStressModel | null>();
  return (id) => {
    const sectionId = modelStore.elements.get(id)?.sectionId;
    const s = sectionId === undefined ? undefined : modelStore.sections.get(sectionId);
    if (!s) return null;
    if (!bySection.has(s.id)) bySection.set(s.id, sectionStressModel(s));
    return bySection.get(s.id)!;
  };
}

/**
 * One CSV per part, in a zip written as the rows are produced: neither the rows nor the CSV text of
 * a sheet are held whole, only the compressed file. Hands the event loop back every few thousand
 * rows so the tab stays responsive.
 */
export async function streamWorkbookZip(parts: readonly WorkbookPart[], stillCurrent: (last: boolean) => void = () => {}): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  let failure: Error | null = null;
  const zip = new Zip((err, data) => { if (err) failure = err; else chunks.push(data); });
  let sinceYield = 0;
  for (const [i, p] of parts.entries()) {
    const file = new ZipDeflate(`${String(i + 1).padStart(2, '0')}-${p.name}.csv`, { level: 6 });
    zip.add(file);
    const header = isStreamed(p) ? p.header : p.rows[0]!;
    const body = isStreamed(p) ? p.body() : p.rows.slice(1);
    let text = header.map((c) => csvCell(c)).join(',');
    for (const row of body) {
      text += '\n' + row.map((c) => csvCell(c)).join(',');
      if (text.length > 1 << 20) { file.push(strToU8(text)); text = ''; }
      if (++sinceYield >= 20_000) { sinceYield = 0; await nextTurn(); stillCurrent(false); }
    }
    file.push(strToU8(text), true);
    if (failure) throw failure;
  }
  zip.end();
  if (failure) throw failure;
  stillCurrent(true);
  return new Blob(chunks as BlobPart[], { type: 'application/zip' });
}

function specificationsSheet(): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [['entity', 'specification', 'value', 'count', 'ids']];
  for (const r of specificationRows(modelStore.model, t)) rows.push([r.kind, safeText(r.what), safeText(r.value), r.ids.length, r.ids.join(' ')]);
  return { name: 'Specifications', rows };
}

/** One CSV per sheet, in a zip, for a workbook an xlsx file cannot hold. */
export function workbookZip(sheets: readonly WorkbookSheet[]): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  sheets.forEach((s, i) => {
    files[`${String(i + 1).padStart(2, '0')}-${s.name}.csv`] = strToU8(toCsv(s.rows[0]!.map(String), s.rows.slice(1)));
  });
  return zipSync(files, { level: 6 });
}

/**
 * The chosen sheets as CSV: a zip with one file per sheet, the cover and the conventions always
 * included, as the dialog says (`proExport.dataAlways`). One sheet of data used to come as that
 * sheet alone, without the units and the signs its numbers are in.
 */
export async function downloadProjectCsv(stations: StationSpec, opts: WorkbookOptions = {}): Promise<void> {
  const token = captureProvenanceToken();
  const record = await workbookRecord(token);
  if (!record) return;
  const safeName = modelStore.model.name.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ _-]/g, '').trim() || t('file.defaultAnalysis');
  let parts: WorkbookPart[];
  try { parts = currentWorkbookParts(stations, opts, record); }
  catch (error) {
    if (error instanceof ContainmentExportError) { uiStore.toast(error.message, 'error'); return; }
    throw error;
  }
  const data = parts.filter((s) => s.name !== 'Cover' && s.name !== 'Conventions');
  const name = data.length === 1 ? `${safeName}_${data[0]!.name}_csv.zip` : `${safeName}_csv.zip`;
  const zip = await zipUnlessChanged(parts, token);
  if (zip) downloadBlob(zip, name);
}

/** The zip, or null (said) when the project moved while its rows were being written: never a file of two states. */
async function zipUnlessChanged(parts: readonly WorkbookPart[], token: ProvenanceToken): Promise<Blob | null> {
  try {
    return await streamWorkbookZip(parts, (last) => assertExportCurrent(token, !last));
  } catch (e) {
    if (e instanceof ExportChangedError) { uiStore.toast(e.message, 'error'); return null; }
    throw e;
  }
}

/**
 * The cover's provenance, taken when the export starts and written only if nothing moved while the
 * engine hashes were computed (`provenanceForExport`); the sheets are then built in the same tick.
 * Null, said, when the project changed: nothing is exported.
 */
async function workbookRecord(token: ProvenanceToken): Promise<ResultProvenance | null> {
  try {
    return await provenanceForExport(token);
  } catch (e) {
    if (e instanceof ExportChangedError) { uiStore.toast(e.message, 'error'); return null; }
    throw e;
  }
}

/** Write the project workbook: xlsx when it fits, a zip of CSVs otherwise. */
export async function downloadProjectWorkbook(stations: StationSpec, opts: WorkbookOptions = {}): Promise<void> {
  const token = captureProvenanceToken();
  const record = await workbookRecord(token);
  if (!record) return;
  const safeName = modelStore.model.name.replace(/[^a-zA-Z0-9áéíóúñÁÉÍÓÚÑ _-]/g, '').trim() || t('file.defaultAnalysis');
  let parts: WorkbookPart[];
  try { parts = currentWorkbookParts(stations, opts, record); }
  catch (error) {
    if (error instanceof ContainmentExportError) { uiStore.toast(error.message, 'error'); return; }
    throw error;
  }
  if (partsFitInXlsx(parts)) {
    // The cover already carries the provenance, prepared above.
    await exportToExcel({ filename: `${safeName}.xlsx`, onlyExtras: true, extraSheets: parts.map(materialize), provenance: false, modelOnly: opts.results === false && opts.design === false });
    return;
  }
  const zip = await zipUnlessChanged(parts, token);
  if (!zip) return;
  downloadBlob(zip, `${safeName}.zip`);
  uiStore.toast(t('wb.zipped'), 'info');
}
