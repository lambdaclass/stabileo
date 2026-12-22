import { modelStore, uiStore } from '../store';
import { loadFixture } from '../templates/load-fixture';
import { downloadBlob } from '../store/file';
import { exchangeFromModel } from './from-model';
import { toJSONModel } from './to-json-model';
import { Findings, countsOf, type ExchangeReport } from './report';
import { checkExchange, repairExchange } from './exchange-check';
import type { ExchangeModel } from './exchange';
import type { InteropFormat } from './formats';

/** A file a reader accepts is a model, not a dump: past this the import is refused before it is read. */
export const MAX_INTEROP_BYTES = 100 * 1024 * 1024;

export interface ReadOutcome {
  mapping?: import('./rhino/read').LayerMapping;
  model: ExchangeModel;
  report: ExchangeReport;
}

export async function readInteropFile(format: InteropFormat, file: File): Promise<ReadOutcome> {
  if (!format.read) throw new Error(`${format.label} cannot be read`);
  if (file.size > MAX_INTEROP_BYTES) throw new Error('file too large');
  const bytes = new Uint8Array(await file.arrayBuffer());
  return prepareRead(await format.read({ name: file.name, bytes }));
}

export function prepareRead(input: ReadOutcome): ReadOutcome {
  const out = guarded(input);
  const { json } = toJSONModel(out.model);
  const added = json.combinations.length - out.model.combinations.filter((c) => c.factors.length).length;
  if (added > 0) out.report.findings.push({ level: 'approximated', code: 'interop.singleCaseCombinations', params: { count: added } });
  return out;
}

/**
 * Every reader's output on its way to the model: repaired into a model that installs (each repair
 * reported), then checked, a remaining problem refusing the import. No file can break it.
 */
export function guarded<T extends ReadOutcome>(out: T): T {
  const { model, repairs } = repairExchange(out.model);
  out.model = model;
  if (repairs) out.report.findings.push({ level: 'approximated', code: 'interop.repaired', params: { count: repairs } });
  for (const p of checkExchange(model).slice(0, 20)) out.report.findings.push({ level: 'blocking', code: 'interop.malformed', params: { what: p.code }, at: p.at, atKind: 'row' });
  out.report.counts = countsOf(model);
  return out;
}

/**
 * Replace the model on screen with an imported one, as one undo step: the same ceremony as the
 * spreadsheet importer (`excel-import/apply.ts`), whose batch wrapper is what lets Ctrl+Z bring
 * back the model the import replaced.
 */
export function installExchange(model: ExchangeModel): { nodes: number; elements: number } {
  const { json } = toJSONModel(model);
  const api = modelStore.fixtureApi();
  modelStore.batch(() => {
    modelStore.clear();
    modelStore.bulkMutate(() => {
      loadFixture(json, api as never);
    });
    for (const id of [...modelStore.sections.keys()]) modelStore.removeSection(id);
    for (const id of [...modelStore.materials.keys()]) modelStore.removeMaterial(id);
  });
  modelStore.refreshCanonicalSections();
  uiStore.useNative3DPresentation();
  modelStore.bumpModelVersion();
  return { nodes: modelStore.nodes.size, elements: modelStore.elements.size };
}

/** The model on screen written in a format, downloaded, and what the writer could not carry. */
export async function exportInterop(format: InteropFormat): Promise<ExchangeReport> {
  if (!format.write) throw new Error(`${format.label} cannot be written`);
  const out = exchangeFromModel(modelStore.model, { includeSelfWeight: uiStore.includeSelfWeight });
  const written = await format.write(out.model);
  const findings = new Findings();
  findings.list.push(...out.report.findings, ...written.report.findings);
  const base = (modelStore.model.name || 'stabileo').replace(/[\\/:*?"<>|]+/g, '_');
  const blob = new Blob([written.data as BlobPart], { type: written.mime });
  downloadBlob(blob, `${base}${written.extension}`);
  return { ...written.report, findings: findings.list };
}
