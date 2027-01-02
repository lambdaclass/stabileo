import { cross, dot, norm, rollFor, scale, sub, unit } from '../axes';
import { catalogueProfile, catalogueSection, circleSection, iSection, pipeSection, propertySection, rectangleSection, rectanglesSection, tubeSection, shapeShearAreas, RIGID_IN_SHEAR } from '../sections';
import { DOFS, emptyExchange, type Dof, type ExchangeModel, type MaterialKind, type XCaseType, type XLoad, type XMaterial, type XRelease, type XSection, type XShape, type Vec3 } from '../exchange';
import { Findings, countsOf, type ExchangeReport } from '../report';
import { rows, type CsiRow, type CsiTables } from './tables';
import { meshIntoModel, newellNormal, type PanelLoad, type XPanel } from '../panels';
import { csiDiaphragms, csiLevels, csiMass } from './structure';
import { fromJoint, rigidSpan, type RigidSpan } from '../rigid-ends';
import type { CsiUnits } from './units';

export type CsiProgram = 'sap2000' | 'etabs';

/** The sine below which SAP2000 and ETABS call a frame vertical and point its local 2 along +X. */
const VERTICAL_SINE = 1e-3;

/** SAP2000's local 1, 2 and 3 of a frame along `ex` turned `angle` degrees about 1. */
export function csiAxes(ex: Vec3, angle = 0): { e2: Vec3; e3: Vec3 } {
  const sin = Math.hypot(ex[0], ex[1]);
  const ref: Vec3 = sin < VERTICAL_SINE ? [1, 0, 0] : [0, 0, 1];
  const e2 = unit(sub(ref, scale(ex, dot(ref, ex))));
  const e3 = cross(ex, e2);
  if (!angle) return { e2, e3 };
  const r = (angle * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return {
    e2: [c * e2[0] + s * e3[0], c * e2[1] + s * e3[1], c * e2[2] + s * e3[2]],
    e3: [-s * e2[0] + c * e3[0], -s * e2[1] + c * e3[1], -s * e2[2] + c * e3[2]],
  };
}

/**
 * Stabileo's roll of a frame SAP2000 turns `angle`: its local 2 (the depth `t3`) is Stabileo's z,
 * so its local 3 is Stabileo's −y and I33 is Stabileo's Iy.
 */
export function rollFromCsi(ex: Vec3, angle: number): number {
  return rollFor(ex, scale(csiAxes(ex, angle).e3, -1));
}

/** The CSI angle of a member Stabileo rolls `roll`: the inverse of `rollFromCsi`. */
export function csiAngleFor(ex: Vec3, ez: Vec3): number {
  const d = csiAxes(ex);
  const a = (Math.atan2(dot(ez, d.e3), dot(ez, d.e2)) * 180) / Math.PI;
  const r = Math.round(a * 1e6) / 1e6;
  return Math.abs(r) < 1e-9 ? 0 : r;
}

/** A direction a CSI load names, in Stabileo's axes: local 2 is Stabileo z, local 3 is −y. */
export function csiDirection(dir: string, coordSys: string): { frame: 'global' | 'local' | 'projected'; v: Vec3 } | null {
  const d = dir.trim().toUpperCase().replace(/\s+/g, ' ');
  const projected = / ?PROJ(ECTED)?$/.test(d);
  const base = d.replace(/ ?PROJ(ECTED)?$/, '');
  const global: Record<string, Vec3> = { GRAVITY: [0, 0, -1], GRAV: [0, 0, -1], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
  const local: Record<string, Vec3> = { '1': [1, 0, 0], '2': [0, 0, 1], '3': [0, -1, 0] };
  if (global[base]) {
    if (!['', 'GLOBAL'].includes(coordSys.trim().toUpperCase()) && base !== 'GRAVITY' && base !== 'GRAV') return null;
    return { frame: projected ? 'projected' : 'global', v: global[base]! };
  }
  if (local[base] && !projected) return { frame: 'local', v: local[base]! };
  return null;
}

const CASE_TYPE: Array<[RegExp, XCaseType]> = [
  [/^(super ?dead|dead|self ?weight|superimposed)/i, 'D'], [/^roof ?live/i, 'Lr'], [/live/i, 'L'], [/^snow/i, 'S'],
  [/^wind/i, 'W'], [/^(quake|seismic|earthquake)/i, 'E'], [/^temp/i, 'T'], [/^rain/i, 'R'],
];

export function caseTypeOf(designType: string): XCaseType {
  return CASE_TYPE.find(([re]) => re.test(designType.trim()))?.[1] ?? 'other';
}

const num = (r: CsiRow | undefined, k: string): number | undefined => {
  const v = r?.[k];
  if (v === undefined || v.trim() === '') return undefined;
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};
const yes = (r: CsiRow | undefined, k: string) => /^(yes|true|y)$/i.test(r?.[k]?.trim() ?? '');
const byKey = (rs: CsiRow[], k: string) => {
  const m = new Map<string, CsiRow>();
  for (const r of rs) if (r[k] !== undefined && !m.has(r[k]!)) m.set(r[k]!, r);
  return m;
};

const STEEL_NAME = /^(A\d|S\d{3}|SS\d|Fe\s?\d|Q\d{3}|SM\d|ST\d|steel|acero|fy|gr(ade)?\s?\d)/i;
const CONCRETE_NAME = /(psi|ksi|f'?c|concrete|hormig|conc|^C\d{2}|^H\s?-?\d{2}|kg\/cm|mpa)/i;

function defaultMaterial(id: string): XMaterial {
  if (!STEEL_NAME.test(id) && CONCRETE_NAME.test(id)) return { id, name: id, kind: 'concrete', e: 25000, nu: 0.2, rho: 24 };
  return { id, name: id, kind: 'steel', e: 200000, nu: 0.3, rho: 77 };
}

const KIND: Array<[RegExp, MaterialKind]> = [[/steel|cold|rebar|tendon/i, 'steel'], [/concrete/i, 'concrete'], [/alum/i, 'aluminium'], [/masonry/i, 'masonry'], [/timber|wood/i, 'timber']];

/** Structural tables a reader does not take: each named once, so a model leaning on them is known. */
const NOT_READ = /LINK|CABLE|TENDON|SOLID|HINGE|GROUND DISPLACEMENT|ADDED MASS|PANEL ZONE|NONPRISMATIC|LOADS - (GRAVITY|ROTATE|STRAIN|PORE|WIND|DEFORMATION|TARGET|OPEN STRUCTURE)/;

export interface AssembleOptions {
  program: CsiProgram;
  file: string;
  units: CsiUnits;
  findings?: Findings;
}

export function assembleCsi(t: CsiTables, o: AssembleOptions): { model: ExchangeModel; report: ExchangeReport } {
  const f = o.findings ?? new Findings();
  const { F, L } = o.units;
  const code = (c: string) => `csi.${c}`;
  const x = emptyExchange(o.file.replace(/\.[^.]+$/, '') || o.program);
  x.source = { format: o.program, file: o.file, units: o.units.label, upAxis: 'Z' };

  for (const [name, rs] of t) if (rs.length && NOT_READ.test(name)) f.on('skipped', code('tableNotRead'), 'row', name, { table: name, count: rs.length });

  const coords = new Map<string, Vec3>();
  for (const r of rows(t, 'JOINT COORDINATES')) {
    const id = r.Joint;
    if (!id) continue;
    let p: Vec3 | null = null;
    const g = [num(r, 'GlobalX'), num(r, 'GlobalY'), num(r, 'GlobalZ')];
    if (g.every((v) => v !== undefined)) p = g as Vec3;
    else if ((r.CoordSys ?? 'GLOBAL').toUpperCase() === 'GLOBAL' && (r.CoordType ?? 'Cartesian').toLowerCase() === 'cartesian') {
      const c = [num(r, 'XorR') ?? num(r, 'X'), num(r, 'Y'), num(r, 'Z')];
      if (c.every((v) => v !== undefined)) p = c as Vec3;
    }
    if (!p) { f.on('skipped', code('jointSystem'), 'node', id); continue; }
    const at: Vec3 = [p[0] * L, p[1] * L, p[2] * L];
    coords.set(id, at);
    x.nodes.push({ id, x: at[0], y: at[1], z: at[2] });
  }

  const general = byKey(rows(t, 'MATERIAL PROPERTIES 01 - GENERAL'), 'Material');
  const mech = byKey(rows(t, 'MATERIAL PROPERTIES 02 - BASIC MECHANICAL PROPERTIES'), 'Material');
  const steel = byKey(rows(t, 'MATERIAL PROPERTIES 03A - STEEL DATA'), 'Material');
  const concrete = byKey(rows(t, 'MATERIAL PROPERTIES 03B - CONCRETE DATA'), 'Material');
  const alum = byKey(rows(t, 'MATERIAL PROPERTIES 03C - ALUMINUM DATA'), 'Material');
  const cold = byKey(rows(t, 'MATERIAL PROPERTIES 03D - COLD FORMED DATA'), 'Material');
  const materials = new Map<string, XMaterial>();
  const stress = (v: number | undefined) => (v === undefined ? undefined : (v * F) / (L * L) / 1000);
  for (const id of new Set([...general.keys(), ...mech.keys()])) {
    const g = general.get(id), m = mech.get(id);
    const type = g?.Type ?? '';
    const e = stress(num(m, 'E1') ?? num(g, 'E1'));
    const kind = KIND.find(([re]) => re.test(type))?.[1] ?? (e && e >= 150000 ? 'steel' : 'other');
    if (!e || e <= 0) { f.on('approximated', code('materialDefaults'), 'row', id, { name: id }); materials.set(id, { ...defaultMaterial(id), name: id }); continue; }
    const w = num(m, 'UnitWeight') ?? num(g, 'UnitWeight');
    const a = num(m, 'A1') ?? num(g, 'A1');
    const strong = steel.get(id) ?? alum.get(id) ?? cold.get(id);
    materials.set(id, {
      id, name: id, kind, e, nu: num(m, 'U12') ?? num(g, 'U12') ?? (kind === 'concrete' ? 0.2 : 0.3),
      rho: w !== undefined ? (w * F) / L ** 3 : 0,
      ...(num(strong, 'Fy') ? { fy: stress(num(strong, 'Fy')) } : {}),
      ...(num(strong, 'Fu') ? { fu: stress(num(strong, 'Fu')) } : {}),
      ...(num(concrete.get(id), 'Fc') ? { fc: stress(num(concrete.get(id), 'Fc')) } : {}),
      ...(a ? { alpha: o.units.fahrenheit ? a * 1.8 : a } : {}),
    });
  }
  const material = (id: string | undefined): XMaterial | null => {
    if (!id) return null;
    let m = materials.get(id);
    if (!m) {
      m = defaultMaterial(id);
      materials.set(id, m);
      f.on('approximated', code('materialDefaults'), 'row', id, { name: id });
    }
    return m;
  };

  const sections = new Map<string, XSection & { material?: string }>();
  for (const r of rows(t, 'FRAME SECTION PROPERTIES 01 - GENERAL')) {
    const id = r.SectionName;
    if (!id) continue;
    const s = frameSection(id, r, L, f, code);
    if (s) sections.set(id, { ...s, ...(r.Material ? { material: r.Material } : {}) });
  }

  const frameMods = byKey(rows(t, 'FRAME PROPERTY MODIFIERS'), 'Frame');
  const derived = new Map<string, XSection & { material?: string }>();
  const sectionFor = (frame: string, base: XSection & { material?: string }): XSection & { material?: string } => {
    const m = frameMods.get(frame);
    const k = [num(m, 'AMod') ?? 1, num(m, 'I33Mod') ?? 1, num(m, 'I22Mod') ?? 1, num(m, 'JMod') ?? 1];
    if (k.every((v) => v === 1)) return base;
    const key = `${base.id}*${k.join('/')}`;
    let d = derived.get(key);
    if (!d) {
      d = modified({ ...base, id: key, name: `${base.name} (${k.join(', ')})` }, k);
      derived.set(key, d);
    }
    return d;
  };

  const assignment = byKey(rows(t, 'FRAME SECTION ASSIGNMENTS'), 'Frame');
  const axes = byKey(rows(t, 'FRAME LOCAL AXES ASSIGNMENTS 1 - TYPICAL'), 'Frame');
  const releases = byKey(rows(t, 'FRAME RELEASE ASSIGNMENTS 1 - GENERAL'), 'Frame');
  const offsets = byKey(rows(t, 'FRAME OFFSET ALONG LENGTH ASSIGNMENTS'), 'Frame');
  const insertion = byKey(rows(t, 'FRAME INSERTION POINT ASSIGNMENTS'), 'Frame');
  const limits = byKey(rows(t, 'FRAME TENSION AND COMPRESSION LIMITS'), 'Frame');
  const lengths = new Map<string, number>(), rigid = new Map<string, RigidSpan | null>();
  const usedSections = new Map<string, XSection & { material?: string }>();

  for (const r of rows(t, 'CONNECTIVITY - FRAME')) {
    const id = r.Frame, i = r.JointI, j = r.JointJ;
    if (!id || !i || !j) continue;
    const a = coords.get(i), b = coords.get(j);
    if (!a || !b) { f.on('skipped', code('unknownJoint'), 'member', id); continue; }
    const len = norm(sub(b, a));
    if (len < 1e-9) { f.on('skipped', code('zeroLength'), 'member', id); continue; }
    const as = assignment.get(id);
    const base = as ? sections.get(as.AnalSect ?? as.DesignSect ?? '') : undefined;
    if (!base) { f.on('skipped', code('noSection'), 'member', id); continue; }
    const sec = sectionFor(id, base);
    usedSections.set(sec.id, sec);
    const matId = as?.MatProp && as.MatProp !== 'Default' ? as.MatProp : base.material;
    const mat = material(matId) ?? material('Default')!;
    if (yes(r, 'IsCurved')) f.on('approximated', code('curved'), 'member', id);
    const ex = unit(sub(b, a));
    const ax = axes.get(id);
    if (yes(ax, 'AdvanceAxes')) f.on('approximated', code('advancedAxes'), 'member', id);
    const roll = rollFromCsi(ex, num(ax, 'Angle') ?? 0);
    const rel = releases.get(id);
    const end = (e: 'I' | 'J'): XRelease | undefined => {
      if (!rel) return undefined;
      const out: XRelease = {};
      if (yes(rel, `T${e}`)) out.t = true;
      if (yes(rel, `M3${e}`)) out.my = true;
      if (yes(rel, `M2${e}`)) out.mz = true;
      if (['P', 'V2', 'V3'].some((d) => yes(rel, `${d}${e}`))) f.on('skipped', code('forceRelease'), 'member', id);
      return Object.keys(out).length ? out : undefined;
    };
    const releaseI = end('I'), releaseJ = end('J');
    if (rel && yes(rel, 'PartialFix')) f.on('approximated', code('partialRelease'), 'member', id);
    const off = offsets.get(id);
    let offset: { frame: 'local'; i?: Vec3; j?: Vec3 } | undefined;
    if (off) {
      if ((off.Type ?? 'User').toLowerCase() === 'auto') f.on('approximated', code('autoOffsets'), 'member', id);
      else {
        const k = num(off, 'RigidFactor') ?? 0;
        const li = (num(off, 'LengthI') ?? 0) * L * k, lj = (num(off, 'LengthJ') ?? 0) * L * k;
        if ((li > 0 || lj > 0) && li + lj < len) offset = { frame: 'local', ...(li > 0 ? { i: [li, 0, 0] as Vec3 } : {}), ...(lj > 0 ? { j: [-lj, 0, 0] as Vec3 } : {}) };
      }
    }
    const ins = insertion.get(id);
    if (ins && (!/^10\b/.test(ins.CardinalPt ?? '10') || ['JtOffsetX1', 'JtOffsetY1', 'JtOffsetZ1', 'JtOffsetX2', 'JtOffsetY2', 'JtOffsetZ2', 'Offset1I', 'Offset2I', 'Offset1J', 'Offset2J'].some((k) => (num(ins, k) ?? 0) !== 0))) {
      f.on('approximated', code('insertionPoint'), 'member', id);
    }
    const lim = limits.get(id);
    let behaviour: 'tension' | 'compression' | undefined;
    if (lim) {
      if (yes(lim, 'CompLimit') && (num(lim, 'Compression') ?? num(lim, 'CompLimitVal') ?? 0) === 0) behaviour = 'tension';
      else if (yes(lim, 'TensLimit') && (num(lim, 'Tension') ?? num(lim, 'TensLimitVal') ?? 0) === 0) behaviour = 'compression';
      else if (yes(lim, 'CompLimit') || yes(lim, 'TensLimit')) f.on('approximated', code('limits'), 'member', id);
    }
    lengths.set(id, len);
    x.members.push({
      id, i, j, section: sec.id, material: mat.id, kind: 'frame',
      ...(roll ? { roll } : {}), ...(releaseI ? { releaseI } : {}), ...(releaseJ ? { releaseJ } : {}),
      ...(offset ? { offset } : {}), ...(behaviour ? { behaviour } : {}),
    });
    if (offset) rigid.set(id, rigidSpan(x.members[x.members.length - 1]!, a, b));
  }
  x.sections = [...usedSections.values()].map(({ material: _m, ...s }) => s as XSection);

  const areaConn = new Map<string, string[]>();
  for (const r of rows(t, 'CONNECTIVITY - AREA')) {
    if (!r.Area) continue;
    const joints: string[] = [];
    for (let k = 1; r[`Joint${k}`] !== undefined; k++) joints.push(r[`Joint${k}`]!);
    areaConn.set(r.Area, joints);
  }
  const areaSections = byKey(rows(t, 'AREA SECTION PROPERTIES'), 'Section');
  const areaAssign = byKey(rows(t, 'AREA SECTION ASSIGNMENTS'), 'Area');
  const meshed = new Set(rows(t, 'AREA AUTO MESH ASSIGNMENTS').filter((r) => r.MeshType && !/^no/i.test(r.MeshType)).map((r) => r.Area!));
  const shells = new Set<string>();
  const loadOnly = new Map<string, Vec3[]>();
  const panels = new Map<string, XPanel>();
  const shellRows = new Map<string, { joints: string[]; material: string; thickness: number }>();
  for (const [id, joints] of areaConn) {
    const pts = joints.map((j) => coords.get(j));
    if (pts.some((p) => !p)) { f.on('skipped', code('unknownJoint'), 'shell', id); continue; }
    const as = areaAssign.get(id);
    const secName = as?.Section ?? '';
    const sec = areaSections.get(secName);
    const type = `${sec?.AreaType ?? ''} ${sec?.Type ?? ''}`.toLowerCase();
    const floor = yes(as, 'Floor');
    if (!sec || /none/.test(type) || secName.toLowerCase() === 'none' || (floor && /deck|membrane/.test(type))) {
      if (floor) f.on('approximated', 'etabs.floorAsLoads', 'shell', id);
      else if (!sec && secName.toLowerCase() !== 'none') f.on('skipped', code('areaNoSection'), 'shell', id);
      loadOnly.set(id, pts as Vec3[]);
      continue;
    }
    if (!/shell|plate|membrane/.test(type)) { f.on('skipped', code('areaKind'), 'shell', id, { kind: sec.AreaType ?? '' }); continue; }
    const th = (num(sec, 'Thickness') ?? num(sec, 'BendThick') ?? 0) * L;
    if (!(th > 0)) { f.on('skipped', code('noThickness'), 'shell', id); continue; }
    if (/membrane/.test(type)) f.on('approximated', code('membrane'), 'shell', id);
    else if (/plate/.test(type)) f.on('approximated', code('plate'), 'shell', id);
    else if (/layer|nonlinear/.test(type)) f.on('approximated', code('layered'), 'shell', id);
    const matId = as?.MatProp && as.MatProp !== 'Default' ? as.MatProp : sec.Material;
    const mat = material(matId) ?? material('Default')!;
    if (o.program === 'etabs' || meshed.has(id)) {
      panels.set(id, { id, outline: pts as Vec3[], thickness: th, material: mat.id });
      shellRows.set(id, { joints, material: mat.id, thickness: th });
      continue;
    }
    if (joints.length < 3 || joints.length > 4) { f.on('skipped', code('areaJoints'), 'shell', id, { count: joints.length }); continue; }
    shells.add(id);
    x.shells.push({ id, nodes: joints, material: mat.id, thickness: th });
  }

  const jointAxes = new Set(rows(t, 'JOINT LOCAL AXES ASSIGNMENTS 1 - TYPICAL').filter((r) => ['AngleA', 'AngleB', 'AngleC'].some((k) => (num(r, k) ?? 0) !== 0)).map((r) => r.Joint!));
  const supports = new Map<string, { fixed: Record<Dof, boolean>; springs?: Partial<Record<Dof, number>> }>();
  const CSI_DOF: Record<string, Dof> = { U1: 'tx', U2: 'ty', U3: 'tz', R1: 'rx', R2: 'ry', R3: 'rz' };
  for (const r of rows(t, 'JOINT RESTRAINT ASSIGNMENTS')) {
    if (!r.Joint || !coords.has(r.Joint)) continue;
    const fixed = Object.fromEntries(DOFS.map((d) => [d, false])) as Record<Dof, boolean>;
    for (const [k, d] of Object.entries(CSI_DOF)) fixed[d] = yes(r, k);
    if (!DOFS.some((d) => fixed[d])) continue;
    if (jointAxes.has(r.Joint)) f.on('approximated', code('jointLocal'), 'node', r.Joint);
    supports.set(r.Joint, { fixed });
  }
  for (const r of rows(t, 'JOINT SPRING ASSIGNMENTS 1 - UNCOUPLED')) {
    if (!r.Joint || !coords.has(r.Joint)) continue;
    if (jointAxes.has(r.Joint) || !['', 'GLOBAL', 'LOCAL'].includes((r.CoordSys ?? '').toUpperCase())) f.on('approximated', code('jointLocal'), 'node', r.Joint);
    const s = supports.get(r.Joint) ?? { fixed: Object.fromEntries(DOFS.map((d) => [d, false])) as Record<Dof, boolean> };
    const springs: Partial<Record<Dof, number>> = { ...s.springs };
    for (const [k, d] of Object.entries(CSI_DOF)) {
      const v = num(r, k);
      if (v && v > 0 && !s.fixed[d]) springs[d] = v * (k.startsWith('U') ? F / L : F * L);
    }
    if (Object.keys(springs).length) supports.set(r.Joint, { ...s, springs });
  }
  x.supports = [...supports].map(([node, s]) => ({ node, ...s }));

  const patterns = rows(t, 'LOAD PATTERN DEFINITIONS');
  const patternNames = new Set<string>();
  for (const r of patterns) {
    const id = r.LoadPat;
    if (!id || patternNames.has(id)) continue;
    patternNames.add(id);
    const sw = num(r, 'SelfWtMult') ?? 0;
    x.loadCases.push({ id, name: id, type: caseTypeOf(r.DesignType ?? ''), ...(sw ? { selfWeight: { axis: 'Z', factor: -sw } } : {}) });
  }

  const caseDefs = byKey(rows(t, 'LOAD CASE DEFINITIONS'), 'Case');
  const caseLoads = new Map<string, CsiRow[]>();
  for (const r of rows(t, 'CASE - STATIC 1 - LOAD ASSIGNMENTS')) {
    if (!r.Case) continue;
    caseLoads.set(r.Case, [...(caseLoads.get(r.Case) ?? []), r]);
  }
  let pdelta = false;
  const expandCase = (name: string): Array<{ case: string; factor: number }> | null => {
    const def = caseDefs.get(name);
    if (!def) return patternNames.has(name) && !caseDefs.size ? [{ case: name, factor: 1 }] : patternNames.has(name) && !caseLoads.has(name) ? [{ case: name, factor: 1 }] : null;
    const type = (def.Type ?? '').toLowerCase();
    if (!/static/.test(type)) return null;
    if (/non/.test(type)) { pdelta = true; f.on('approximated', code('nonlinearCase'), 'load', name); }
    const out: Array<{ case: string; factor: number }> = [];
    for (const r of caseLoads.get(name) ?? []) {
      if (!/pattern/i.test(r.LoadType ?? 'Load pattern')) { f.on('skipped', code('accelLoad'), 'load', name); continue; }
      if (r.LoadName && patternNames.has(r.LoadName)) out.push({ case: r.LoadName, factor: num(r, 'LoadSF') ?? 1 });
    }
    if (!caseLoads.has(name) && patternNames.has(name)) out.push({ case: name, factor: 1 });
    return out;
  };

  const comboRows = new Map<string, CsiRow[]>();
  for (const r of rows(t, 'COMBINATION DEFINITIONS')) {
    if (!r.ComboName) continue;
    comboRows.set(r.ComboName, [...(comboRows.get(r.ComboName) ?? []), r]);
  }
  const expanding = new Set<string>();
  const expandCombo = (name: string): Array<{ case: string; factor: number }> | null => {
    const rs = comboRows.get(name)!;
    const type = rs.find((r) => r.ComboType)?.ComboType ?? 'Linear Add';
    if (!/linear add/i.test(type)) { f.on('skipped', code('comboKind'), 'load', name, { name, kind: type }); return null; }
    if (expanding.has(name)) return null;
    expanding.add(name);
    const out = new Map<string, number>();
    let lost = false;
    for (const r of rs) {
      const item = r.CaseName ?? r.ComboCase;
      if (!item) continue;
      const sf = num(r, 'ScaleFactor') ?? 1;
      const nested = /combo/i.test(r.CaseType ?? '') || (comboRows.has(item) && !caseDefs.has(item));
      const parts = nested && comboRows.has(item) ? expandCombo(item) : expandCase(item);
      if (!parts) { lost = true; f.on('skipped', code('caseKind'), 'load', `${name}: ${item}`); continue; }
      for (const p of parts) out.set(p.case, (out.get(p.case) ?? 0) + sf * p.factor);
    }
    expanding.delete(name);
    if (lost && !out.size) return null;
    return [...out].filter(([, k]) => k !== 0).map(([c, k]) => ({ case: c, factor: k }));
  };
  for (const [name, def] of caseDefs) {
    const parts = /static/i.test(def.Type ?? '') ? expandCase(name) : null;
    if (!parts || (parts.length === 1 && parts[0]!.case === name && parts[0]!.factor === 1) || !parts.length) continue;
    x.combinations.push({ id: `case:${name}`, name, factors: parts });
  }
  for (const name of comboRows.keys()) {
    const parts = expandCombo(name);
    if (parts?.length) x.combinations.push({ id: name, name, factors: parts });
  }
  if (pdelta) x.analysis = { pdelta: true, combinations: 'solveEach' };

  const loads: XLoad[] = [];
  const panelLoads: PanelLoad[] = [];
  const normalOfPanel = (id: string): Vec3 => { const n = newellNormal(panels.get(id)!.outline); const k = norm(n) || 1; return [n[0] / k, n[1] / k, n[2] / k]; };
  const caseOk = (pat: string | undefined, at: string) => {
    if (pat && patternNames.has(pat)) return true;
    f.on('skipped', code('loadNoCase'), 'load', at);
    return false;
  };
  for (const r of rows(t, 'JOINT LOADS - FORCE')) {
    if (!r.Joint || !coords.has(r.Joint) || !caseOk(r.LoadPat, r.Joint)) continue;
    if (!['', 'GLOBAL'].includes((r.CoordSys ?? '').toUpperCase()) && (jointAxes.has(r.Joint) || (r.CoordSys ?? '').toUpperCase() !== 'LOCAL')) { f.on('skipped', code('loadSystem'), 'load', r.Joint); continue; }
    const v = ['F1', 'F2', 'F3', 'M1', 'M2', 'M3'].map((k) => num(r, k) ?? 0);
    if (v.every((q) => q === 0)) continue;
    loads.push({ kind: 'nodal', case: r.LoadPat!, node: r.Joint, f: [v[0]! * F, v[1]! * F, v[2]! * F], m: [v[3]! * F * L, v[4]! * F * L, v[5]! * F * L] });
  }
  for (const r of rows(t, 'FRAME LOADS - DISTRIBUTED')) {
    const len = r.Frame ? lengths.get(r.Frame) : undefined;
    if (len === undefined || !caseOk(r.LoadPat, r.Frame!)) continue;
    if (/moment/i.test(r.Type ?? '')) { f.on('skipped', code('lineMoment'), 'load', r.Frame!); continue; }
    const d = csiDirection(r.Dir ?? 'Gravity', r.CoordSys ?? 'GLOBAL');
    if (!d) { f.on('skipped', code('loadSystem'), 'load', r.Frame!); continue; }
    const absolute = /abs/i.test(r.DistType ?? '');
    let a = absolute ? (num(r, 'AbsDistA') ?? 0) * L : (num(r, 'RelDistA') ?? 0) * len;
    let b = absolute ? (num(r, 'AbsDistB') ?? 0) * L : (num(r, 'RelDistB') ?? 1) * len;
    if (b < a) [a, b] = [b, a];
    a = Math.max(0, Math.min(len, a)); b = Math.max(a, Math.min(len, b));
    if (b - a < 1e-9) continue;
    const qa = (num(r, 'FOverLA') ?? 0) * F / L, qb = (num(r, 'FOverLB') ?? num(r, 'FOverLA') ?? 0) * F / L;
    if (qa === 0 && qb === 0) continue;
    const whole = a < 1e-9 && Math.abs(b - len) < 1e-9 * Math.max(1, len);
    loads.push(...fromJoint({ kind: 'memberLine', case: r.LoadPat!, member: r.Frame!, frame: d.frame, q1: scale(d.v, qa), q2: scale(d.v, qb), ...(whole ? {} : { a, b }) }, rigid.get(r.Frame!)));
  }
  for (const r of rows(t, 'FRAME LOADS - POINT')) {
    const len = r.Frame ? lengths.get(r.Frame) : undefined;
    if (len === undefined || !caseOk(r.LoadPat, r.Frame!)) continue;
    const d = csiDirection(r.Dir ?? 'Gravity', r.CoordSys ?? 'GLOBAL');
    if (!d) { f.on('skipped', code('loadSystem'), 'load', r.Frame!); continue; }
    const a = Math.max(0, Math.min(len, /abs/i.test(r.DistType ?? '') ? (num(r, 'AbsDist') ?? 0) * L : (num(r, 'RelDist') ?? 0) * len));
    const frame = d.frame === 'local' ? 'local' : 'global';
    if (/moment/i.test(r.Type ?? '')) {
      const m = (num(r, 'Moment') ?? num(r, 'Force') ?? 0) * F * L;
      if (m) loads.push(...fromJoint({ kind: 'memberPoint', case: r.LoadPat!, member: r.Frame!, frame, p: [0, 0, 0], m: scale(d.v, m), a }, rigid.get(r.Frame!)));
      continue;
    }
    const p = (num(r, 'Force') ?? 0) * F;
    if (p) loads.push(...fromJoint({ kind: 'memberPoint', case: r.LoadPat!, member: r.Frame!, frame, p: scale(d.v, p), a }, rigid.get(r.Frame!)));
  }
  for (const r of rows(t, 'FRAME LOADS - TEMPERATURE')) {
    if (!r.Frame || !lengths.has(r.Frame) || !caseOk(r.LoadPat, r.Frame)) continue;
    if (!/^temp/i.test(r.Type ?? 'Temperature')) { f.on('skipped', code('temperatureGradient'), 'load', r.Frame); continue; }
    const dt = (num(r, 'Temp') ?? num(r, 'Value') ?? 0) * (o.units.fahrenheit ? 5 / 9 : 1);
    if (dt) loads.push({ kind: 'memberTemperature', case: r.LoadPat!, member: r.Frame, dt });
  }
  const outlines = new Map<string, Vec3[]>();
  for (const [id, joints] of areaConn) {
    const pts = joints.map((j) => coords.get(j));
    if (pts.every(Boolean)) outlines.set(id, pts as Vec3[]);
  }
  const toArea = (id: string, pat: string, d: { frame: string; v: Vec3 }, q: number, oneWay: boolean) => {
    const outline = outlines.get(id);
    if (!outline) return;
    if (d.frame !== 'global') { f.on('skipped', code('areaLocal'), 'load', id); return; }
    loads.push({ kind: 'area', case: pat, outline, f: scale(d.v, q), ...(oneWay ? { distribution: 'oneWay' as const } : {}) });
  };
  for (const r of rows(t, 'AREA LOADS - UNIFORM')) {
    if (!r.Area || !outlines.has(r.Area) || !caseOk(r.LoadPat, r.Area)) continue;
    const q = (num(r, 'UnifLoad') ?? 0) * F / (L * L);
    if (!q) continue;
    const d = csiDirection(r.Dir ?? 'Gravity', r.CoordSys ?? 'GLOBAL');
    if (!d || d.frame === 'projected') { f.on('skipped', code('loadSystem'), 'load', r.Area); continue; }
    if (panels.has(r.Area)) {
      if (d.frame === 'local' && r.Dir?.trim() !== '3') { f.on('skipped', code('areaInPlane'), 'load', r.Area); continue; }
      panelLoads.push({ case: r.LoadPat!, panel: r.Area, frame: 'global', q, dir: d.frame === 'local' ? normalOfPanel(r.Area) : d.v });
      continue;
    }
    if (!shells.has(r.Area)) {
      if (loadOnly.has(r.Area)) toArea(r.Area, r.LoadPat!, d, q, false);
      continue;
    }
    if (d.frame === 'local') {
      if (d.v[1] === 0 && d.v[2] === 0) { f.on('skipped', code('areaInPlane'), 'load', r.Area); continue; }
      const dir = r.Dir?.trim();
      if (dir !== '3') { f.on('skipped', code('areaInPlane'), 'load', r.Area); continue; }
      loads.push({ kind: 'shellPressure', case: r.LoadPat!, shell: r.Area, frame: 'local', q });
      continue;
    }
    loads.push({ kind: 'shellPressure', case: r.LoadPat!, shell: r.Area, frame: 'global', q, dir: d.v });
  }
  for (const r of rows(t, 'AREA LOADS - UNIFORM TO FRAME')) {
    if (!r.Area || !outlines.has(r.Area) || !caseOk(r.LoadPat, r.Area)) continue;
    const q = (num(r, 'UnifLoad') ?? 0) * F / (L * L);
    const d = csiDirection(r.Dir ?? 'Gravity', r.CoordSys ?? 'GLOBAL');
    if (!q) continue;
    if (!d) { f.on('skipped', code('loadSystem'), 'load', r.Area); continue; }
    toArea(r.Area, r.LoadPat!, d, q, /one/i.test(r.DistType ?? ''));
  }
  for (const r of rows(t, 'AREA LOADS - SURFACE PRESSURE')) {
    if (!r.Area || !(shells.has(r.Area) || panels.has(r.Area)) || !caseOk(r.LoadPat, r.Area)) continue;
    const p = (num(r, 'Pressure') ?? 0) * F / (L * L);
    const face = (r.Face ?? '').toLowerCase();
    if (!p) continue;
    if (face !== 'top' && face !== 'bottom') { f.on('skipped', code('edgePressure'), 'load', r.Area); continue; }
    if (panels.has(r.Area)) panelLoads.push({ case: r.LoadPat!, panel: r.Area, frame: 'global', q: face === 'top' ? -p : p, dir: normalOfPanel(r.Area) });
    else loads.push({ kind: 'shellPressure', case: r.LoadPat!, shell: r.Area, frame: 'local', q: face === 'top' ? -p : p });
  }
  x.loads = loads;

  if (panels.size) {
    const r = meshIntoModel(x, [...panels.values()], panelLoads);
    if (r.meshed.size) f.approximated('interop.panelsMeshed', { count: r.meshed.size, elements: [...r.meshed.values()].reduce((s, l) => s + l.length, 0) });
    for (const id of [...r.refused, ...r.loose]) {
      const row = shellRows.get(id)!;
      if (row.joints.length > 4) { f.on('skipped', code('areaJoints'), 'shell', id, { count: row.joints.length }); continue; }
      f.on('approximated', code(r.refused.includes(id) ? 'panelRefused' : 'panelLoose'), 'shell', id);
      x.shells.push({ id, nodes: row.joints, material: row.material, thickness: row.thickness });
      for (const l of panelLoads) if (l.panel === id) x.loads.push({ kind: 'shellPressure', case: l.case, shell: id, frame: 'global', q: l.q, ...(l.dir ? { dir: l.dir } : {}) });
    }
  }
  const usedMaterials = new Set([...x.members.map((m) => m.material), ...x.shells.map((s) => s.material)]);
  x.materials = [...materials.values()].filter((m) => usedMaterials.has(m.id));

  const used = new Set([...x.members.flatMap((m) => [m.i, m.j]), ...x.shells.flatMap((s) => s.nodes), ...x.supports.map((s) => s.node), ...loads.flatMap((l) => (l.kind === 'nodal' ? [l.node] : []))]);
  const unused = x.nodes.filter((n) => !used.has(n.id)).length;
  if (unused) f.approximated(code('unusedJoints'), { count: unused });
  const diaphragms = csiDiaphragms(t, x, f, code).map((d) => ({ ...d, nodes: d.nodes.filter((n) => used.has(n)) })).filter((d) => d.nodes.length >= 2);
  x.nodes = x.nodes.filter((n) => used.has(n.id));
  if (diaphragms.length) x.diaphragms = diaphragms;
  const mass = csiMass(t, x, f, code);
  if (mass) x.mass = mass;
  const levels = csiLevels(t, L);
  if (levels) x.levels = levels;

  return { model: x, report: { format: o.program, findings: f.list, counts: countsOf(x) } };
}

/** Every frame section the tables define, used or not: what a program already has to assign. */
export function definedSections(t: CsiTables, units: CsiUnits): XSection[] {
  const f = new Findings();
  return rows(t, 'FRAME SECTION PROPERTIES 01 - GENERAL').flatMap((r) => (r.SectionName ? [frameSection(r.SectionName, r, units.L, f, (c) => c)] : [])).filter((s): s is XSection => !!s);
}

function modified(s: XSection & { material?: string }, k: number[]): XSection & { material?: string } {
  const { catalogue: _c, ...rest } = s;
  return { ...rest, a: s.a * k[0]!, iy: s.iy * k[1]!, iz: s.iz * k[2]!, ...(s.j !== undefined ? { j: s.j * k[3]! } : {}) };
}

/** Tees, channels, angles and lipped cold-formed channels by their plates, when the file gives no properties. */
function thinWalled(id: string, shape: string, d: { t3?: number; t2?: number; tf?: number; tw?: number; lip?: number }): XSection | null {
  const { t3: h, t2: b } = d;
  if (!h || !b) return null;
  if (/cold formed c|cold formed channel/.test(shape)) {
    const t = d.tw ?? d.tf;
    if (!t) return null;
    const lip = d.lip ?? 0;
    const parts = [
      { y: t / 2, z: 0, w: t, h },
      { y: b / 2, z: h / 2 - t / 2, w: b - t, h: t }, { y: b / 2, z: -h / 2 + t / 2, w: b - t, h: t },
      ...(lip > t ? [{ y: b - t / 2, z: h / 2 - t - (lip - t) / 2, w: t, h: lip - t }, { y: b - t / 2, z: -h / 2 + t + (lip - t) / 2, w: t, h: lip - t }] : []),
    ];
    return rectanglesSection(id, id, 'U', parts, { b, h, tw: t, tf: t });
  }
  const tf = d.tf ?? d.tw, tw = d.tw ?? d.tf;
  if (!tf || !tw) return null;
  if (/tee/.test(shape)) return rectanglesSection(id, id, 'T', [{ y: 0, z: h / 2 - tf / 2, w: b, h: tf }, { y: 0, z: -tf / 2, w: tw, h: h - tf }], { b, h, tf, tw });
  if (/channel/.test(shape)) return rectanglesSection(id, id, 'U', [{ y: tw / 2, z: 0, w: tw, h }, { y: (b + tw) / 2, z: h / 2 - tf / 2, w: b - tw, h: tf }, { y: (b + tw) / 2, z: -h / 2 + tf / 2, w: b - tw, h: tf }], { b, h, tf, tw });
  if (/^angle|steel angle/.test(shape)) return rectanglesSection(id, id, 'L', [{ y: tw / 2, z: h / 2, w: tw, h }, { y: (b + tw) / 2, z: tf / 2, w: b - tw, h: tf }], { b, h, tf, tw });
  return null;
}

const SHAPE_OF: Array<[RegExp, XShape]> = [[/channel|cold formed c/, 'U'], [/double angle|angle/, 'L'], [/tee/, 'T']];

/**
 * A frame section from its row: the catalogue profile it names, else its dimensions, with the
 * file's own properties where given. Its shear areas are the row's, a zero one meaning the program
 * leaves shear deformation out in that plane; a row that gives none has the program's default,
 * the areas of its shape.
 */
export function frameSection(id: string, r: CsiRow, L: number, f: Findings, code: (c: string) => string): XSection | null {
  const s = sectionOfRow(id, r, L, f, code);
  if (!s) return null;
  const given = r.AS2 !== undefined || r.AS3 !== undefined;
  const geo = given ? null : shapeShearAreas(s);
  const as2 = (given ? (num(r, 'AS2') ?? 0) * L * L : geo?.asy ?? 0) * (num(r, 'A2Mod') ?? 1);
  const as3 = (given ? (num(r, 'AS3') ?? 0) * L * L : geo?.asz ?? 0) * (num(r, 'A3Mod') ?? 1);
  const { asy: _y, asz: _z, ...rest } = s;
  if (!(as2 > 0) && !(as3 > 0)) return rest;
  return { ...rest, asy: as2 > 0 ? as2 : RIGID_IN_SHEAR * s.a, asz: as3 > 0 ? as3 : RIGID_IN_SHEAR * s.a };
}

/** A shear area this many times the section's area: no shear deformation to speak of, for the plane a program leaves it out of. */

function sectionOfRow(id: string, r: CsiRow, L: number, f: Findings, code: (c: string) => string): XSection | null {
  const shape = (r.Shape ?? '').toLowerCase().replace(/^(steel|concrete|aluminum|filled steel)\s+/, (m) => (m.startsWith('filled') ? 'filled ' : ''));
  const d = (k: string) => { const v = num(r, k); return v !== undefined && v > 0 ? v * L : undefined; };
  const t3 = d('t3'), t2 = d('t2'), tf = d('tf'), tw = d('tw');
  const props = {
    a: (num(r, 'Area') ?? 0) * L * L, iy: (num(r, 'I33') ?? 0) * L ** 4, iz: (num(r, 'I22') ?? 0) * L ** 4, j: (num(r, 'TorsConst') ?? 0) * L ** 4,
  };
  const hasProps = props.a > 0 && props.iy > 0 && props.iz > 0;
  const mods = [num(r, 'AMod') ?? 1, num(r, 'I3Mod') ?? 1, num(r, 'I2Mod') ?? 1, num(r, 'JMod') ?? 1];
  const finish = (s: XSection): XSection => {
    let out = s;
    if (hasProps) out = { ...out, a: props.a, iy: props.iy, iz: props.iz, ...(props.j > 0 ? { j: props.j } : {}) };
    if (mods.some((v) => v !== 1)) out = modified(out, mods);
    return out;
  };
  if (/^filled /.test(shape)) f.on('approximated', code('composite'), 'row', id, { name: id });
  for (const candidate of [r.SectInFile, r.FileSection, id].filter((v): v is string => !!v)) {
    const p = catalogueProfile(candidate);
    if (!p) continue;
    const s = catalogueSection(id, p);
    const agrees = !hasProps || Math.abs(props.a - s.a) <= 0.02 * s.a;
    if (yes(r, 'FromFile') || agrees) {
      if (!agrees) f.on('approximated', code('profileByName'), 'row', id, { name: id, profile: p.name });
      return mods.some((v) => v !== 1) ? modified({ ...s, id }, mods) : { ...s, id };
    }
  }
  const named = (s: XSection) => ({ ...s, id, name: id });
  if (/i\/wide flange|wide flange|^i$/.test(shape) && t3 && t2 && tf && tw) return finish(named(iSection(id, t3, t2, tf, tw)));
  if (/rectangular/.test(shape) && t3 && t2) return finish(named(rectangleSection(id, t2, t3)));
  if (/circle/.test(shape) && t3) return finish(named(circleSection(id, t3)));
  if (/pipe/.test(shape) && t3 && (tw ?? tf)) return finish(named(pipeSection(id, t3, (tw ?? tf)!)));
  if (/box|tube/.test(shape) && t3 && t2 && (tf ?? tw)) return finish(named(tubeSection(id, t3, t2, (tf ?? tw)!)));
  if (!hasProps) {
    const thin = thinWalled(id, shape, { t3, t2, tf, tw, lip: d('LIP') ?? d('Lip') ?? d('dis') });
    if (thin) return finish(thin);
  }
  if (/auto select/.test(shape)) { f.on('skipped', code('autoSelect'), 'row', id, { name: id }); return null; }
  if (hasProps) {
    const kind = SHAPE_OF.find(([re]) => re.test(shape))?.[1];
    const s = propertySection(id, id, { ...props, ...(t2 ? { b: t2 } : {}), ...(t3 ? { h: t3 } : {}) });
    return finish({ ...s, ...(kind ? { shape: kind } : {}), ...(tf ? { tf } : {}), ...(tw ? { tw } : {}) });
  }
  f.on('skipped', code('sectionUnread'), 'row', id, { name: `${id} (${r.Shape ?? ''})` });
  return null;
}
