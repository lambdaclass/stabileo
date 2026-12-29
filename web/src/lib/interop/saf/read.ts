import { Findings, countsOf, type ExchangeReport } from '../report';
import { emptyExchange, type Dof, type ExchangeModel, type MaterialKind, type XCaseType, type XRelease, type XSection, type Vec3 } from '../exchange';
import { cross, isVertical, norm, rollAxes, rollFor, sub, unit } from '../axes';
import { catalogueProfile, catalogueSection, circleSection, iSection, pipeSection, propertySection, rectangleSection, tubeSection } from '../sections';
import { HOT_ROLLED } from '../../data/structural-grades';
import { IMPERIAL, METRIC, type SafUnits } from './units';

/** A workbook as its sheets of rows, the first row the headers: what `xlsx` gives with `header: 1`. */
export type Sheets = Record<string, unknown[][]>;
type Row = Map<string, unknown> & { line: number };

const norm_ = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').replace(/\s*\[[^\]]*\]\s*/g, '').trim();

function table(sheets: Sheets, name: string): Row[] {
  const key = Object.keys(sheets).find((k) => k.trim().toLowerCase() === name.toLowerCase());
  const rows = key ? sheets[key]! : [];
  if (rows.length < 2) return [];
  const head = rows[0]!.map((h) => norm_(String(h ?? '')));
  return rows.slice(1).filter((r) => r.some((c) => c !== '' && c !== null && c !== undefined)).map((r, k) => {
    const m = new Map<string, unknown>() as Row;
    head.forEach((h, i) => { if (h) m.set(h, r[i]); });
    m.line = k + 2;
    return m;
  });
}

/** The Project and Model sheets: one property per row, its value in the next column. */
function transposed(sheets: Sheets, name: string): Map<string, unknown> {
  const key = Object.keys(sheets).find((k) => k.trim().toLowerCase() === name.toLowerCase());
  return new Map((key ? sheets[key]! : []).map((r) => [norm_(String(r[0] ?? '')), r[1]]));
}

const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim());
const num = (v: unknown): number | undefined => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  const s = str(v).replace(',', '.');
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};
const list = (v: unknown) => str(v).split(';').map((s) => s.trim()).filter(Boolean);
const vec = (v: unknown): Vec3 | null => {
  const m = str(v).match(/\(?\s*([-\d.eE+]+)\s*;\s*([-\d.eE+]+)\s*;\s*([-\d.eE+]+)\s*\)?/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};
const AXIS: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

const KIND: Record<string, MaterialKind> = { concrete: 'concrete', steel: 'steel', timber: 'timber', aluminium: 'aluminium', masonry: 'masonry' };

/**
 * SAF's default local axes for a member (saf.guide, StructuralCurveMember): z generally up and y
 * horizontal, as Stabileo's; a vertical member has y along global Y.
 */
export function safDefaultAxes(ex: Vec3): { y: Vec3; z: Vec3 } {
  if (isVertical(ex, [0, 0, 1])) {
    const y: Vec3 = [0, 1, 0];
    return { y, z: cross(ex, y) };
  }
  const y = unit(cross([0, 0, 1], ex));
  return { y, z: cross(ex, y) };
}

export function readSaf(sheets: Sheets, fileName = 'SAF model'): { model: ExchangeModel; report: ExchangeReport } {
  const f = new Findings();
  const x = emptyExchange(fileName.replace(/\.xlsx$/i, ''));
  x.source = { format: 'saf', file: fileName };
  const model = transposed(sheets, 'Model');
  const units: SafUnits = /imperial/i.test(str(model.get('system of units'))) ? IMPERIAL : METRIC;
  const gcs = str(model.get('global coordinate system'));
  if (gcs && !/^z vertical$/i.test(gcs)) f.blocking('saf.verticalAxis', { what: gcs });
  const L = units.length;

  const nodes = new Map<string, Vec3>();
  for (const r of table(sheets, 'StructuralPointConnection')) {
    const name = str(r.get('name'));
    const p = [num(r.get('coordinate x')), num(r.get('coordinate y')), num(r.get('coordinate z'))];
    if (!name || p.some((v) => v === undefined)) { f.add('skipped', 'saf.rowNotRead', { sheet: 'StructuralPointConnection' }, String(r.line), undefined, 'row'); continue; }
    nodes.set(name, [p[0]! * L, p[1]! * L, p[2]! * L]);
  }

  for (const r of table(sheets, 'StructuralMaterial')) {
    const name = str(r.get('name'));
    const e = num(r.get('e modulus'));
    if (!name || e === undefined) { f.add('blocking', 'saf.materialIncomplete', { name: name || '?' }, String(r.line), undefined, 'row'); continue; }
    const quality = str(r.get('quality'));
    const grade = HOT_ROLLED.find((g) => g.designation.toUpperCase() === quality.toUpperCase());
    const g = num(r.get('g modulus'));
    const nu = num(r.get('poisson coefficient')) ?? (g ? e / (2 * g) - 1 : 0.3);
    x.materials.push({
      id: name, name: quality || name, kind: KIND[str(r.get('type')).toLowerCase()] ?? 'other',
      e: e * units.modulus, nu, rho: (num(r.get('unit mass')) ?? 0) * units.mass,
      ...(num(r.get('thermal expansion')) ? { alpha: num(r.get('thermal expansion'))! * (units.imperial ? 1.8 : 1) } : {}),
      ...(grade ? { fy: grade.fy, fu: grade.fu } : {}),
    });
  }
  const materials = new Set(x.materials.map((m) => m.id));

  const sections = new Map<string, XSection>();
  const sectionMaterial = new Map<string, string>();
  for (const r of table(sheets, 'StructuralCrossSection')) {
    const name = str(r.get('name'));
    if (!name) continue;
    const section = readSection(r, name, units, f);
    if (section) sections.set(name, section);
    sectionMaterial.set(name, list(r.get('material'))[0] ?? '');
  }

  const used = new Set<string>();
  let memberCount = 0;
  for (const r of table(sheets, 'StructuralCurveMember')) {
    const name = str(r.get('name'));
    const ids = list(r.get('nodes'));
    const shape = str(r.get('geometrical shape')) || 'Line';
    if (!/^(line|polyline)$/i.test(shape) || list(r.get('segments')).some((s) => !/^line$/i.test(s))) {
      f.add('skipped', 'saf.curvedMember', {}, name, undefined, 'member');
      continue;
    }
    const sec = sections.get(str(r.get('cross section')));
    if (!sec) { f.on('blocking', 'saf.noSection', 'member', name); continue; }
    const mat = sectionMaterial.get(str(r.get('cross section'))) ?? '';
    if (!materials.has(mat)) { f.on('blocking', 'saf.noMaterial', 'member', name); continue; }
    if (ids.length < 2 || ids.some((n) => !nodes.has(n))) { f.on('skipped', 'saf.unknownNode', 'member', name); continue; }
    used.add(sec.id);
    const behaviour = str(r.get('behaviour in analysis')).toLowerCase();
    const rotation = num(r.get('lcs rotation')) ?? 0;
    const lcs = str(r.get('lcs')).toLowerCase();
    const ref: Vec3 | null = [num(r.get('coordinate x')), num(r.get('coordinate y')), num(r.get('coordinate z'))].every((v) => v !== undefined)
      ? [num(r.get('coordinate x'))!, num(r.get('coordinate y'))!, num(r.get('coordinate z'))!] : null;
    const ecc = ['analysis y eccentricity of beg node', 'analysis z eccentricity of beg node', 'analysis y eccentricity of end node', 'analysis z eccentricity of end node']
      .map((k) => (num(r.get(k)) ?? 0) * units.small);
    for (let k = 0; k + 1 < ids.length; k++) {
      const a = nodes.get(ids[k]!)!, b = nodes.get(ids[k + 1]!)!;
      const ex = unit(sub(b, a) as Vec3);
      if (!(norm(sub(b, a) as Vec3) > 0)) { f.on('skipped', 'saf.zeroLength', 'member', name); continue; }
      const axes = memberAxes(ex, lcs, ref, a, rotation, units, f, name);
      const id = ids.length > 2 ? `${name}.${k + 1}` : name;
      memberCount++;
      x.members.push({
        id, name, i: ids[k]!, j: ids[k + 1]!, section: sec.id, material: mat,
        kind: behaviour === 'axial force only' ? 'truss' : 'frame',
        ...(axes ? { roll: rollFor(ex, axes.y) } : {}),
        ...(behaviour === 'tension only' ? { behaviour: 'tension' as const } : behaviour === 'compression only' ? { behaviour: 'compression' as const } : {}),
        ...(ecc.some(Boolean) && axes ? { offset: { frame: 'local' as const, i: [0, ecc[0]!, ecc[1]!] as Vec3, j: [0, ecc[2]!, ecc[3]!] as Vec3 } } : {}),
      });
    }
  }
  const memberIds = new Set(x.members.map((m) => m.name ?? m.id));
  x.sections = [...sections.values()].filter((s) => used.has(s.id));

  const surfaces = table(sheets, 'StructuralSurfaceMember');
  if (surfaces.length) f.add('skipped', 'saf.surfaces', { count: surfaces.length });

  for (const r of table(sheets, 'StructuralPointSupport')) {
    const node = str(r.get('node'));
    if (!nodes.has(node)) { f.on('skipped', 'saf.unknownNode', 'node', node || String(r.line)); continue; }
    const fixed = {} as Record<Dof, boolean>;
    const springs: Partial<Record<Dof, number>> = {};
    const cols: Array<[Dof, string, string, number]> = [
      ['tx', 'ux', 'stiffness x', units.stiffness], ['ty', 'uy', 'stiffness y', units.stiffness], ['tz', 'uz', 'stiffness z', units.stiffness],
      ['rx', 'fix', 'stiffness fix', units.rotational], ['ry', 'fiy', 'stiffness fiy', units.rotational], ['rz', 'fiz', 'stiffness fiz', units.rotational],
    ];
    for (const [dof, col, k, scale] of cols) {
      const v = str(r.get(col)).toLowerCase();
      fixed[dof] = v === 'rigid';
      if (v.startsWith('flexible')) { const s = num(r.get(k)); if (s) springs[dof] = s * scale; }
      if (/only|non linear/.test(v)) f.on('approximated', 'saf.nonlinearSupport', 'node', node);
    }
    x.supports.push({ node, fixed, ...(Object.keys(springs).length ? { springs } : {}) });
  }

  for (const r of table(sheets, 'RelConnectsStructuralMember')) {
    const member = str(r.get('member'));
    const targets = x.members.filter((m) => (m.name ?? m.id) === member);
    if (!targets.length) { f.on('skipped', 'saf.unknownMember', 'member', member || String(r.line)); continue; }
    const rel: XRelease = {};
    const flexible: string[] = [];
    for (const [col, key] of [['fix', 't'], ['fiy', 'my'], ['fiz', 'mz']] as const) {
      const v = str(r.get(col)).toLowerCase();
      if (v === 'free') rel[key] = true;
      else if (v === 'flexible') flexible.push(col);
    }
    for (const col of ['ux', 'uy', 'uz']) if (str(r.get(col)).toLowerCase() !== 'rigid' && str(r.get(col))) flexible.push(col);
    if (flexible.length) f.on('skipped', 'saf.releaseKind', 'member', member, { what: flexible.join(' ') });
    if (!Object.keys(rel).length) continue;
    const pos = str(r.get('position')).toLowerCase();
    if (pos !== 'end') targets[0]!.releaseI = { ...targets[0]!.releaseI, ...rel };
    if (pos !== 'begin') targets.at(-1)!.releaseJ = { ...targets.at(-1)!.releaseJ, ...rel };
  }

  readLoads(sheets, x, units, f, nodes, memberIds);
  const usedNodes = new Set([...x.members.flatMap((m) => [m.i, m.j]), ...x.supports.map((s) => s.node), ...x.loads.flatMap((l) => (l.kind === 'nodal' ? [l.node] : []))]);
  const unused = [...nodes.keys()].filter((n) => !usedNodes.has(n)).length;
  if (unused) f.add('approximated', 'saf.unusedNodes', { count: unused });
  for (const [id, [X, Y, Z]] of nodes) if (usedNodes.has(id)) x.nodes.push({ id, x: X, y: Y, z: Z });
  if (!memberCount && !x.members.length) f.blocking('saf.noMembers', {});
  return { model: x, report: { format: 'saf', findings: f.list, counts: countsOf(x) } };
}

function memberAxes(ex: Vec3, lcs: string, ref: Vec3 | null, start: Vec3, rotation: number, units: SafUnits, f: Findings, name: string): { y: Vec3; z: Vec3 } | null {
  let base = safDefaultAxes(ex);
  if (ref && lcs) {
    const r: Vec3 = lcs.includes('point') ? sub([ref[0] * units.length, ref[1] * units.length, ref[2] * units.length], start) as Vec3 : ref;
    const perp = sub(r, [ex[0] * (r[0] * ex[0] + r[1] * ex[1] + r[2] * ex[2]), ex[1] * (r[0] * ex[0] + r[1] * ex[1] + r[2] * ex[2]), ex[2] * (r[0] * ex[0] + r[1] * ex[1] + r[2] * ex[2])]) as Vec3;
    if (norm(perp) > 1e-9) {
      const d = unit(perp);
      base = lcs.startsWith('z') ? { z: d, y: cross(d, ex) } : { y: d, z: cross(ex, d) };
    } else if (lcs.includes('vector') || lcs.includes('point')) f.on('approximated', 'saf.lcsParallel', 'member', name);
  }
  const r = rollAxes(base.y, base.z, rotation);
  return { y: r.ey, z: r.ez };
}

function readSection(r: Row, name: string, units: SafUnits, f: Findings): XSection | null {
  const type = str(r.get('cross-section type')).toLowerCase();
  const L2 = units.length ** 2, L4 = units.length ** 4;
  const a = num(r.get('a')), iy = num(r.get('iy')), iz = num(r.get('iz')), it = num(r.get('it'));
  const props = a !== undefined && iy !== undefined && iz !== undefined
    ? propertySection(name, name, { a: a * L2, iy: iy * L4, iz: iz * L4, j: it !== undefined ? it * L4 : undefined }) : null;
  if (type === 'manufactured') {
    const profile = str(r.get('profile'));
    const p = catalogueProfile(profile, 'any');
    if (p) {
      const s = catalogueSection(name, p);
      if (props && Math.abs(s.a - props.a) > 0.02 * props.a) f.on('approximated', 'saf.catalogueDiffers', 'row', String(r.line), { name: profile, profile: p.name });
      return s;
    }
    if (props) { f.on('approximated', 'saf.profileByProperties', 'row', String(r.line), { name: profile || name }); return props; }
    f.on('blocking', 'saf.profileUnknown', 'row', String(r.line), { name: profile || name });
    return null;
  }
  if (type === 'parametric') {
    const shape = str(r.get('shape')).toLowerCase();
    const p = list(r.get('parameters')).map((v) => Number(v.replace(',', '.')) * units.small);
    let s: XSection | null = null;
    if (shape === 'rectangle' && p.length >= 2) s = rectangleSection(name, p[1]!, p[0]!, name);
    else if (shape === 'circle' && p.length >= 1) s = circleSection(name, p[0]!, name);
    else if (shape === 'pipe' && p.length >= 2) s = pipeSection(name, p[0]!, p[1]!, name);
    else if ((shape === 'i section') && p.length >= 6 && Math.abs(p[1]! - p[2]!) < 1e-9 && Math.abs(p[3]! - p[4]!) < 1e-9) s = iSection(name, p[0]!, p[1]!, p[3]!, p[5]!, name);
    else if (shape === 'tube' && p.length >= 3) s = tubeSection(name, p[0]!, p[1]!, p[2]!, name);
    if (s) return s;
    if (props) { f.on('approximated', 'saf.shapeByProperties', 'row', String(r.line), { name: shape }); return props; }
    f.on('blocking', 'saf.shapeUnknown', 'row', String(r.line), { name: shape || name });
    return null;
  }
  if (props) { if (type) f.on('approximated', 'saf.shapeByProperties', 'row', String(r.line), { name: type }); return props; }
  f.on('blocking', 'saf.shapeUnknown', 'row', String(r.line), { name: type || name });
  return null;
}

function caseType(action: string, loadType: string, groupType: string): XCaseType {
  const t = `${loadType} ${groupType}`.toLowerCase();
  if (/self weight|permanent/.test(action.toLowerCase())) return 'D';
  if (/wind/.test(t)) return 'W';
  if (/snow/.test(t)) return 'S';
  if (/temperature/.test(t)) return 'T';
  if (/seismic/.test(t)) return 'E';
  if (/roof/.test(t)) return 'Lr';
  if (/accidental/.test(action.toLowerCase())) return 'other';
  return 'L';
}

function readLoads(sheets: Sheets, x: ExchangeModel, units: SafUnits, f: Findings, nodes: Map<string, Vec3>, members: Set<string>) {
  const groups = new Map(table(sheets, 'StructuralLoadGroup').map((r) => [str(r.get('name')), str(r.get('load type')) || str(r.get('load group type'))]));
  for (const r of table(sheets, 'StructuralLoadCase')) {
    const name = str(r.get('name'));
    if (!name) continue;
    const loadType = str(r.get('load type'));
    const action = str(r.get('action type'));
    const selfWeight = /self weight/i.test(loadType);
    x.loadCases.push({
      id: name, name: str(r.get('description')) ? `${name} ${str(r.get('description'))}` : name,
      type: selfWeight ? 'D' : caseType(action, loadType, groups.get(str(r.get('load group'))) ?? ''),
      ...(selfWeight ? { selfWeight: { axis: 'Z' as const, factor: -1 } } : {}),
    });
  }
  const cases = new Set(x.loadCases.map((c) => c.id));
  const pieces = (member: string) => x.members.filter((m) => (m.name ?? m.id) === member);
  const at = (id: string) => nodes.get(id)!;
  const len = (m: { i: string; j: string }) => norm(sub(at(m.j), at(m.i)) as Vec3);

  for (const [sheet, isMoment] of [['StructuralPointAction', false], ['StructuralPointMoment', true]] as const) for (const r of table(sheets, sheet)) {
    const lc = str(r.get('load case'));
    if (!cases.has(lc)) { f.on('skipped', 'saf.unknownCase', 'row', String(r.line)); continue; }
    const v = direction(r, 'value', 'vector (x;y;z)', isMoment ? units.force * units.length : units.force);
    if (!v) { f.on('skipped', 'saf.rowNotRead', 'row', String(r.line), { sheet }); continue; }
    const zero: Vec3 = [0, 0, 0];
    const local = /local/i.test(str(r.get('coordinate system')));
    if (/in node/i.test(str(r.get('force action')))) {
      const node = str(r.get('reference node'));
      if (!nodes.has(node)) { f.on('skipped', 'saf.unknownNode', 'node', node); continue; }
      x.loads.push({ kind: 'nodal', case: lc, node, f: isMoment ? zero : v, m: isMoment ? v : zero });
      continue;
    }
    const member = str(r.get('reference member'));
    const ps = pieces(member);
    if (!members.has(member) || !ps.length) { f.on('skipped', 'saf.unknownMember', 'member', member); continue; }
    const total = ps.reduce((s, m) => s + len(m), 0);
    const relative = /relative/i.test(str(r.get('coordinate definition')));
    const fromEnd = /end/i.test(str(r.get('origin')));
    const repeat = Math.max(1, num(r.get('repeat (n)')) ?? 1);
    const delta = (num(r.get('delta x')) ?? 0) * (relative ? total : units.length);
    for (let k = 0; k < repeat; k++) {
      let s = (num(r.get('position x')) ?? 0) * (relative ? total : units.length) + k * delta;
      if (fromEnd) s = total - s;
      let acc = 0;
      const piece = ps.find((m) => { const l = len(m); if (s <= acc + l + 1e-9) return true; acc += l; return false; });
      if (!piece) { f.on('skipped', 'saf.pointOutside', 'member', member); continue; }
      x.loads.push({ kind: 'memberPoint', case: lc, member: piece.id, frame: local ? 'local' : 'global', p: isMoment ? zero : v, ...(isMoment ? { m: v } : {}), a: Math.min(len(piece), Math.max(0, s - acc)) });
    }
  }

  for (const r of table(sheets, 'StructuralCurveAction')) {
    const lc = str(r.get('load case'));
    if (!cases.has(lc)) { f.on('skipped', 'saf.unknownCase', 'row', String(r.line)); continue; }
    if (!/on beam/i.test(str(r.get('force action')))) { f.on('skipped', 'saf.edgeLoad', 'row', String(r.line)); continue; }
    const member = str(r.get('member'));
    const ps = pieces(member);
    if (!ps.length) { f.on('skipped', 'saf.unknownMember', 'member', member); continue; }
    const v1 = direction(r, 'value 1', 'vector 1(x;y;z)', units.line);
    const trapez = /trapez/i.test(str(r.get('distribution')));
    const v2 = trapez ? direction(r, 'value 2', 'vector 2(x;y;z)', units.line) : v1;
    if (!v1 || !v2) { f.on('skipped', 'saf.rowNotRead', 'row', String(r.line), { sheet: 'StructuralCurveAction' }); continue; }
    if ((num(r.get('eccentricity ey')) ?? 0) || (num(r.get('eccentricity ez')) ?? 0)) f.on('approximated', 'saf.loadEccentricity', 'row', String(r.line));
    const local = /local/i.test(str(r.get('coordinate system')));
    const frame = local ? 'local' : /projection/i.test(str(r.get('location'))) ? 'projected' : 'global';
    const total = ps.reduce((s, m) => s + len(m), 0);
    const relative = /relative/i.test(str(r.get('coordinate definition')));
    const fromEnd = /end/i.test(str(r.get('origin')));
    const toAbs = (v: number | undefined, d: number) => (v === undefined ? d : v * (relative ? total : units.length));
    let a = toAbs(num(r.get('start point')), 0), b = toAbs(num(r.get('end point')), total);
    let w1 = v1, w2 = v2;
    if (fromEnd) [a, b, w1, w2] = [total - b, total - a, v2, v1];
    let acc = 0;
    for (const m of ps) {
      const l = len(m);
      const s0 = Math.max(a, acc), s1 = Math.min(b, acc + l);
      if (s1 - s0 > 1e-9) {
        const at_ = (s: number): Vec3 => (b - a > 1e-12 ? w1.map((q, k) => q + ((w2[k]! - q) * (s - a)) / (b - a)) as Vec3 : w1);
        const full = s0 - acc < 1e-9 && Math.abs(s1 - acc - l) < 1e-9;
        x.loads.push({ kind: 'memberLine', case: lc, member: m.id, frame, q1: at_(s0), q2: at_(s1), ...(full ? {} : { a: s0 - acc, b: s1 - acc }) });
      }
      acc += l;
    }
  }

  for (const sheet of ['StructuralSurfaceAction', 'StructuralCurveMoment', 'StructuralCurveActionThermal', 'StructuralPointActionFree', 'StructuralCurveActionFree', 'StructuralSurfaceActionFree']) {
    const rows = table(sheets, sheet);
    if (rows.length && !(sheet === 'StructuralSurfaceAction' && !table(sheets, 'StructuralSurfaceMember').length)) f.add('skipped', 'saf.sheetNotRead', { sheet, count: rows.length });
  }

  for (const r of table(sheets, 'StructuralLoadCombination')) {
    const name = str(r.get('name'));
    const factors: Array<{ case: string; factor: number }> = [];
    for (let k = 1; k <= 99; k++) {
      const lc = str(r.get(`load case name ${k}`));
      if (!lc) continue;
      if (!cases.has(lc)) { f.on('skipped', 'saf.unknownCase', 'row', String(r.line)); continue; }
      factors.push({ case: lc, factor: Number(((num(r.get(`load factor ${k}`)) ?? 1) * (num(r.get(`multiplier ${k}`)) ?? 1)).toPrecision(12)) });
    }
    if (/envelope/i.test(str(r.get('type')))) f.on('approximated', 'saf.envelopeCombination', 'row', String(r.line));
    if (str(r.get('national standard'))) f.on('skipped', 'saf.codeCombination', 'row', String(r.line), { name });
    if (factors.length) x.combinations.push({ id: name || `C${r.line}`, name: name || `C${r.line}`, factors });
  }
}

function direction(r: Row, valueKey: string, vectorKey: string, scale: number): Vec3 | null {
  const d = str(r.get('direction')).toUpperCase().replace(/^M(?=[XYZ]$)/, '');
  if (d === 'VECTOR') {
    const v = vec(r.get(vectorKey));
    return v ? [v[0] * scale, v[1] * scale, v[2] * scale] : null;
  }
  const axis = AXIS[d];
  const v = num(r.get(valueKey));
  return axis && v !== undefined ? [axis[0] * v * scale + 0, axis[1] * v * scale + 0, axis[2] * v * scale + 0] : null;
}
