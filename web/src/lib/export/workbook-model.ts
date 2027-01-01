import { loadFieldUnit } from '../model/load-field-unit';
import { supportIsLocal } from '../model/support-3d';
/**
 * The model sheets of the project workbook.
 *
 * Section properties are the ones the engine was given (`buildSolverInput3D`), which for a
 * section with a drawn or catalogue geometry are its polygons' rather than the declared values:
 * the workbook records what was solved.
 */
import type { ModelData } from '../engine/solver-service';
import type { SolverInput3D } from '../engine/types-3d';
import type { LoadCase, LoadCombination } from '../store/model.svelte';
import { selfWeightFor } from '../engine/self-weight';
import { GRAVITY_SELF_WEIGHT } from '../engine/analysis-settings';
import type { MassSource, PointMass } from '../engine/dynamics/mass-source';
import { safeText, type WorkbookSheet } from './workbook-cells';
import { AXIS_NAMES, planeSigns, supportTypeIn, type AxesChoice, type AxesFrame } from '../axes/frame';
import { axisToUser, boxToUser, flagsToUser, isPlaneWorkbook, modelToUser, workbookFrame } from './workbook-frame';
import { requiredLoadFields } from '../excel-import/load-data';
import { AXES_SHEET, LOAD_DATA_COLUMNS, PLANE_SPRING_ROTATION, SUPPORT_RESTRAINT_COLUMNS, headerFor, planeSpringColumns } from '../excel-import/schema';
import { caseNamesIn, combinationNamesIn } from '../axes/names-in';
import { namesDirection } from '../axes/frame';

export interface WorkbookModel extends ModelData {
  analysisMode?: string;
  loadCases: readonly LoadCase[];
  combinations: readonly LoadCombination[];
  /** Legacy self-weight toggle; explicit analysis.selfWeight takes precedence. */
  includeSelfWeight?: boolean;
  /** Full groups, with names and kinds; `ModelData.groups` carries only the members. */
  namedGroups?: ReadonlyArray<{ id: number; name: string; kind: string; members: { nodes?: number[]; elements?: number[]; plates?: number[]; quads?: number[] } }>;
  pointMasses?: readonly PointMass[];
  massSource?: MassSource;
}

const b = (v: boolean | undefined) => (v ? 1 : 0);
const opt = (v: number | undefined | null) => (typeof v === 'number' && Number.isFinite(v) ? v : '');

function nodesSheet(m: WorkbookModel, plane: ReturnType<typeof planeSigns> | null): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [['id', 'x [m]', 'y [m]', 'z [m]', 'name']];
  for (const n of [...m.nodes.values()].sort((a, c) => a.id - c.id)) {
    const coordinates = plane ? AXIS_NAMES.map(axis => axis === plane.h ? n.x : axis === plane.v ? n.y : '') : [n.x, n.y, n.z ?? 0];
    rows.push([n.id, ...coordinates, safeText((n as { name?: string }).name ?? '')]);
  }
  return { name: 'Nodes', rows };
}

function membersSheet(m: WorkbookModel): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [[
    'id', 'type', 'nodeI', 'nodeJ', 'material', 'section', 'hingeStart', 'hingeEnd', 'rollAngle [°]',
    'length [m]', 'releaseStartMy', 'releaseStartMz', 'releaseStartT', 'releaseEndMy', 'releaseEndMz', 'releaseEndT',
    'localYx', 'localYy', 'localYz', 'offsetFrame', 'offsetIx [m]', 'offsetIy [m]', 'offsetIz [m]', 'offsetJx [m]', 'offsetJy [m]', 'offsetJz [m]', 'behaviour',
    // A member of variable section: end J's section and the pieces the solve cuts it into.
    'sectionJ', 'segments', 'name',
  ]];
  for (const e of [...m.elements.values()].sort((a, c) => a.id - c.id)) {
    const ni = m.nodes.get(e.nodeI), nj = m.nodes.get(e.nodeJ);
    const length = ni && nj ? Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0)) : '';
    const o = e.offset;
    rows.push([
      e.id, e.type, e.nodeI, e.nodeJ, e.materialId, e.sectionId,
      // The importer reads a hinge as the release about local z, as the model's own migration does.
      b(e.releaseI?.mz), b(e.releaseJ?.mz), (e.rollAngle ?? 0) + (m.sections.get(e.sectionId)?.rotation ?? 0),
      length, b(e.releaseI?.my), b(e.releaseI?.mz), b(e.releaseI?.t), b(e.releaseJ?.my), b(e.releaseJ?.mz), b(e.releaseJ?.t),
      opt(e.localYx), opt(e.localYy), opt(e.localYz),
      o ? o.frame : '', opt(o?.i?.x), opt(o?.i?.y), opt(o?.i?.z), opt(o?.j?.x), opt(o?.j?.y), opt(o?.j?.z),
      typeof e.behaviour === 'string' ? e.behaviour : e.behaviour ? safeText(JSON.stringify(e.behaviour)) : '',
      opt((e as { variableSection?: { sectionJ: number } }).variableSection?.sectionJ),
      (e as { variableSection?: { segments?: number } }).variableSection ? ((e as { variableSection?: { segments?: number } }).variableSection!.segments ?? 12) : '',
      safeText((e as { name?: string }).name ?? ''),
    ]);
  }
  return { name: 'Members', rows };
}

function materialsSheet(m: WorkbookModel): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [['id', 'name', 'E [MPa]', 'nu', 'rho [kN/m³]', 'fy [MPa]', 'alpha [1/°C]', 'gradeId', 'userDefined', 'dAgg [mm]', 'spacingMargin [mm]', 'fu [MPa]']];
  for (const x of [...m.materials.values()].sort((a, c) => a.id - c.id)) rows.push([x.id, safeText(x.name), x.e, x.nu, x.rho, opt(x.fy), opt(x.alpha), safeText(x.gradeId ?? ''), x.userDefined === undefined ? '' : String(x.userDefined), opt(x.maxAggregateSizeMm), opt(x.spacingMarginMm), opt(x.fu)]);
  return { name: 'Materials', rows };
}

function sectionsSheet(m: WorkbookModel, solved: SolverInput3D | null): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [['id', 'name', 'shape', 'b [m]', 'h [m]', 'A [m²]', 'Iy [m⁴]', 'Iz [m⁴]', 'J [m⁴]', 'Ay [m²]', 'Az [m²]']];
  for (const s of [...m.sections.values()].sort((a, c) => a.id - c.id)) {
    const p = solved?.sections.get(s.id);
    rows.push([s.id, safeText(s.name), s.shape ?? '', opt(s.b), opt(s.h), p?.a ?? s.a, p?.iy ?? opt(s.iy), p?.iz ?? s.iz, p?.j ?? opt(s.j), opt(p?.asY), opt(p?.asZ)]);
  }
  return { name: 'Sections', rows };
}

function supportsSheet(
  m: WorkbookModel, modelSupports: WorkbookModel['supports'], solved: SolverInput3D | null, f: AxesFrame | null,
): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [[
    'node', 'type', 'angle [°]', 'kx [kN/m]', 'ky [kN/m]', 'kz [kN/m]', 'krx [kN·m/rad]', 'kry [kN·m/rad]', 'krz [kN·m/rad]', 'dx [m]', 'dy [m]', 'dz [m]',
    ...SUPPORT_RESTRAINT_COLUMNS, 'uplift', 'drx [rad]', 'dry [rad]', 'drz [rad]', headerFor(PLANE_SPRING_ROTATION),
  ]];
  const plane = f && isPlaneWorkbook(m) ? planeSigns(f) : null;
  const planeSprings = plane && f ? planeSpringColumns(f) : null;
  const byNode = new Map([...(solved?.supports.values() ?? [])].map((s) => [s.nodeId, s]));
  const workbookFlags = (v: readonly [boolean | undefined, boolean | undefined, boolean | undefined]) =>
    f ? flagsToUser(f, v) : v;
  for (const [id, s] of [...m.supports].sort(([, a], [, c]) => a.nodeId - c.nodeId || a.id - c.id)) {
    const modelSupport = modelSupports.get(id)!;
    const mask = supportIsLocal(modelSupport) ? undefined : modelSupport.dofRestraints;
    const r = byNode.get(s.nodeId);
    const restraints = [
      ...workbookFlags(mask ? [mask.tx, mask.ty, mask.tz] : [r?.rx, r?.ry, r?.rz]),
      ...workbookFlags(mask ? [mask.rx, mask.ry, mask.rz] : [r?.rrx, r?.rry, r?.rrz]),
    ].map(flag => typeof flag === 'boolean' ? b(flag) : '');
    const unframedPlaneSpring = !f && s.type === 'spring' && !s.dofRestraints;
    let spring = [opt(s.kx), opt(s.ky), opt(unframedPlaneSpring ? undefined : s.kz)];
    let rotationalSpring = [opt(s.krx), opt(s.kry), opt(s.krz)];
    if (planeSprings) {
      const values = new Map([[planeSprings.kx, opt(s.kx)], [planeSprings.ky, opt(s.ky)], [planeSprings.kz, opt(s.kz)]]);
      spring = AXIS_NAMES.map(axis => values.get('k' + axis.toLowerCase()) ?? '');
      rotationalSpring = AXIS_NAMES.map(axis => values.get('kr' + axis.toLowerCase()) ?? '');
    }
    const settlement = plane ? AXIS_NAMES.map(axis => opt(axis === plane.h ? s.dx : axis === plane.v ? s.dz ?? s.dy : undefined)) : [opt(s.dx), opt(s.dy), opt(s.dz)];
    const rotation = plane ? AXIS_NAMES.map(axis => opt(axis === plane.n ? s.dry ?? s.drz : undefined)) : [opt(s.drx), opt(s.dry), opt(s.drz)];
    rows.push([
      s.nodeId, f ? supportTypeIn(f, s.type, plane === null) : s.type, opt(s.angle), ...spring, ...rotationalSpring, ...settlement,
      ...restraints, b(s.uplift), ...rotation, opt(unframedPlaneSpring ? s.kz : undefined),
    ]);
  }
  return { name: 'Supports', rows };
}

/** Beside a name Stabileo wrote, the one the model keeps: read back, it goes on following the axes. */
const MODEL_NAME = 'modelName';
const followsAxes = (c: { name: string; axisNamed?: boolean; origin?: unknown; nameTyped?: boolean }): boolean => !!(c.axisNamed || c.origin) && !c.nameTyped && namesDirection(c.name);

function casesSheet(m: WorkbookModel, f: AxesFrame | null): WorkbookSheet {
  const names = f && caseNamesIn(f, m.loadCases), followed = m.loadCases.some(followsAxes);
  return { name: 'LoadCases', rows: [['id', 'name', 'type', 'alternatives', ...(followed ? [MODEL_NAME] : [])], ...m.loadCases.map((c) => [
    c.id, safeText(names?.get(c.id) ?? c.name), c.type, safeText(c.alternatives ?? ''), ...(followed ? [followsAxes(c) ? safeText(c.name) : ''] : []),
  ])] };
}

/** Long form, as the importer reads it: one row per combination and case. */
function combinationsSheet(m: WorkbookModel, frame: AxesFrame | null): WorkbookSheet {
  const names = frame && combinationNamesIn(frame, m.combinations, m.loadCases), followed = m.combinations.some(followsAxes);
  const rows: WorkbookSheet['rows'] = [['combination', 'case', 'factor', 'id', ...(followed ? [MODEL_NAME] : [])]];
  for (const c of m.combinations) for (const f of c.factors) {
    rows.push([safeText(names?.get(c.id) ?? c.name), f.caseId, f.factor, c.id, ...(followed ? [followsAxes(c) ? safeText(c.name) : ''] : [])]);
  }
  return { name: 'Combinations', rows };
}

function shellSheets(m: WorkbookModel): WorkbookSheet[] {
  const out: WorkbookSheet[] = [];
  for (const [name, map] of [['Quads', m.quads], ['Plates', m.plates]] as const) {
    if (!map || map.size === 0) continue;
    const rows: WorkbookSheet['rows'] = [['id', 'nodes', 'material', 'thickness [m]']];
    for (const s of [...map.values()].sort((a, c) => a.id - c.id)) rows.push([s.id, s.nodes.join(' '), s.materialId, s.thickness]);
    out.push({ name, rows });
  }
  return out;
}

function constraintsSheet(m: WorkbookModel): WorkbookSheet | null {
  if (!m.constraints?.length) return null;
  const rows: WorkbookSheet['rows'] = [['type', 'master', 'slaves', 'nodeI', 'nodeJ', 'data']];
  for (const c of m.constraints) {
    const x = c as unknown as Record<string, unknown>;
    const master = x.masterNode ?? x.master;
    const slaves = Array.isArray(x.slaveNodes) ? (x.slaveNodes as number[]).join(' ') : x.slaveNode ?? '';
    const { type, masterNode: _m, slaveNodes: _s, ...rest } = x;
    rows.push([String(type), typeof master === 'number' ? master : '', slaves as string | number, opt(x.nodeI as number), opt(x.nodeJ as number), safeText(JSON.stringify(rest))]);
  }
  return { name: 'Constraints', rows };
}

function pointMassesSheet(m: WorkbookModel): WorkbookSheet | null {
  if (!m.pointMasses?.length) return null;
  const rows: WorkbookSheet['rows'] = [['node', 'm [t]', 'horizontalOnly', 'izz [t·m²]']];
  for (const p of [...m.pointMasses].sort((a, c) => a.nodeId - c.nodeId)) rows.push([p.nodeId, p.m, b(p.horizontalOnly), opt(p.izz)]);
  return { name: 'PointMasses', rows };
}

/** Long form, as the importer reads it: the source, then a preset's parameters, a table's factors and the weights. */
function massSourceSheet(m: WorkbookModel, f: AxesFrame | null): WorkbookSheet | null {
  const ms = m.massSource;
  if (!ms) return null;
  const rows: WorkbookSheet['rows'] = [['item', 'key', 'value', 'case', 'factor', 'on', 'w', 'region']];
  if (ms.kind === 'preset') {
    rows.push(['source', 'preset', safeText(ms.presetId), '', '', '', '', '']);
    for (const [k, v] of Object.entries(ms.params)) rows.push(['param', safeText(k), typeof v === 'boolean' ? (v ? 'yes' : 'no') : typeof v === 'number' ? v : safeText(v), '', '', '', '', '']);
  } else {
    rows.push(['source', 'custom', '', '', '', '', '', '']);
    for (const f of ms.factors) rows.push(['factor', '', '', f.caseId, f.factor, '', '', '']);
  }
  for (const w of ms.weights ?? []) rows.push(['weight', '', '', '', '', w.on, w.w, w.region.kind === 'all' ? 'all' : safeText(JSON.stringify(f ? boxToUser(f, w.region) : w.region))]);
  return { name: 'MassSource', rows };
}

/**
 * Every load, one row per field: its case, its type, what it acts on, the field and its value.
 * Long rather than wide because the nine load types share few fields, and a wide sheet of them
 * is mostly blank cells nobody can tell from zeros.
 */
function loadsSheet(m: WorkbookModel): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [[...LOAD_DATA_COLUMNS]];
  m.loads.forEach((l, i) => {
    const d = l.data as unknown as Record<string, unknown>;
    const node = typeof d.nodeId === 'number' ? d.nodeId : '';
    const member = typeof d.elementId === 'number' ? d.elementId : '';
    const shell = typeof d.quadId === 'number' ? d.quadId : typeof d.plateId === 'number' ? d.plateId : '';
    const id = typeof d.id === 'number' ? d.id : i + 1;
    for (const [field, value] of Object.entries({ ...Object.fromEntries(requiredLoadFields(l.type).map((k) => [k, 0])), ...d })) {
      if (['id', 'caseId', 'nodeId', 'elementId', 'quadId', 'plateId'].includes(field) || value === undefined || value === null) continue;
      const cell = typeof value === 'number' ? value : typeof value === 'boolean' ? b(value) : safeText(typeof value === 'string' ? value : JSON.stringify(value));
      rows.push([id, typeof d.caseId === 'number' ? d.caseId : '', l.type, node, member, shell, field, cell, loadFieldUnit(l.type, field)]);
    }
  });
  return { name: 'LoadData', rows };
}

function groupsSheet(m: WorkbookModel): WorkbookSheet | null {
  if (!m.namedGroups?.length) return null;
  const rows: WorkbookSheet['rows'] = [['group', 'name', 'kind', 'entity', 'id']];
  for (const g of m.namedGroups) {
    for (const [entity, ids] of Object.entries(g.members)) for (const id of ids ?? []) rows.push([g.id, safeText(g.name), g.kind, entity, id]);
  }
  return { name: 'Groups', rows };
}

/** Explicit weights belong to cases and are also included in a standalone all-loads solve.
 * Legacy weights are recorded separately for cases and the standalone solve, matching the
 * solver's rule without assigning the standalone weight to an arbitrary dead-load case. */
function selfWeightSheet(m: WorkbookModel, f: AxesFrame | null): WorkbookSheet {
  const rows: WorkbookSheet['rows'] = [['source', 'case', 'direction', 'factor', 'scope', 'members', 'group']];
  const stated = m.analysis?.selfWeight;
  const entries = stated !== undefined
    ? [...stated.map((s) => ({ source: 'case', load: s })), ...(m.analysis?.standaloneSelfWeight === 'gravity' ? [{ source: 'single', load: { caseId: 0, ...GRAVITY_SELF_WEIGHT } }] : [])]
    : [
      ...m.loadCases.flatMap((c) => selfWeightFor(m, c, m.includeSelfWeight ?? false).map((s) => ({ source: 'case', load: s }))),
      ...selfWeightFor(m, null, m.includeSelfWeight ?? false).map((s) => ({ source: 'single', load: s })),
    ];
  for (const { source, load: s } of entries) {
    const d = f ? axisToUser(f, s.direction, s.factor) : { direction: s.direction, factor: s.factor };
    rows.push([
    source, source === 'case' ? s.caseId : '', d.direction, d.factor,
    s.groupId !== undefined ? 'group' : s.elements !== undefined ? 'members' : 'all',
    s.elements?.join(' ') ?? '', s.groupId ?? '',
    ]);
  }
  return { name: 'SelfWeight', rows };
}

/** The model's sheets' names, in the order `modelSheets` writes them (`Shells` stands for the shell sheets). */
export const MODEL_SHEET_NAMES = [
  'Nodes', 'Members', 'Materials', 'Sections', 'Supports', 'Shells', 'LoadCases', 'LoadData', 'SelfWeight', 'Combinations', 'Constraints', 'PointMasses', 'MassSource', 'Groups',
] as const;

/** The model's sheets, in the order a reader looks for them; `want` leaves sheets out by name. */
export function modelSheets(model: WorkbookModel, solved: SolverInput3D | null, want: (name: string) => boolean = () => true, axes: AxesChoice | null = null): WorkbookSheet[] {
  const f = workbookFrame(axes);
  const m = f ? modelToUser(model, f) : model;
  const plane = f && isPlaneWorkbook(m) ? planeSigns(f) : null;
  const all: Array<[string, () => WorkbookSheet | WorkbookSheet[] | null]> = [
    ['Nodes', () => nodesSheet(m, plane)], ['Members', () => membersSheet(m)], ['Materials', () => materialsSheet(m)],
    ['Sections', () => sectionsSheet(m, solved)], ['Supports', () => supportsSheet(m, model.supports, solved, f)],
    ['Shells', () => shellSheets(m)], ['LoadCases', () => casesSheet(m, f)], ['LoadData', () => loadsSheet(m)],
    ['SelfWeight', () => selfWeightSheet(model, f)], ['Combinations', () => combinationsSheet(m, f)],
    ['Constraints', () => constraintsSheet(m)], ['PointMasses', () => pointMassesSheet(m)],
    ['MassSource', () => massSourceSheet(m, f)], ['Groups', () => groupsSheet(m)],
  ];
  const sheets = all.filter(([name]) => want(name)).flatMap(([, build]) => build() ?? []);
  return f ? [{ name: AXES_SHEET, rows: [['up', 'right', 'hand'], [f.choice.up, f.choice.right, f.choice.hand]] }, ...sheets] : sheets;
}
