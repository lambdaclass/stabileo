import { composedUnit } from '../utils/unit-atoms';
import { yieldExceedsUltimate } from '../material/strength-limit';
import { globalAxes } from '../features';
import { catalogueGradeFamily } from '../model/grade-family';
import { isValidThermalAlpha } from '../engine/thermal-alpha';
import { readLoadData } from './load-data';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import { resolveSelfWeightScope, selfWeightFor, selfWeightScopeRefusal } from '../engine/self-weight';
const modelVector = (f: import('../axes/frame').AxesFrame, values: import('../axes/frame').Vec3) => quantityTransform(f, 'toModel').triple({ kind: 'vector', values });
const modelRotation = (f: import('../axes/frame').AxesFrame, values: import('../axes/frame').Vec3) => quantityTransform(f, 'toModel').triple({ kind: 'pseudovector', values });
import { quantityTransform } from '../axes/quantity-transform';
import { caseNameIn, caseNamesIn, combinationNameIn, followAxes } from '../axes/names-in';
/**
 * A workbook becomes a `JSONModel`, and nothing else.
 *
 * ── Why it stops there ─────────────────────────────────────────────
 *
 * `JSONModel` is the shape every bundled example already has, and
 * `loadFixture` is the one path that turns one into a live model — hinges,
 * load cases, combinations, the lot. An importer that built a snapshot by hand
 * would be a SECOND loader, and the two would agree until the day the model
 * grew a field. So this file does the part that is genuinely new — reading a
 * grid a human typed — and hands the result to the loader the examples use.
 *
 * The practical dividend is that a workbook and a fixture are the same thing
 * by the time anyone downstream sees them, so a bug can only be in the
 * reading.
 *
 * Row numbers are the ones Excel shows — header is row 1, first data row is 2
 * — because a diagnostic the reader cannot find is not a diagnostic.
 */

import type { JSONModel } from '../templates/load-fixture';
import { defaultLoadCases } from '../model/default-loads';
import { profileByName as catalogueProfile, profileToSectionFull } from '../data/steel-profiles';
import { t, tp } from '../i18n';
import { AXES_SHEET, IMPORT_SHEET_NAMES, INSTRUCTIONS_SHEET, LOAD_DATA_COLUMNS, PLANE_SPRING_ROTATION, SUPPORT_RESTRAINT_COLUMNS, coordinateColumns, headerFor, importColumns, keyFromHeader, planeSpringColumns, LOAD_TYPES, type LoadTypeName } from './schema';
import { unguardText } from '../export/workbook-cells';
import { massPresetById, type MassPresetParamValue } from '../engine/dynamics/mass-presets';
import type { MassSource, MassSourceFactor, MassWeight } from '../engine/dynamics/mass-source';
import { DEFAULT_AXES, makeFrame, relabelAxesWith, supportTypeToModel, userAxisAlong, validChoice, type AxesFrame } from '../axes/frame';

import { shouldProjectModelToXZ } from '../geometry/coordinate-system';
import { dofRestraintsOfType3D } from '../model/support-3d';
import { SUPPORT_TYPES, type SupportType } from '../model/support-types';

const DEFAULT_CASE_IDS = new Set(defaultLoadCases().map((c) => c.id));

/**
 * A catalogue profile by the name a person would write.
 *
 * Case and inner spacing are forgiven — `IPE300`, `ipe 300` and `IPE  300` are
 * one profile, and telling somebody their section does not exist because they
 * omitted a space would be a lie about the catalogue. Nothing else is
 * normalised: `IPE 300` and `IPE 330` are different sections and a reader who
 * typed the wrong one wants to hear about it. The IFC and DXF importers use the
 * same matcher, so the three agree on what a name means.
 */
function profileByName(name: string): ReturnType<typeof profileToSectionFull> | null {
  const hit = catalogueProfile(name);
  return hit ? profileToSectionFull(hit) : null;
}

/*
 * ── Units in the header are read, not decoration ───────────────────
 *
 * The template writes `x [m]`, and a reader who works in millimetres will write
 * `x [mm]` and type 6000. That header used to be split at the bracket and the
 * unit thrown away, so the portal came in six kilometres wide. The bracket is
 * now read: a unit the table below knows is converted to the one the format
 * stores, and one it does not know leaves the column out with a line in the
 * report, because reading 6000 as metres is the one outcome worse than not
 * reading it.
 *
 * Keys are normalised: lower case, no spaces, `·` for any product sign, and
 * the superscripts as digits.
 */
const UNIT_FACTORS: Record<string, Record<string, number>> = {
  'm': { m: 1, cm: 0.01, mm: 0.001, metro: 1, metros: 1, meter: 1, meters: 1, metre: 1, metres: 1 },
  'mm': { mm: 1, cm: 10, m: 1000 },
  'kn': { kn: 1, n: 0.001, mn: 1000, tf: 9.80665, kgf: 0.00980665 },
  'kn/m': { 'kn/m': 1, 'n/m': 0.001, 'n/mm': 1, 'kn/mm': 1000, 'tf/m': 9.80665, 'kgf/m': 0.00980665 },
  'kn·m': { 'kn·m': 1, knm: 1, 'n·m': 0.001, nm: 0.001, 'n·mm': 1e-6, 'kn·mm': 0.001, 'tf·m': 9.80665, tfm: 9.80665 },
  'kn·m/rad': { 'kn·m/rad': 1, 'kn·m': 1, 'knm/rad': 1, 'n·m/rad': 0.001, 'n·mm/rad': 1e-6, 'kn·mm/rad': 0.001 },
  'mpa': { mpa: 1, 'n/mm2': 1, gpa: 1000, kpa: 0.001, 'kn/m2': 0.001, pa: 1e-6, 'kgf/cm2': 0.0980665 },
  // Weight per volume. A mass density (7850 kg/m³) is the same number of kgf.
  'kn/m3': { 'kn/m3': 1, 'n/m3': 0.001, 'kgf/m3': 0.00980665, 'kg/m3': 0.00980665, 'tf/m3': 9.80665 },
  rad: { rad: 1, '°': Math.PI / 180, deg: Math.PI / 180 },
  '°': { '°': 1, deg: 1, grados: 1, grado: 1, graus: 1, grau: 1, degrees: 1, rad: 180 / Math.PI },
  // A temperature difference: a kelvin and a degree Celsius are the same step.
  '°c': { '°c': 1, c: 1, k: 1, '°f': 5 / 9 },
  't': { t: 1, kg: 0.001, 'kn·s2/m': 1 },
  't·m2': { 't·m2': 1, 'kg·m2': 0.001, 'kn·s2·m': 1 },
};

function unitKey(u: string): string {
  return u.replace(/º/g, '°').normalize('NFKC').replace(/\s+/g, '').toLowerCase()
    .replace(/(?<=[a-z°])[*.×\-](?=[a-z])/g, '·');
}

/** The unit a header states in brackets, or null when it states none. */
function unitFromHeader(header: unknown, strict: boolean): string | null {
  const suffix = strict ? /^[^[\]]+\[([^[\]]*)\]$/ : /\[([^\]]*)\]/;
  return str(header).match(suffix)?.[1]?.trim() || null;
}

/** The factor that turns `given` into `wanted`, 1 when they are the same, null when unknown. */
function unitFactor(wanted: string, given: string): number | null {
  const w = unitKey(wanted), g = unitKey(given);
  if (w === g) return 1;
  const conversions = Object.hasOwn(UNIT_FACTORS, w) ? UNIT_FACTORS[w]! : {};
  if (Object.hasOwn(conversions, g)) return conversions[g]!;
  // Any other unit of the same dimension, as a workbook exported in a project's own units states it.
  const to = composedUnit(wanted), from = composedUnit(given.trim());
  if (!to || !from || to.dim.force !== from.dim.force || to.dim.length !== from.dim.length || wanted.endsWith('/rad') !== given.trim().endsWith('/rad')) return null;
  return (to.ratio[0] * from.ratio[1]) / (to.ratio[1] * from.ratio[0]);
}

export interface RowProblem {
  sheet: string;
  /** As shown in Excel: 1 is the header. */
  row: number;
  column?: string;
  message: string;
  blocking?: true;
}

export interface ParseResult {
  model: JSONModel;
  problems: RowProblem[];
  /** Sheets present in the file that the format does not define. */
  unknownSheets: string[];
  /** How many rows each sheet contributed, for the report. */
  counts: Record<string, number>;
}

/** A sheet read into `{key: value}` rows, with its Excel row number kept. */
export interface Row {
  n: number;
  cells: Record<string, unknown>;
}

const EMPTY_MODEL = (): JSONModel => ({
  name: t('xls.importedName'),
  materials: [], sections: [], nodes: [], elements: [], supports: [],
  loads: [], plates: [], quads: [], constraints: [], loadCases: [], combinations: [],
});

/** `true` for anything a person means by "yes" in a spreadsheet. */
function truthy(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v !== 'string') return false;
  return ['si', 'sí', 'yes', 'y', 'true', 'verdadero', 'x', '1'].includes(v.trim().toLowerCase());
}

function yesNoBlank(v: unknown): boolean | null {
  if (v === undefined || v === null || v === false || v === 0) return false;
  if (v === true || v === 1) return true;
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (s === '' || NO.includes(s)) return false;
  return truthy(s) ? true : null;
}

/**
 * A number, or null — and a comma is a decimal point.
 *
 * A Spanish-locale spreadsheet exports `1,25`, and `Number('1,25')` is NaN. A
 * reader who typed a perfectly ordinary number should not be told their file
 * is malformed because of a separator their own operating system chose.
 */
function num(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/\s/g, '');
  if (s === '') return null;
  const n = Number(s.includes(',') && !s.includes('.') ? s.replace(',', '.') : s);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string {
  return v == null ? '' : String(v).trim();
}

function readSelfWeightMemberIds(text: string): number[] | { invalidMemberId: string } {
  const ids: number[] = [];
  for (const token of text.split(/\s+/)) {
    if (!/^\d+$/.test(token)) return { invalidMemberId: token };
    const id = Number(token);
    if (!Number.isSafeInteger(id)) return { invalidMemberId: token };
    ids.push(id);
  }
  return ids;
}

const MOMENT_COLUMNS = ['mx', 'my', 'mz'] as const;
const NODAL_COLUMNS = ['fx', 'fy', 'fz', ...MOMENT_COLUMNS] as const;

type WideLoadType =
  | { target: 'node' | 'member'; fields: readonly string[]; framedFields?: readonly string[] }
  | { unsupported: () => string };

const WIDE_LOAD_TYPES: Record<LoadTypeName, WideLoadType> = {
  nodal: { target: 'node', fields: NODAL_COLUMNS },
  nodal3d: { target: 'node', fields: NODAL_COLUMNS },
  distributed: { target: 'member', fields: ['qi', 'qj', 'dir'], framedFields: ['angle'] },
  distributed3d: { target: 'member', fields: ['qi', 'qj', 'qzi', 'qzj', 'dir'], framedFields: ['qxi', 'qxj'] },
  pointOnElement: { target: 'member', fields: ['p', 'a', 'dir', ...MOMENT_COLUMNS], framedFields: ['angle', 'px'] },
  thermal: { target: 'member', fields: ['dt', 'dtg'] },
  pointOnElement3d: { unsupported: () => t('xls.err.pointOnElement3d') },
  surface3d: { unsupported: () => tp('xls.err.quadLoad', { v: 'surface3d' }) },
  thermalQuad3d: { unsupported: () => tp('xls.err.quadLoad', { v: 'thermalQuad3d' }) },
};

function isRedundantReportCell(sheet: string, key: string, value: unknown, hinge: unknown): boolean {
  if (sheet === 'Members') {
    if (key === 'length') return true;
    if (['releasestartmy', 'releaseendmy', 'releasestartt', 'releaseendt'].includes(key)) return num(value) === 0;
    if (key === 'releasestartmz' || key === 'releaseendmz') return num(value) === Number(truthy(hinge));
  }
  if (sheet === 'Supports' && key === 'uplift') return num(value) === 0;
  return sheet === 'Combinations' && key === 'id';
}

function readSheet(
  aoa: unknown[][], sheet: string, problems: RowProblem[],
  { declaredAxes = false, along = 'x' }: { declaredAxes?: boolean; along?: string } = {},
): Row[] {
  if (aoa.length === 0) return [];
  const header = aoa[0] ?? [];
  const body = aoa.slice(1);
  const keys = header.map(keyFromHeader);
  const columns = new Map(importColumns(sheet, globalAxes()).map(column => [column.key.toLowerCase(), column]));
  const seen = new Set<string>();
  const start = problems.length;
  const fields = keys.flatMap((key, index) => {
    if (!key) return [];
    if (seen.has(key)) {
      problems.push({ sheet, row: 1, column: key, message: tp('xls.err.duplicateColumn', { k: key }), blocking: true });
      return [];
    }
    seen.add(key);
    const column = columns.get(key);
    if (!column) return [];
    if (column.bareHeader && str(header[index]).toLowerCase() !== key) {
      problems.push({ sheet, row: 1, column: key, message: tp('xls.err.unitSuffix', { k: key }), blocking: true });
      return [];
    }
    const strictNumber = !!column.strictNumber || (declaredAxes && !!column.unit);
    const given = unitFromHeader(header[index], !!column.strictUnit);
    if (column.strictUnit && given === null && str(header[index]).toLowerCase() !== key) {
      problems.push({
        sheet, row: 1, column: key, message: tp('xls.err.completeUnitSuffix', { k: key, h: headerFor(column) }), blocking: true,
      });
      return [];
    }
    const factor = column.unit && given ? unitFactor(column.unit, given) : 1;
    if (factor === null) {
      const blocking = strictNumber || column.strictUnit || body.some(row => str(row?.[index]) !== '');
      problems.push({
        sheet, row: 1, column: key, message: tp('xls.err.unitUnknown', { k: key, u: given!, want: column.unit! }),
        ...(blocking ? { blocking: true } : {}),
      });
      return [];
    }
    return [{ key, index, strictNumber, factor }];
  });
  if (problems.slice(start).some(problem => problem.blocking)) return [];

  const populated = aoa.some(row => row?.some(cell => str(cell) !== ''));
  if (!populated) return [];
  for (const column of columns.values()) {
    if (!column.required) continue;
    const key = sheet === 'Nodes' && column.key === 'x' ? along : column.key.toLowerCase();
    if (!seen.has(key)) {
      problems.push({ sheet, row: 1, column: key, message: tp('xls.err.missingHeader', { k: key }), blocking: true });
    }
  }
  if (problems.slice(start).some(problem => problem.blocking)) return [];

  const ignoredColumns = new Set<number>();
  const rows: Row[] = [];
  const startHinge = keys.indexOf('hingestart'), endHinge = keys.indexOf('hingeend');
  for (const [index, raw] of body.entries()) {
    if (!raw) continue;
    const row = index + 2;
    let any = false;
    for (const [c, value] of raw.entries()) {
      if (str(value) === '') continue;
      const key = keys[c];
      if (key && columns.has(key)) { any = true; continue; }
      const hinge = raw[key === 'releasestartmz' ? startHinge : endHinge];
      if (ignoredColumns.has(c) || (key && isRedundantReportCell(sheet, key, value, hinge))) continue;
      ignoredColumns.add(c);
      problems.push(key
        ? { sheet, row: 1, column: key, message: tp('xls.err.populatedColumn', { k: key }), blocking: true }
        : { sheet, row, message: tp('xls.err.unnamedColumn', { c: c + 1 }), blocking: true });
    }
    if (!any) continue;
    const cells: Record<string, unknown> = Object.create(null);
    for (const { key, index: c, strictNumber, factor } of fields) {
      const value = raw[c];
      const n = factor === 1 && !strictNumber ? null : num(value);
      const converted = n === null ? null : n * factor;
      if (str(value) !== '' && strictNumber && (converted === null || !Number.isFinite(converted))) {
        problems.push({ sheet, row, column: key, message: t('xls.err.notANumber'), blocking: true });
        continue;
      }
      cells[key] = converted ?? value;
    }
    rows.push({ n: row, cells });
  }
  if (sheet === 'LoadData') {
    const labels = new Set(header.map(cell => str(cell).toLowerCase()));
    if (header.length !== LOAD_DATA_COLUMNS.length || !LOAD_DATA_COLUMNS.every(key => labels.has(key))) {
      problems.push({ sheet, row: 1, message: t('xls.err.loadDataColumns'), blocking: true });
    }
  }
  return rows;
}

/** Pull a required number, recording the problem and returning null on failure. */
function reqNum(row: Row, key: string, sheet: string, problems: RowProblem[]): number | null {
  const v = num(row.cells[key]);
  if (v === null) {
    problems.push({ sheet, row: row.n, column: key, message: tp('xls.err.missingNumber', { k: key }) });
    return null;
  }
  return v;
}

function reqStr(row: Row, key: string, sheet: string, problems: RowProblem[]): string | null {
  const v = str(row.cells[key]);
  if (v === '') {
    problems.push({ sheet, row: row.n, column: key, message: tp('xls.err.missing', { k: key }) });
    return null;
  }
  return v;
}

/**
 * The first row each id was seen on, and a problem for any later row that repeats it.
 *
 * A repeated id used to be taken twice: the loader gives every row a new id, so two nodes
 * numbered 3 both came in, and the members that named node 3 went to whichever was mapped last.
 */
function idGuard(sheet: string, problems: RowProblem[]) {
  const first = new Map<number, number>();
  return (id: number, row: Row, message = 'xls.err.duplicateId'): boolean => {
    const seen = first.get(id);
    if (seen !== undefined) {
      problems.push({ sheet, row: row.n, message: tp(message, { id, first: seen }) });
      return false;
    }
    first.set(id, row.n);
    return true;
  };
}

const MASS_ON = ['members', 'slabs', 'floor'] as const;
const NO = ['no', 'n', 'false', 'falso', '0'];

function massRegion(v: unknown): MassWeight['region'] | 'ref' | null {
  const text = unguardText(str(v));
  if (text === '' || text.toLowerCase() === 'all') return { kind: 'all' };
  let r: unknown;
  try { r = JSON.parse(text); } catch { return null; }
  if (!r || typeof r !== 'object') return null;
  const x = r as Record<string, unknown>;
  if (x.kind === 'all') return { kind: 'all' };
  if (x.kind === 'zone' || x.kind === 'group') return 'ref';
  if (x.kind !== 'box') return null;
  const box: { kind: 'box'; x?: [number, number]; y?: [number, number]; z?: [number, number] } = { kind: 'box' };
  for (const k of ['x', 'y', 'z'] as const) {
    const pair = x[k];
    if (pair === undefined) continue;
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
    box[k] = [pair[0], pair[1]];
  }
  return box;
}

function readMassSource(rows: Row[], caseIds: ReadonlySet<number>, problems: RowProblem[]): MassSource | undefined {
  const S = 'MassSource';
  const fail = (row: Row, message: string, column?: string) => problems.push({ sheet: S, row: row.n, ...(column ? { column } : {}), message });
  let kind: 'preset' | 'custom' | null = null;
  let presetId = '';
  let sourceRow: number | null = null;
  for (const row of rows) {
    if (str(row.cells.item).toLowerCase() !== 'source') continue;
    if (sourceRow !== null) { fail(row, tp('xls.err.massSourceTwice', { first: sourceRow })); continue; }
    const k = str(row.cells.key).toLowerCase();
    if (k !== 'preset' && k !== 'custom') { fail(row, tp('xls.err.massKind', { v: str(row.cells.key) }), 'key'); sourceRow = row.n; kind = null; continue; }
    sourceRow = row.n;
    if (k === 'custom' && str(row.cells.value) !== '') fail(row, t('xls.err.massCustomValue'), 'value');
    if (k === 'preset') {
      const id = str(row.cells.value);
      if (!massPresetById(id)) { fail(row, tp('xls.err.massPreset', { v: id }), 'value'); continue; }
      presetId = id;
    }
    kind = k;
  }
  if (sourceRow !== null && kind === null) return undefined;
  const preset = kind === 'preset' ? massPresetById(presetId) : undefined;
  const params: Record<string, MassPresetParamValue> = {};
  const factors: MassSourceFactor[] = [];
  const weights: MassWeight[] = [];
  const firstCase = idGuard(S, problems);
  const paramRow = new Map<string, number>();
  for (const row of rows) {
    const item = str(row.cells.item).toLowerCase();
    if (item === 'source') continue;
    if (item === 'param') {
      if (!preset) { fail(row, t('xls.err.massParamNoPreset'), 'item'); continue; }
      const key = str(row.cells.key);
      const spec = preset.params.find((p) => p.key === key);
      if (!spec) { fail(row, tp('xls.err.massParam', { k: key }), 'key'); continue; }
      const seen = paramRow.get(key);
      if (seen !== undefined) { fail(row, tp('xls.err.massParamDuplicate', { k: key, first: seen }), 'key'); continue; }
      const raw = str(row.cells.value);
      if (spec.kind === 'enum') {
        if (!spec.options.some((o) => o.value === raw)) { fail(row, tp('xls.err.massParamValue', { k: key, v: raw }), 'value'); continue; }
        params[key] = raw;
        paramRow.set(key, row.n);
      } else {
        const yes = truthy(row.cells.value), no = NO.includes(raw.toLowerCase()) || row.cells.value === false;
        if (!yes && !no) { fail(row, tp('xls.err.massParamValue', { k: key, v: raw }), 'value'); continue; }
        params[key] = yes;
        paramRow.set(key, row.n);
      }
    } else if (item === 'factor') {
      if (kind === 'preset') { fail(row, t('xls.err.massFactorNoCustom'), 'item'); continue; }
      const caseId = reqNum(row, 'case', S, problems);
      const factor = reqNum(row, 'factor', S, problems);
      if (caseId === null || factor === null) continue;
      if (!caseIds.has(caseId)) { fail(row, tp('xls.err.caseMissing', { id: caseId }), 'case'); continue; }
      if (factor < 0) { fail(row, t('xls.err.massFactorNegative'), 'factor'); continue; }
      if (!firstCase(caseId, row, 'xls.err.massFactorDuplicate')) continue;
      factors.push({ caseId, factor });
    } else if (item === 'weight') {
      const on = MASS_ON.find((o) => o === str(row.cells.on).toLowerCase());
      if (!on) { fail(row, tp('xls.err.massOn', { v: str(row.cells.on), list: MASS_ON.join(', ') }), 'on'); continue; }
      const w = reqNum(row, 'w', S, problems);
      if (w === null) continue;
      if (w < 0) { fail(row, t('xls.err.massNegative'), 'w'); continue; }
      const region = massRegion(row.cells.region);
      if (region === 'ref') { fail(row, t('xls.err.massRegionRef'), 'region'); continue; }
      if (!region) { fail(row, tp('xls.err.massRegion', { v: str(row.cells.region) }), 'region'); continue; }
      weights.push({ on, w, region });
    } else {
      fail(row, tp('xls.err.massItem', { v: str(row.cells.item) }), 'item');
    }
  }
  if (kind === null && !factors.length && !weights.length) return undefined;
  const withW = weights.length ? { weights } : {};
  return preset ? { kind: 'preset', presetId, params, ...withW } : { kind: 'custom', factors, ...withW };
}

type ImportedSupport = JSONModel['supports'][number] & { type: SupportType };

function applySupportRestraints(
  row: Row, support: ImportedSupport, frame: AxesFrame, embeddedPlane: boolean, flatFromZ: boolean, problems: RowProblem[],
): boolean {
  const type = str(row.cells.type);
  const reject = (column: string, message: string) => problems.push({ sheet: 'Supports', row: row.n, column, message, blocking: true });
  const flags = SUPPORT_RESTRAINT_COLUMNS.map(key => {
    const column = key.toLowerCase();
    const cell = row.cells[column];
    if (str(cell) === '') return undefined;
    const flag = yesNoBlank(cell);
    if (flag === null) reject(column, t('xls.err.yesNo'));
    return flag;
  });
  if (flags.includes(null)) return false;

  if (support.type === 'custom3d' || (support.type === 'rollerZ' && !embeddedPlane)) {
    if (flatFromZ) {
      reject('type', t('xls.err.supportOutOfPlane'));
      return false;
    }
    if (!flags.every((flag): flag is boolean => typeof flag === 'boolean')) {
      reject('type', tp('xls.err.supportCompleteRestraints', { v: type }));
      return false;
    }
    const transform = quantityTransform(frame, 'toModel');
    const [tx, ty, tz] = transform.permute([flags[0]!, flags[1]!, flags[2]!]);
    const [rx, ry, rz] = transform.permute([flags[3]!, flags[4]!, flags[5]!]);
    support.dofRestraints = { tx, ty, tz, rx, ry, rz };
    return true;
  }

  if (flags.every(flag => flag === undefined)) return true;
  const { tx, ty, tz, rx, ry, rz } = dofRestraintsOfType3D(support.type, embeddedPlane);
  const transform = quantityTransform(frame);
  const expected = [...transform.permute([tx, ty, tz]), ...transform.permute([rx, ry, rz])];
  let consistent = true;
  for (const [index, flag] of flags.entries()) {
    if (flag === undefined || flag === expected[index]) continue;
    reject(SUPPORT_RESTRAINT_COLUMNS[index]!.toLowerCase(), tp('xls.err.supportRestraintConflict', { v: type }));
    consistent = false;
  }
  return consistent;
}

const SUPPORT_COMPONENTS = ['kx', 'ky', 'kz', 'krx', 'kry', 'krz', 'dx', 'dy', 'dz', 'drx', 'dry', 'drz'] as const;

function planeSupportToModel(f: AxesFrame, s: Record<string, number>, row: number, problems: RowProblem[]): boolean {
  const springs = planeSpringColumns(f);
  const h = userAxisAlong(f, 0).name.toLowerCase();
  const v = userAxisAlong(f, 2).name.toLowerCase();
  const normal = userAxisAlong(f, 1).name.toLowerCase();
  const p = quantityTransform(f, 'toModel');
  const fields = [
    ['kx', springs.kx, 1], ['ky', springs.ky, 1], ['kz', springs.kz, 1],
    ['dx', 'd' + h, p.plane({ kind: 'vector', axis: 'x', value: 1 })],
    ['dz', 'd' + v, p.plane({ kind: 'vector', axis: 'z', value: 1 })],
    ['dry', 'dr' + normal, p.plane({ kind: 'pseudovector', axis: 'rot', value: 1 })],
  ] as const;
  const present = new Set<string>(fields.map(([, source]) => source));
  const outside = SUPPORT_COMPONENTS.filter(key => !present.has(key) && (s[key] ?? 0) !== 0);
  if (outside.length) {
    for (const column of outside) {
      problems.push({ sheet: 'Supports', row, column, message: t('xls.err.supportOutOfPlane'), blocking: true });
    }
    return false;
  }
  const src = { ...s };
  for (const key of SUPPORT_COMPONENTS) delete s[key];
  for (const [target, source, sign] of fields) {
    if (src[source] !== undefined) s[target] = sign * src[source] + 0;
  }
  if (s.angle !== undefined) s.angle = p.plane({ kind: 'pseudovector', axis: 'rot', value: s.angle }) + 0;
  return true;
}

function spatialSupportToModel(f: AxesFrame, s: Record<string, number>): void {
  const permute = (keys: readonly [string, string, string]) => {
    const src = keys.map((k) => s[k]);
    if (src.every((x) => x === undefined)) return;
    const out = quantityTransform(f, 'toModel').permute(src as [number | undefined, number | undefined, number | undefined]);
    keys.forEach((key, k) => { if (out[k] === undefined) delete s[key]; else s[key] = out[k]!; });
  };
  permute(['kx', 'ky', 'kz']);
  permute(['krx', 'kry', 'krz']);
  const t = quantityTransform(f, 'toModel');
  for (const [kind, keys] of [['vector', ['dx', 'dy', 'dz']], ['pseudovector', ['drx', 'dry', 'drz']]] as const) {
    const had = t.permute([s[keys[0]] !== undefined, s[keys[1]] !== undefined, s[keys[2]] !== undefined]);
    const out = t.triple({ kind, values: [s[keys[0]] ?? 0, s[keys[1]] ?? 0, s[keys[2]] ?? 0] });
    keys.forEach((key, k) => { if (had[k]) s[key] = out[k]! + 0; else delete s[key]; });
  }
}

function rejectLoadComponents(row: Row, columns: readonly string[], message: string, problems: RowProblem[]): boolean {
  const outside = columns.filter(column => str(row.cells[column]) !== '' && num(row.cells[column]) !== 0);
  for (const column of outside) problems.push({ sheet: 'Loads', row: row.n, column, message, blocking: true });
  return outside.length > 0;
}

function readAxes(aoa: unknown[][], problems: RowProblem[]): AxesFrame | null {
  const rows = readSheet(aoa, AXES_SHEET, problems);
  if (problems.some(problem => problem.blocking)) return null;
  if (rows.length !== 1) {
    problems.push({ sheet: AXES_SHEET, row: rows[1]?.n ?? 1, message: t('xls.err.oneAxesDeclaration') });
    return null;
  }
  const row = rows[0]!;
  const c = { up: str(row.cells.up).toUpperCase(), right: str(row.cells.right).toUpperCase(), hand: str(row.cells.hand).toLowerCase() };
  if (validChoice(c as never)) return makeFrame(c as never);
  problems.push({ sheet: AXES_SHEET, row: row.n, message: tp('xls.err.missing', { k: 'up, right, hand' }) });
  return null;
}

function boxToModel(f: AxesFrame, region: MassWeight['region']): MassWeight['region'] {
  return quantityTransform(f, 'toModel').box(region);
}

/**
 * Turn the sheets of a workbook into a model.
 *
 * `sheets` is the workbook already converted to arrays-of-arrays, one entry per
 * sheet — the caller owns the xlsx module so this file stays pure and can be
 * tested without loading it.
 */
export function parseWorkbook(sheets: Record<string, unknown[][]>): ParseResult {
  return parseWorkbookSheets(Object.keys(sheets), name => sheets[name]!);
}

export function parseWorkbookSheets(
  names: readonly string[],
  read: (name: string) => unknown[][],
  check?: (name: string) => Omit<RowProblem, 'sheet' | 'blocking'> | undefined,
): ParseResult {
  const problems: RowProblem[] = [];
  const model = EMPTY_MODEL();
  const counts: Record<string, number> = {};

  const framedImport = globalAxes();
  const loadSheetNames = ['LoadData', 'SelfWeight'];
  const sheetKey = (name: string) => name.trim().toLowerCase();
  const canonical = new Map(IMPORT_SHEET_NAMES.map(name => [sheetKey(name), name]));
  const sheetIndex = new Map<string, string>();
  const unknownSheets: string[] = [];
  for (const name of names) {
    const sheet = canonical.get(sheetKey(name));
    if (!sheet || (!framedImport && [AXES_SHEET, ...loadSheetNames].includes(sheet))) {
      if (sheetKey(name) !== sheetKey(INSTRUCTIONS_SHEET)) unknownSheets.push(name);
    }
    if (!sheet) continue;
    if (sheetIndex.has(sheet)) {
      problems.push({ sheet, row: 1, message: tp('xls.err.duplicateSheet', { sheet }), blocking: true });
    } else {
      sheetIndex.set(sheet, name);
    }
  }
  if (problems.length) return { model, problems, unknownSheets, counts };
  if (check) {
    for (const [sheet, name] of sheetIndex) {
      const problem = check(name);
      if (problem) problems.push({ ...problem, sheet, blocking: true });
    }
    if (problems.length) return { model, problems, unknownSheets, counts };
  }

  const grab = (sheet: string): unknown[][] => {
    const name = sheetIndex.get(sheet);
    return name === undefined ? [] : read(name);
  };

  /*
   * ── Nodes: Z is the vertical, in 2-D and in 3-D alike ──────────────
   *
   * X is horizontal, Y is the plan depth a 3-D model needs, Z is the height.
   * That is what the viewport's axis labels say, what the results export
   * writes — `createNodesSheet` heads its 2-D column `Z (m)` — and now what the
   * template asks for. It was the one surface still asking for the height in Y,
   * because Y is where a flat model STORES it: `projectNodeToScene` renders that
   * y as scene Z and `shouldProjectModelToXZ` requires z ≈ 0 to recognise the
   * model as flat at all. The storage is not what a reader filling in a
   * spreadsheet should have to know.
   *
   * The convention is chosen for the whole Nodes sheet: when every Y is blank,
   * Z supplies the flat model's height. Any explicit Y selects native XYZ for
   * every row, with missing coordinates filled as zero. A row with neither Y
   * nor Z is invalid; a nonempty coordinate must be numeric.
   */
  const declaredAxes = sheetIndex.has(AXES_SHEET);
  const frame = declaredAxes ? readAxes(grab(AXES_SHEET), problems) : makeFrame(DEFAULT_AXES);
  if (!frame) return { model, problems, unknownSheets, counts };
  if (!framedImport) {
    if (!frame.identity) problems.push({ sheet: AXES_SHEET, row: 2, message: t('xls.err.axesDisabled') });
    for (const sheet of loadSheetNames) {
      const raw = grab(sheet);
      const dataRow = raw.findIndex((row, index) => index > 0 && row.some(cell => str(cell) !== ''));
      if (dataRow !== -1) problems.push({ sheet, row: dataRow + 1, message: tp('xls.err.loadSheetDisabled', { sheet }) });
      else readSheet(raw, sheet, problems);
    }
    if (problems.length) return { model, problems, unknownSheets, counts };
  }
  const { along, depth, height } = coordinateColumns(frame);
  const nodeRows = readSheet(grab('Nodes'), 'Nodes', problems, { along });
  if (nodeRows.length === 0 && problems.some(problem => problem.blocking)) return { model, problems, unknownSheets, counts };
  const flatFromZ = nodeRows.every((row) => str(row.cells[depth]) === '');
  const firstNode = idGuard('Nodes', problems);
  for (const row of nodeRows) {
    const id = reqNum(row, 'id', 'Nodes', problems);
    const first = reqNum(row, along, 'Nodes', problems);
    const cell = (k: string) => num(row.cells[k]);
    if (id === null || first === null) continue;
    let invalidCoordinate = false;
    for (const key of [depth, height]) {
      if (str(row.cells[key]) !== '' && num(row.cells[key]) === null) {
        problems.push({ sheet: 'Nodes', row: row.n, column: key, message: t('xls.err.notANumber') });
        invalidCoordinate = true;
      }
    }
    if (invalidCoordinate) continue;
    if (cell(depth) === null && cell(height) === null) {
      problems.push({ sheet: 'Nodes', row: row.n, column: height, message: relabelAxesWith(frame, t('xls.err.noPosition')) });
      continue;
    }
    if (!firstNode(id, row)) continue;
    const [x, y, z] = modelVector(frame, [cell('x') ?? 0, cell('y') ?? 0, cell('z') ?? 0]).map((v) => v + 0);
    // Written by `safeText`: a leading "-" went out as "−" and comes back as it was.
    const nodeName = unguardText(str(row.cells.name));
    model.nodes.push({
      id, x: x!,
      y: flatFromZ ? z! : y!,
      z: flatFromZ ? 0 : z!,
      ...(nodeName ? { name: nodeName } : {}),
    });
  }
  counts.Nodes = model.nodes.length;

  // ── Materials ────────────────────────────────────────────────────
  const firstMaterial = idGuard('Materials', problems);
  for (const row of readSheet(grab('Materials'), 'Materials', problems)) {
    const id = reqNum(row, 'id', 'Materials', problems);
    const name = reqStr(row, 'name', 'Materials', problems);
    const e = reqNum(row, 'e', 'Materials', problems);
    const nu = reqNum(row, 'nu', 'Materials', problems);
    if (id === null || name === null || e === null || nu === null) continue;
    if (!firstMaterial(id, row)) continue;
    /* Optional and concrete-only: an omitted cell means "not stated", which
       the design surface reports as an explicit assumption rather than a
       silent default — the same contract the Materials panel has. */
    const dAgg = num(row.cells.dagg);
    const margin = num(row.cells.spacingmargin);
    const alpha = num(row.cells.alpha);
    const gradeId = str(row.cells.gradeid);
    const authored = str(row.cells.userdefined).toLowerCase();
    if (alpha !== null && !isValidThermalAlpha(alpha)) {
      problems.push({ sheet: 'Materials', row: row.n, column: 'alpha', message: t('materials.workbookAlphaInvalid'), blocking: true });
      continue;
    }
    if (gradeId && !catalogueGradeFamily(gradeId)) {
      problems.push({ sheet: 'Materials', row: row.n, column: 'gradeId', message: tp('svc.engine.invalidInputField', { path: 'gradeId: ' + gradeId }), blocking: true });
      continue;
    }
    if (authored && authored !== 'true' && authored !== 'false') {
      problems.push({ sheet: 'Materials', row: row.n, column: 'userDefined', message: tp('svc.engine.invalidInputField', { path: 'userDefined' }), blocking: true });
      continue;
    }
    const fy = num(row.cells.fy) ?? undefined;
    const fu = num(row.cells.fu) ?? undefined;
    if (yieldExceedsUltimate(fy, fu)) {
      problems.push({ sheet: 'Materials', row: row.n, column: 'fy', message: t('material.custom.fyExceedsFu'), blocking: true });
      continue;
    }
    model.materials.push({
      ...(gradeId ? { gradeId } : {}),
      ...(authored ? { userDefined: authored === 'true' } : {}),
      ...(alpha !== null ? { alpha } : {}),
      id, name, e, nu,
      rho: num(row.cells.rho) ?? 0,
      fy, fu,
      ...(dAgg !== null ? { maxAggregateSizeMm: dAgg } : {}),
      ...(margin !== null ? { spacingMarginMm: margin } : {}),
    });
  }
  counts.Materials = model.materials.length;

  // ── Sections ─────────────────────────────────────────────────────
  /*
   * Geometry is enough. A reader who writes b and h for a rectangle should not
   * also have to write A and I — the arithmetic is ours to do, and asking for
   * it invites the transcription error the importer exists to avoid. Explicit
   * properties win when both are given, because a supplier's table beats our
   * idealisation of their profile.
   */
  const firstSection = idGuard('Sections', problems);
  for (const row of readSheet(grab('Sections'), 'Sections', problems)) {
    const id = reqNum(row, 'id', 'Sections', problems);
    const name = reqStr(row, 'name', 'Sections', problems);
    if (id === null || name === null) continue;
    if (!firstSection(id, row)) continue;

    let b = num(row.cells.b);
    let h = num(row.cells.h);
    let a = num(row.cells.a);
    let iz = num(row.cells.iz);
    let iy = num(row.cells.iy);
    let j = num(row.cells.j);
    let shape = str(row.cells.shape) || undefined;
    let tw: number | undefined;
    let tf: number | undefined;
    let tt: number | undefined;

    /*
     * Three ways to describe a section, in order of what the reader knows.
     *
     * A rolled profile is known by its NAME and nothing else — nobody carries
     * the inertia of an IPE 300 in their head, and making them look it up is
     * the transcription error this importer exists to remove. So the name is
     * tried against the catalogue first, and it brings the web and flange
     * thicknesses and the tabulated J with it, which no hand-entered row
     * would have supplied.
     *
     * Then geometry: b and h give a rectangle by arithmetic that is ours to do.
     *
     * Explicit properties always win, because a supplier's table beats both
     * our catalogue and our idealisation of their profile.
     */
    const fromCatalogue = profileByName(name);
    if (fromCatalogue) {
      a ??= fromCatalogue.a;
      iz ??= fromCatalogue.iz;
      iy ??= fromCatalogue.iy;
      j ??= fromCatalogue.j ?? null;
      b ??= fromCatalogue.b;
      h ??= fromCatalogue.h;
      shape ??= fromCatalogue.shape;
      tw = fromCatalogue.tw;
      tf = fromCatalogue.tf;
      tt = fromCatalogue.t;
    }

    if (a === null && b !== null && h !== null) a = b * h;
    if (iy === null && b !== null && h !== null) iy = (b * h ** 3) / 12;
    if (iz === null && b !== null && h !== null) iz = (h * b ** 3) / 12;

    if (a === null || iz === null) {
      problems.push({ sheet: 'Sections', row: row.n, message: tp('xls.err.sectionUnknown', { name }) });
      continue;
    }
    model.sections.push({
      id, name, a, iz,
      iy: iy ?? undefined, j: j ?? undefined,
      b: b ?? undefined, h: h ?? undefined,
      shape, tw, tf, t: tt,
    });
  }
  counts.Sections = model.sections.length;

  // ── Members ──────────────────────────────────────────────────────
  const nodeIds = new Set(model.nodes.map((n) => n.id));
  const matIds = new Set(model.materials.map((m) => m.id));
  const secIds = new Set(model.sections.map((s) => s.id));

  const firstMember = idGuard('Members', problems);
  for (const row of readSheet(grab('Members'), 'Members', problems)) {
    const id = reqNum(row, 'id', 'Members', problems);
    const nodeI = reqNum(row, 'nodei', 'Members', problems);
    const nodeJ = reqNum(row, 'nodej', 'Members', problems);
    const materialId = reqNum(row, 'material', 'Members', problems);
    const sectionId = reqNum(row, 'section', 'Members', problems);
    if (id === null || nodeI === null || nodeJ === null || materialId === null || sectionId === null) continue;

    /*
     * References are checked here rather than left to the loader, because at
     * this point we can still say WHICH row is wrong. Downstream the row is
     * gone and the only honest message would be "a member points at a node
     * that is not there".
     */
    const missing: string[] = [];
    if (!nodeIds.has(nodeI)) missing.push(`nodeI=${nodeI}`);
    if (!nodeIds.has(nodeJ)) missing.push(`nodeJ=${nodeJ}`);
    if (!matIds.has(materialId)) missing.push(`material=${materialId}`);
    if (!secIds.has(sectionId)) missing.push(`section=${sectionId}`);
    if (missing.length) {
      problems.push({ sheet: 'Members', row: row.n, message: tp('xls.err.missingRefs', { list: missing.join(', ') }) });
      continue;
    }

    /*
     * The type is an enum, not a default. Anything that is not "truss" used
     * to become a frame silently — and "trus" is exactly the typo a
     * spreadsheet is going to contain. A member read with the wrong stiffness
     * is the failure this file exists to catch, so the row fails instead.
     */
    const rawType = str(row.cells.type).toLowerCase();
    if (rawType !== 'frame' && rawType !== 'truss') {
      problems.push({ sheet: 'Members', row: row.n, column: 'type', message: tp('xls.err.memberType', { v: str(row.cells.type) }) });
      continue;
    }
    if (!firstMember(id, row)) continue;
    model.elements.push({
      id, type: rawType, nodeI, nodeJ, materialId, sectionId,
      hingeStart: truthy(row.cells.hingestart),
      hingeEnd: truthy(row.cells.hingeend),
      ...(num(row.cells.rollangle) !== null ? { rollAngle: num(row.cells.rollangle)! } : {}),
      ...(unguardText(str(row.cells.name)) ? { name: unguardText(str(row.cells.name)) } : {}),
    });
  }
  counts.Members = model.elements.length;

  // ── Supports ─────────────────────────────────────────────────────
  const supports: { row: Row; support: ImportedSupport }[] = [];
  // One support per node: a second row for the same node used to add a second support there.
  const firstSupport = idGuard('Supports', problems);
  for (const row of readSheet(grab('Supports'), 'Supports', problems, { declaredAxes })) {
    const nodeId = reqNum(row, 'node', 'Supports', problems);
    const type = reqStr(row, 'type', 'Supports', problems);
    if (nodeId === null || type === null) continue;
    if (!nodeIds.has(nodeId)) {
      problems.push({ sheet: 'Supports', row: row.n, message: tp('xls.err.nodeMissing', { id: nodeId }) });
      continue;
    }
    const canonical = SUPPORT_TYPES.find((s) => s.toLowerCase() === type.toLowerCase());
    if (!canonical) {
      problems.push({
        sheet: 'Supports', row: row.n, column: 'type',
        message: tp('xls.err.supportType', { v: type, list: SUPPORT_TYPES.join(', ') }),
      });
      continue;
    }
    if (!firstSupport(nodeId, row, 'xls.err.supportDuplicate')) continue;
    /*
     * Only the springs and displacements the reader actually filled in. A
     * blank cell means "not applicable", and writing zeros for the rest
     * would turn every pinned support into one restrained by zero-stiffness
     * springs — the solver would take that literally.
     *
     * These ride ALONGSIDE the validated type rather than instead of it:
     * the type says which degrees of freedom are held, the springs say how
     * softly. Dropping the validation to make room for them is how a typo
     * in `type` would have reached the solver as a silent free node.
     */
    const extra: Record<string, number> = {};
    for (const k of ['angle', ...SUPPORT_COMPONENTS]) {
      const v = num(row.cells[k.toLowerCase()]);
      if (v !== null) extra[k] = v;
    }
    const rotation = num(row.cells[PLANE_SPRING_ROTATION.key]);
    if (rotation !== null) {
      const column = PLANE_SPRING_ROTATION.key;
      if (declaredAxes || canonical !== 'spring' || extra.kz !== undefined) {
        problems.push({ sheet: 'Supports', row: row.n, column, message: t('xls.err.planeSpringRotation'), blocking: true });
        continue;
      }
      extra.kz = rotation;
    }
    if (declaredAxes && flatFromZ && !planeSupportToModel(frame, extra, row.n, problems)) continue;
    if (!flatFromZ && !frame.identity) spatialSupportToModel(frame, extra);
    const typeInModel = supportTypeToModel(frame, canonical) as SupportType;
    supports.push({ row, support: { id: supports.length + 1, nodeId, type: typeInModel, ...extra } });
  }

  // ── Load cases ───────────────────────────────────────────────────
  const firstCase = idGuard('LoadCases', problems), keptCaseNames = new Map<number, string>();
  for (const row of readSheet(grab('LoadCases'), 'LoadCases', problems)) {
    const id = reqNum(row, 'id', 'LoadCases', problems);
    const name = reqStr(row, 'name', 'LoadCases', problems);
    if (id === null || name === null) continue;
    if (!firstCase(id, row)) continue;
    const alternatives = unguardText(str(row.cells.alternatives));
    model.loadCases.push({ id, name, type: str(row.cells.type) || 'D', ...(alternatives ? { alternatives } : {}) });
    const kept = unguardText(str(row.cells.modelname));
    if (kept) keptCaseNames.set(id, kept);
  }
  if (framedImport) followAxes(model.loadCases, keptCaseNames, (c) => caseNameIn(frame, c));
  counts.LoadCases = model.loadCases.length;

  // ── Combinations ─────────────────────────────────────────────────
  /*
   * Long form in, grouped form out. The sheet has one row per (combination,
   * case) pair so it can grow downward; the model wants one entry per
   * combination carrying its factors. The grouping key is the NAME, which is
   * what the reader typed and the only thing tying two rows together.
   */
  const caseIds = new Set(model.loadCases.map((c) => c.id));
  const byName = new Map<string, Array<{ caseId: number; factor: number }>>(), keptNames = new Map<string, string>();
  const order: string[] = [];
  for (const row of readSheet(grab('Combinations'), 'Combinations', problems)) {
    const name = reqStr(row, 'combination', 'Combinations', problems);
    const caseId = reqNum(row, 'case', 'Combinations', problems);
    const factor = reqNum(row, 'factor', 'Combinations', problems);
    if (name === null || caseId === null || factor === null) continue;
    if (!caseIds.has(caseId)) {
      problems.push({ sheet: 'Combinations', row: row.n, message: tp('xls.err.caseMissing', { id: caseId }) });
      continue;
    }
    if (!byName.has(name)) { byName.set(name, []); order.push(name); }
    byName.get(name)!.push({ caseId, factor });
    const kept = unguardText(str(row.cells.modelname));
    if (kept) keptNames.set(name, kept);
  }
  order.forEach((name, i) => {
    model.combinations.push({ id: i + 1, name, factors: byName.get(name)! });
  });
  if (framedImport) {
    const cases = model.loadCases, caseNames = caseNamesIn(frame, cases);
    followAxes(model.combinations, new Map(model.combinations.flatMap((c) => (keptNames.has(c.name) ? [[c.id, keptNames.get(c.name)!]] : []))), (c) => combinationNameIn(frame, c, cases, (x) => caseNames.get(x.id)!));
  }
  counts.Combinations = model.combinations.length;

  // ── Shells ───────────────────────────────────────────────────────
  /**
   * Node ids out of one cell.
   *
   * Split on anything that is not a digit, so `1 2 3`, `1,2,3` and `1-2-3`
   * all work. A reader typing a list into a spreadsheet cell has no reason
   * to know which separator we chose, and refusing three of the four they
   * might reach for would be a rule with nothing behind it.
   */
  const nodeList = (v: unknown): number[] =>
    String(v ?? '').split(/[^0-9]+/).filter(Boolean).map(Number);

  /*
   * The Plates sheet takes three or four corners, as its help says; the model's plate is a
   * triangle. A four-node row used to go to `addPlate`, which kept the first three corners and
   * solved a triangle where the reader drew a rectangle. It is a quad, and becomes one.
   */
  const plates = model.plates as unknown as Array<Record<string, unknown>>;
  const quads = model.quads as unknown as Array<Record<string, unknown>>;
  const quadsFromPlates: Array<Record<string, unknown>> = [];
  const shellSheets: Array<{ sheet: string; want: number[] }> = [
    { sheet: 'Plates', want: [3, 4] },
    { sheet: 'Quads', want: [4] },
  ];
  for (const { sheet, want } of shellSheets) {
    const firstShell = idGuard(sheet, problems);
    let taken = 0;
    for (const row of readSheet(grab(sheet), sheet, problems)) {
      const id = reqNum(row, 'id', sheet, problems);
      const materialId = reqNum(row, 'material', sheet, problems);
      const thickness = reqNum(row, 'thickness', sheet, problems);
      const nodes = nodeList(row.cells.nodes);
      if (id === null || materialId === null || thickness === null) continue;
      if (!want.includes(nodes.length)) {
        problems.push({
          sheet, row: row.n, column: 'nodes',
          message: tp('xls.err.shellNodeCount', { want: want.join(` ${t('xls.err.or')} `), n: nodes.length }),
        });
        continue;
      }
      const repeated = nodes.find((n, i) => nodes.indexOf(n) !== i);
      if (repeated !== undefined) {
        problems.push({ sheet, row: row.n, column: 'nodes', message: tp('xls.err.shellRepeated', { id: repeated }) });
        continue;
      }
      const missing = nodes.filter((n) => !nodeIds.has(n));
      if (missing.length) {
        problems.push({ sheet, row: row.n, message: tp('xls.err.nodesMissing', { list: missing.join(', ') }) });
        continue;
      }
      if (!matIds.has(materialId)) {
        problems.push({ sheet, row: row.n, message: tp('xls.err.materialMissing', { id: materialId }) });
        continue;
      }
      if (!firstShell(id, row)) continue;
      taken++;
      /* `curved` exists on quads only — a triangle has no fourth node to
         leave the plane, so the column is not on the Plates sheet and an
         absent cell is simply flat. */
      const shell = { id, nodes, materialId, thickness, ...(truthy(row.cells.curved) ? { curved: true } : {}) };
      if (sheet === 'Quads') quads.push(shell);
      else if (nodes.length === 4) quadsFromPlates.push(shell);
      else plates.push(shell);
    }
    counts[sheet] = taken;
  }
  // Their own ids, after the Quads sheet's: the two sheets number independently.
  let nextQuad = Math.max(0, ...quads.map((q) => q.id as number)) + 1;
  for (const q of quadsFromPlates) quads.push({ ...q, id: nextQuad++ });

  // ── Constraints ──────────────────────────────────────────────────
  /*
   * Written in the engine's own shape. The rows used to be copied as typed, so the template's
   * `rigidDiaphragm` reached the solver as a type it does not know, and a link came as
   * `nodeI`/`nodeJ` where the engine reads `masterNode`/`slaveNode`: the solve failed with a
   * raw parse error. `rigidDiaphragm` stays accepted for the files already filled in.
   */
  const CONSTRAINT_TYPES: Record<string, 'diaphragm' | 'rigidLink'> = {
    diaphragm: 'diaphragm', rigiddiaphragm: 'diaphragm', rigidlink: 'rigidLink',
  };
  for (const row of readSheet(grab('Constraints'), 'Constraints', problems)) {
    const type = reqStr(row, 'type', 'Constraints', problems);
    if (type === null) continue;
    const master = num(row.cells.master);
    const slaves = nodeList(row.cells.slaves);
    const nI = num(row.cells.nodei);
    const nJ = num(row.cells.nodej);

    /*
     * Two shapes share this sheet: a diaphragm is a master plus slaves, a
     * link is a pair. Neither is a superset of the other, so the row is
     * rejected only when it describes neither.
     */
    const kind = CONSTRAINT_TYPES[type.toLowerCase()];
    if (!kind) {
      problems.push({ sheet: 'Constraints', row: row.n, column: 'type', message: tp('xls.err.constraintType', { v: type }) });
      continue;
    }
    const referenced = [master, nI, nJ].filter((n): n is number => n !== null).concat(slaves);
    if (referenced.length === 0) {
      problems.push({ sheet: 'Constraints', row: row.n, message: t('xls.err.constraintNoNodes') });
      continue;
    }
    const missing = referenced.filter((n) => !nodeIds.has(n));
    if (missing.length) {
      problems.push({
        sheet: 'Constraints', row: row.n,
        message: tp('xls.err.nodesMissing', { list: [...new Set(missing)].join(', ') }),
      });
      continue;
    }
    if (kind === 'diaphragm') {
      const slaveNodes = slaves.filter((n) => n !== master);
      if (master === null || slaveNodes.length === 0) {
        problems.push({ sheet: 'Constraints', row: row.n, message: t('xls.err.diaphragmNeeds') });
        continue;
      }
      model.constraints.push({ type: 'diaphragm', masterNode: master, slaveNodes });
    } else {
      // A link from master to each slave, or the nodeI–nodeJ pair.
      const from = master ?? nI;
      const to = master !== null ? (slaves.length ? slaves : nJ !== null ? [nJ] : []) : nJ !== null ? [nJ] : [];
      const pairs = to.filter((n) => n !== from);
      if (from === null || pairs.length === 0) {
        problems.push({ sheet: 'Constraints', row: row.n, message: t('xls.err.linkNeeds') });
        continue;
      }
      for (const slaveNode of pairs) model.constraints.push({ type: 'rigidLink', masterNode: from, slaveNode });
    }
  }
  counts.Constraints = model.constraints.length;

  const firstMass = idGuard('PointMasses', problems);
  const pointMasses: NonNullable<JSONModel['pointMasses']> = [];
  for (const row of readSheet(grab('PointMasses'), 'PointMasses', problems)) {
    const nodeId = reqNum(row, 'node', 'PointMasses', problems);
    const m = reqNum(row, 'm', 'PointMasses', problems);
    if (nodeId === null || m === null) continue;
    if (!nodeIds.has(nodeId)) {
      problems.push({ sheet: 'PointMasses', row: row.n, column: 'node', message: tp('xls.err.nodeMissing', { id: nodeId }) });
      continue;
    }
    const izzCell = row.cells.izz;
    const izz = izzCell === undefined || str(izzCell) === '' ? null : num(izzCell);
    if (izzCell !== undefined && str(izzCell) !== '' && izz === null) {
      problems.push({ sheet: 'PointMasses', row: row.n, column: 'izz', message: t('xls.err.notANumber') });
      continue;
    }
    if (m < 0 || (izz !== null && izz < 0)) {
      problems.push({ sheet: 'PointMasses', row: row.n, column: m < 0 ? 'm' : 'izz', message: t('xls.err.massNegative') });
      continue;
    }
    const horizontalOnly = yesNoBlank(row.cells.horizontalonly);
    if (horizontalOnly === null) {
      problems.push({ sheet: 'PointMasses', row: row.n, column: 'horizontalOnly', message: t('xls.err.yesNo') });
      continue;
    }
    if (!firstMass(nodeId, row, 'xls.err.massDuplicate')) continue;
    pointMasses.push({ nodeId, m, ...(horizontalOnly ? { horizontalOnly: true } : {}), ...(izz !== null ? { izz } : {}) });
  }
  if (pointMasses.length) model.pointMasses = pointMasses;
  counts.PointMasses = pointMasses.length;

  const massSource = readMassSource(readSheet(grab('MassSource'), 'MassSource', problems), caseIds, problems);
  if (massSource?.weights && !frame.identity) massSource.weights = massSource.weights.map((w) => ({ ...w, region: boxToModel(frame, w.region) }));
  if (massSource) model.massSource = massSource;
  counts.MassSource = massSource ? 1 : 0;

  const weightRows = framedImport ? grab('SelfWeight') : [];
  if (weightRows.length) {
    const selfWeight: NonNullable<JSONModel['analysis']>['selfWeight'] = [];
    const memberIds = new Set(model.elements.map(e => e.id));
    let standaloneGravityRow: number | undefined;
    for (const row of readSheet(weightRows, 'SelfWeight', problems)) {
      const invalid = (field: string) => problems.push({ sheet: 'SelfWeight', row: row.n, column: field, message: tp('xls.err.selfWeightRule', { field }) });
      const source = str(row.cells.source), scope = str(row.cells.scope);
      if (source !== 'case' && source !== 'single') { invalid('source'); continue; }
      if (source === 'single' && str(row.cells.case) !== '') { invalid('case'); continue; }
      const caseId = source === 'single' ? 0 : reqNum(row, 'case', 'SelfWeight', problems);
      const factor = reqNum(row, 'factor', 'SelfWeight', problems);
      if (caseId === null || factor === null) continue;
      if (source === 'case' && !(caseIds.size ? caseIds : DEFAULT_CASE_IDS).has(caseId)) { invalid('case'); continue; }
      const dir = str(row.cells.direction);
      if (!['X', 'Y', 'Z'].includes(dir)) { invalid('direction'); continue; }
      if (!['all', 'members'].includes(scope) || str(row.cells.group) !== '') { invalid('scope'); continue; }
      const refuseMembers = (message: string) => problems.push({
        sheet: 'SelfWeight', row: row.n, column: 'members', message, blocking: true,
      });
      const membersText = str(row.cells.members);
      if (scope === 'members' ? membersText === '' : membersText !== '') {
        refuseMembers(tp('xls.err.selfWeightRule', { field: 'members' }));
        continue;
      }
      const elements = scope === 'members' ? readSelfWeightMemberIds(membersText) : [];
      if (!Array.isArray(elements)) {
        refuseMembers(selfWeightScopeRefusal(elements));
        continue;
      }
      const userIndex = 'XYZ'.indexOf(dir);
      const mapped = quantityTransform(frame, 'toModel').component(userIndex, factor, 'vector');
      if (source === 'single') {
        if (scope !== 'all' || mapped.name !== GRAVITY_SELF_WEIGHT.direction || mapped.value !== GRAVITY_SELF_WEIGHT.factor || standaloneGravityRow !== undefined) { invalid('source'); continue; }
        standaloneGravityRow = row.n;
        continue;
      }
      const rule = { caseId, direction: mapped.name, factor: mapped.value, ...(scope === 'members' ? { elements } : {}) };
      const selected = resolveSelfWeightScope({ elements: memberIds }, rule);
      if (!('members' in selected)) {
        refuseMembers(selfWeightScopeRefusal(selected));
        continue;
      }
      selfWeight.push(rule);
    }
    if (standaloneGravityRow !== undefined && selfWeight.length > 0) {
      const cases = model.loadCases.length ? model.loadCases : defaultLoadCases();
      const expected = new Set(cases.flatMap(c => selfWeightFor({}, c, true)).map(rule => rule.caseId));
      const valid = selfWeight.every(rule => rule.direction === GRAVITY_SELF_WEIGHT.direction
        && rule.factor === GRAVITY_SELF_WEIGHT.factor && rule.elements === undefined && expected.delete(rule.caseId));
      if (!valid || expected.size > 0) {
        problems.push({ sheet: 'SelfWeight', row: standaloneGravityRow, column: 'source', message: t('xls.err.mixedStandaloneWeight') });
      }
    }
    model.analysis = { ...model.analysis, selfWeight, ...(standaloneGravityRow !== undefined ? { standaloneSelfWeight: 'gravity' as const } : {}) };
    counts.SelfWeight = selfWeight.length + (standaloneGravityRow !== undefined ? 1 : 0);
  }


  // ── Loads ────────────────────────────────────────────────────────
  const elemIds = new Set(model.elements.map((e) => e.id));
  let loadId = 1;
  const loads = grab('Loads');
  for (const row of readSheet(loads, 'Loads', problems, { declaredAxes })) {
    const rawType = str(row.cells.type);
    const type = LOAD_TYPES.find((t) => t.toLowerCase() === rawType.toLowerCase());
    if (!type) {
      problems.push({
        sheet: 'Loads', row: row.n, column: 'type',
        message: tp('xls.err.loadType', { v: rawType, list: LOAD_TYPES.join(', ') }),
      });
      continue;
    }
    const spec = WIDE_LOAD_TYPES[type];
    if ('target' in spec) {
      const allowed = new Set(['type', 'case', spec.target, ...spec.fields, ...(framedImport ? spec.framedFields ?? [] : [])]);
      const unexpected = Object.keys(row.cells).filter(column => str(row.cells[column]) !== '' && !allowed.has(column));
      for (const column of unexpected) {
        const wrongTarget = (column === 'node' || column === 'member') && num(row.cells[spec.target]) === null;
        const message = wrongTarget
          ? tp(spec.target === 'node' ? 'xls.err.loadNeedsNode' : 'xls.err.loadNeedsMember', { v: type })
          : tp('xls.err.populatedColumn', { k: column });
        problems.push({ sheet: 'Loads', row: row.n, column, message, blocking: true });
      }
      if (unexpected.length) continue;
    }

    const caseId = reqNum(row, 'case', 'Loads', problems);
    if (caseId === null) continue;
    if (caseIds.size > 0 ? !caseIds.has(caseId) : !DEFAULT_CASE_IDS.has(caseId)) {
      problems.push({ sheet: 'Loads', row: row.n, message: tp('xls.err.caseMissing', { id: caseId }) });
      continue;
    }
    if ('unsupported' in spec) {
      problems.push({ sheet: 'Loads', row: row.n, column: 'type', message: spec.unsupported() });
      continue;
    }

    const wantsNode = spec.target === 'node';
    const target = num(row.cells[spec.target]);
    const targetSet = wantsNode ? nodeIds : elemIds;
    if (target === null) {
      problems.push({
        sheet: 'Loads', row: row.n,
        message: tp(wantsNode ? 'xls.err.loadNeedsNode' : 'xls.err.loadNeedsMember', { v: type }),
      });
      continue;
    }
    if (!targetSet.has(target)) {
      problems.push({ sheet: 'Loads', row: row.n, message: tp(wantsNode ? 'xls.err.nodeMissing' : 'xls.err.memberMissing', { id: target }) });
      continue;
    }

    /*
     * The keys written here are the ones `loadFixture` reads — its switch is
     * the contract, not the column names. The first draft wrote `m` where the
     * loader reads `my`, `deltaT` where it reads `dtUniform`, `qI`/`qJ` where
     * the 3D arm reads `qYI`…`qZJ`, and a `direction` string the loader never
     * looks at: every one of those rows imported "successfully" with its
     * values gone. The parse tests now assert the loader's keys, and the
     * round-trip test asserts a value out the far side.
     */
    const n = (k: string) => num(row.cells[k]) ?? 0;
    const data: Record<string, unknown> = { id: loadId++, caseId };
    if (type === 'nodal') {
      let fx: number;
      let fz: number;
      let my: number;
      if (declaredAxes) {
        const userName = (axis: 0 | 1 | 2) => userAxisAlong(frame, axis).name.toLowerCase();
        const outside = ['f' + userName(1), 'm' + userName(0), 'm' + userName(2)];
        if (rejectLoadComponents(row, outside, t('xls.err.nodalOutOfPlane'), problems)) continue;
        const force = modelVector(frame, [n('fx'), n('fy'), n('fz')]);
        fx = force[0] + 0;
        fz = force[2] + 0;
        my = quantityTransform(frame, 'toModel').plane({
          kind: 'pseudovector', axis: 'rot', value: n('m' + userName(1)),
        }) + 0;
      } else {
        /*
         * The 2D wire plane is x–z: vertical is fz, and the loader's 2D arm
         * reads only fz. A reader who thinks in x–y writes their gravity
         * load in fy — the store itself forgives exactly this elsewhere
         * (canonicalLoadFz is `fz ?? fy ?? 0`), so the column is honoured
         * here the same way rather than dropped.
         */
        const vertical = num(row.cells.fz);
        const outside = vertical === null ? ['mx', 'my'] : ['mx', 'my', 'fy'];
        if (rejectLoadComponents(row, outside, t('xls.err.nodalOutOfPlane'), problems)) continue;
        fx = n('fx');
        fz = vertical ?? n('fy');
        my = n('mz');
      }
      Object.assign(data, { nodeId: target, fx, fz, my });
    } else if (wantsNode) {
      const force = [n('fx'), n('fy'), n('fz')] as const;
      const moment = [n('mx'), n('my'), n('mz')] as const;
      const [fx, fy, fz] = declaredAxes ? modelVector(frame, force).map(v => v + 0) : force;
      const [mx, my, mz] = declaredAxes ? modelRotation(frame, moment).map(v => v + 0) : moment;
      Object.assign(data, { nodeId: target, fx, fy, fz, mx, my, mz });
    } else {
      data.elementId = target;
      const angle = framedImport ? num(row.cells.angle) : null;
      const plane = quantityTransform(frame);
      const transverse = (value: number) => plane.plane({ kind: 'vector', axis: 'z', value }) + 0;
      const rotation = (value: number) => plane.plane({ kind: 'pseudovector', axis: 'rot', value }) + 0;
      if (type === 'distributed') {
        Object.assign(data, { qI: n('qi'), qJ: n('qj') });
        /*
         * `dir` is `isGlobal`, the only two values the model has. Anything
         * else fails the row: silently importing a "global" load as local is
         * right for a horizontal beam and wrong for anything inclined, with
         * no sign of which happened.
         */
        const dir = str(row.cells.dir).toLowerCase();
        if (angle !== null) data.angle = dir === 'global' ? rotation(angle) : angle;
        if (dir === 'global') {
          data.isGlobal = true;
          if (!frame.identity) {
            data.qI = transverse(n('qi'));
            data.qJ = transverse(n('qj'));
          }
        }
        else if (dir !== '' && dir !== 'local') {
          problems.push({
            sheet: 'Loads', row: row.n, column: 'dir',
            message: tp('xls.err.dirUnknown', { v: str(row.cells.dir), list: 'global, local' }),
          });
          continue;
        }
      } else if (type === 'distributed3d') {
        /*
         * qi/qj carry qY, qzi/qzj carry qZ, along the axes `dir` names: the member's own (local,
         * the default), the global ones per metre of member (global), or the global ones per
         * metre of plan (projected). The template's own example said `global` and the row came
         * in local, which is right for a horizontal beam and wrong for everything else.
         */
        const dir = str(row.cells.dir).toLowerCase();
        if (dir !== '' && dir !== 'local' && dir !== 'global' && dir !== 'projected') {
          problems.push({
            sheet: 'Loads', row: row.n, column: 'dir',
            message: tp('xls.err.dirUnknown', { v: str(row.cells.dir), list: 'local, global, projected' }),
          });
          continue;
        }
        Object.assign(data, { qYI: n('qi'), qYJ: n('qj'), qZI: n('qzi'), qZJ: n('qzj') });
        if (framedImport) {
          if (n('qxi') !== 0) data.qXI = n('qxi');
          if (n('qxj') !== 0) data.qXJ = n('qxj');
        }
        if (dir === 'global' || dir === 'projected') {
          data.frame = dir;
          if (framedImport) {
            for (const end of ['I', 'J'] as const) {
              delete data[`qX${end}`];
              const [qx, qy, qz] = modelVector(frame, [n(`qx${end.toLowerCase()}`), data[`qY${end}`] as number, data[`qZ${end}`] as number]).map((v) => v + 0);
              Object.assign(data, { [`qY${end}`]: qy, [`qZ${end}`]: qz, ...(qx !== 0 ? { [`qX${end}`]: qx } : {}) });
            }
          }
        }
      } else if (type === 'pointOnElement') {
        const start = problems.length;
        const direction = str(row.cells.dir).toLowerCase();
        const directions = framedImport ? ['local', 'global'] : ['local'];
        if (direction && !directions.includes(direction)) {
          problems.push({
            sheet: 'Loads', row: row.n, column: 'dir',
            message: tp('xls.err.dirUnknown', { v: direction, list: directions.join(', ') }), blocking: true,
          });
        }
        const moment = framedImport ? 'm' + userAxisAlong(frame, 1).name.toLowerCase() : null;
        const outside = MOMENT_COLUMNS.filter(column => column !== moment);
        rejectLoadComponents(row, outside, t('xls.err.pointMomentUnsupported'), problems);
        if (problems.length !== start) continue;

        const global = direction === 'global';
        const px = framedImport ? num(row.cells.px) : null;
        const my = moment ? num(row.cells[moment]) : null;
        Object.assign(data, {
          p: global ? transverse(n('p')) : n('p'), a: n('a'),
          ...(global ? { isGlobal: true } : {}),
          ...(angle !== null ? { angle: global ? rotation(angle) : angle } : {}),
          ...(px !== null ? { px } : {}),
          ...(my !== null ? { my: rotation(my) } : {}),
        });
      } else if (type === 'thermal') {
        Object.assign(data, { dtUniform: n('dt'), dtGradient: n('dtg') });
      }
    }
    model.loads.push({ type, data });
  }
  const rawLoadData = framedImport ? grab('LoadData') : [];
  const loadData = readSheet(rawLoadData, 'LoadData', problems);
  if (rawLoadData.length > 1) {
    if (loads.length > 1) {
      problems.push({ sheet: 'LoadData', row: 1, message: 'Use either Loads or LoadData, not both.' });
      model.loads = [];
    } else if (!problems.some(problem => problem.sheet === 'LoadData' && problem.blocking)) {
      model.loads = readLoadData(loadData, frame, flatFromZ ? '2d' : 'pro', model, problems, unitFactor);
    }
  }
  counts.Loads = model.loads.length;

  const embeddedPlane = shouldProjectModelToXZ({
    nodes: model.nodes, supports: supports.map(({ support }) => support), loads: model.loads,
    plateCount: model.plates.length, quadCount: model.quads.length,
  });
  model.supports = supports
    .filter(({ row, support }) => applySupportRestraints(row, support, frame, embeddedPlane, flatFromZ, problems))
    .map(({ support }) => support);
  counts.Supports = model.supports.length;

  return { model, problems, unknownSheets, counts };
}
