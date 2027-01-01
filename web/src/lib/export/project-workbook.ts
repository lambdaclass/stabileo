/**
 * The project workbook: a cover, the conventions, the model and every result, one sheet each.
 *
 * Pure: the store part (`store/project-workbook.ts`) gathers the model and the results and
 * writes the file. Sheet names and column keys are English and fixed, as the importer's are
 * (`excel-import/schema.ts`), because they are a format; the cover's and the conventions' text is
 * in the reader's language.
 */
import { exportWarnings } from './containment';
import type { SolverInput3D } from '../engine/types-3d';
import type { ProjectInfo } from '../model/project-info';
import { currentRevision } from '../model/project-info';
import { modelSheets, type WorkbookModel } from './workbook-model';
import { resultSheetParts, type ResultSheetsInput } from './workbook-results';
import { materialize, safeText, type WorkbookPart, type WorkbookSheet } from './workbook-cells';
import { globalAxes } from '../features';
import type { AxesChoice } from '../axes/frame';
import { axesStatement } from '../axes/statement';
import { workbookFrame } from './workbook-frame';
import { caseNamesIn } from '../axes/names-in';
import { partInUnits } from './table-units';
import { unitLabel, type UnitSystem } from '../utils/units';

export interface ProjectWorkbookInput {
  model: WorkbookModel;
  /** The input the engine was given, for the properties and restraints as solved. */
  solved: SolverInput3D | null;
  projectName: string;
  projectInfo?: ProjectInfo | null;
  /** When it was written (ISO 8601) and from which build. */
  meta: { exported: string; commit: string; provenance?: ReadonlyArray<readonly [string, string]> };
  results: ResultSheetsInput;
  /** Translation, for the cover's and the conventions' text. */
  tr: (key: string) => string;
  /**
   * The model's sheets and the results', each included unless false; `sheets`, when given, keeps
   * only the sheets it names (the cover and the conventions always go).
   */
  include?: { model?: boolean; results?: boolean; sheets?: ReadonlySet<string> };
  /** Further sheets, appended as they are (a report's verification, its story drift). */
  extra?: readonly WorkbookSheet[];
  /** The units its numbers go out in, each named in its own header; SI unless said. */
  units?: UnitSystem;
  /** The user's axes: global coordinates, loads, supports and results are written in them, and an Axes sheet says which. */
  axes?: AxesChoice | null;
}

function coverSheet(input: ProjectWorkbookInput, axes: AxesChoice | null | undefined): WorkbookSheet {
  const user = workbookFrame(axes);
  const { tr } = input;
  const info = input.projectInfo ?? {};
  const rev = currentRevision(info);
  const combos = input.results.sources.filter((s) => s.kind === 'combination' || s.kind === 'magnitude').length + (input.results.unstable?.length ?? 0);
  const rows: WorkbookSheet['rows'] = [['field', 'value']];
  const add = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== '') rows.push([tr(`wb.cover.${key}`), typeof value === 'string' ? safeText(value) : value]);
  };
  add('project', input.projectName);
  add('client', info.client);
  add('job', info.job);
  add('jobNumber', info.jobNumber);
  add('site', info.site);
  add('revision', rev ? `${rev.code} (${rev.date})` : undefined);
  add('designer', info.designer?.name);
  add('checker', info.checker?.name);
  add('approver', info.approver?.name);
  add('exported', input.meta.exported);
  add('build', input.meta.commit);
  const us = input.units ?? 'SI';
  add('units', us === 'SI' ? 'm, kN, kN·m, MPa, rad, °C' : [...(['length', 'force', 'moment', 'stress', 'rotation', 'temperature'] as const)].map((q) => unitLabel(q, us)).join(', '));
  add('stations', input.results.stations === 'critical' ? tr('wb.cover.stationsCritical') : tr('wb.cover.stationsEqual').replace('{n}', String(input.results.stations)));
  add('cases', input.model.loadCases.length);
  add('combinations', combos);
  const caseNames = user && caseNamesIn(user, input.model.loadCases);
  for (const c of input.model.loadCases) rows.push([`${tr('wb.cover.case')} ${c.id}`, safeText(`${caseNames?.get(c.id) ?? c.name} (${c.type})`)]);
  const refs = (input.model.massSource?.weights ?? []).filter((w) => w.region.kind === 'zone' || w.region.kind === 'group').length;
  if (refs > 0) add('massRefs', tr('wb.cover.massRefsValue').replace('{n}', String(refs)));
  // Which build produced the results from which model and settings (`provenance/result-provenance.ts`).
  for (const [k, v] of input.meta.provenance ?? []) rows.push([safeText(k), safeText(v)]);
  return { name: 'Cover', rows };
}

/** The conventions, one statement per row. Keys `wb.conv.*`, in the order a reader needs them. */
const CONVENTIONS = [
  'axes', 'localAxes', 'sources', 'selfWeight', 'units', 'displacements', 'reactions', 'memberForces', 'stations', 'deflections',
  'stresses', 'shells', 'shellFaces', 'shellNodes', 'envelope', 'maxima', 'statics', 'secondOrder', 'oneWay', 'cables', 'model', 'specifications', 'text', 'precision',
] as const;

function conventionsSheet(tr: (key: string) => string, axes?: AxesChoice | null, us: UnitSystem = 'SI'): WorkbookSheet {
  const user = workbookFrame(axes);
  const text = (k: string) => (k === 'axes' && user ? axesStatement(tr, user.choice) : us !== 'SI' && k === 'units' ? tr('wb.conv.unitsChosen') : tr(`wb.conv.${globalAxes() && k === 'selfWeight' ? 'selfWeightImport' : k}`));
  return { name: 'Conventions', rows: [['topic', 'convention'], ...CONVENTIONS.map((k) => [k, safeText(text(k))])] };
}

/** Every sheet of the workbook, in order, the large result sheets streamed (`StreamedSheet`). */
export function projectWorkbookParts(input: ProjectWorkbookInput): WorkbookPart[] {
  const warnings = input.include?.results === false ? [] : exportWarnings(input.results.sources.map(s => s.results));
  const axes = input.axes === undefined ? input.results.axes : input.axes;
  const only = input.include?.sheets, us = input.units ?? 'SI';
  const shown = (parts: WorkbookPart[]) => parts.map((p) => partInUnits(p, us));
  const want = (name: string) => !only || only.has(name);
  return [
    coverSheet(input, axes), conventionsSheet(input.tr, axes, us),
    ...(warnings.length ? [{ name: 'Warnings', rows: warnings.map(message => [safeText(message)]) }] : []),
    ...(input.include?.model === false ? [] : shown(modelSheets(input.model, input.solved, want, axes))),
    ...(input.include?.results === false ? [] : shown(resultSheetParts({ ...input.results, axes }, want))),
    ...(input.extra ?? []).filter((s) => want(s.name)),
  ];
}

/** Every sheet of the workbook, in order, with all its rows. */
export function projectWorkbookSheets(input: ProjectWorkbookInput): WorkbookSheet[] {
  return projectWorkbookParts(input).map(materialize);
}
