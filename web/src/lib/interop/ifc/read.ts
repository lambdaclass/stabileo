import { Findings, countsOf, type ExchangeReport } from '../report';
import { emptyExchange, type Dof, type ExchangeModel, type MaterialKind, type XCaseType, type XRelease, type XSection, type Vec3 } from '../exchange';
import { cross, dot, norm, rollFor, sub, unit } from '../axes';
import { catalogueProfile, catalogueSection, circleSection, iSection, pipeSection, propertySection, rectangleSection, tubeSection } from '../sections';
import { isEnum, isRef, isTyped, parseStep, type StepEntity, type StepValue } from './step';

type Frame = { o: Vec3; x: Vec3; y: Vec3; z: Vec3 };
const IDENTITY: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const apply = (f: Frame, p: Vec3): Vec3 => [0, 1, 2].map((k) => f.o[k]! + f.x[k]! * p[0] + f.y[k]! * p[1] + f.z[k]! * p[2]) as Vec3;
const rotate = (f: Frame, v: Vec3): Vec3 => [0, 1, 2].map((k) => f.x[k]! * v[0] + f.y[k]! * v[1] + f.z[k]! * v[2]) as Vec3;
const compose = (outer: Frame, inner: Frame): Frame => ({ o: apply(outer, inner.o), x: rotate(outer, inner.x), y: rotate(outer, inner.y), z: rotate(outer, inner.z) });

const PREFIX: Record<string, number> = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 1e-3, MICRO: 1e-6 };
const KIND: Record<string, MaterialKind> = { steel: 'steel', concrete: 'concrete', timber: 'timber', wood: 'timber', aluminium: 'aluminium', aluminum: 'aluminium', masonry: 'masonry' };
const SOURCE: Record<string, XCaseType> = { DEAD_LOAD_G: 'D', COMPLETION_G1: 'D', LIVE_LOAD_Q: 'L', SNOW_S: 'S', WIND_W: 'W', EARTHQUAKE_E: 'E', TEMPERATURE_T: 'T', RAIN: 'R' };

/** An IFC4 file's structural analysis model (IfcStructuralAnalysisModel and what it holds) as the exchange model. */
export function readIfcAnalysis(text: string, fileName = 'IFC model'): { model: ExchangeModel; report: ExchangeReport } {
  const f = new Findings();
  const x = emptyExchange(fileName.replace(/\.ifc$/i, ''));
  x.source = { format: 'ifc', file: fileName };
  const ents = parseStep(text);
  const get = (v: StepValue | undefined): StepEntity | undefined => (v && isRef(v) ? ents.get(v.ref) : undefined);
  const all = (type: string) => [...ents.values()].filter((e) => e.type === type);
  const nums = (v: StepValue | undefined): number[] => (Array.isArray(v) ? v.map((q) => (typeof q === 'number' ? q : isTyped(q) && typeof q.value === 'number' ? q.value : NaN)) : []);
  const strOf = (v: StepValue | undefined) => (typeof v === 'string' ? v : '');
  const enumOf = (v: StepValue | undefined) => (v && isEnum(v) ? v.enum : '');

  const scale = { length: 1, force: 1, pressure: 1 };
  for (const u of all('IFCSIUNIT')) {
    const k = PREFIX[enumOf(u.args[2])] ?? 1;
    const type = enumOf(u.args[1]);
    if (type === 'LENGTHUNIT') scale.length = k;
    if (type === 'FORCEUNIT') scale.force = k;
    if (type === 'PRESSUREUNIT') scale.pressure = k;
  }
  for (const u of all('IFCCONVERSIONBASEDUNIT')) {
    const type = enumOf(u.args[1]);
    const factor = get(u.args[3]);
    const value = factor ? nums([factor.args[0]!])[0] : undefined;
    const base = factor ? get(factor.args[1]) : undefined;
    const baseScale = base?.type === 'IFCSIUNIT' ? (PREFIX[enumOf(base.args[2])] ?? 1) : 1;
    if (value === undefined || !Number.isFinite(value)) continue;
    if (type === 'LENGTHUNIT') scale.length = value * baseScale;
    if (type === 'FORCEUNIT') scale.force = value * baseScale;
    if (type === 'PRESSUREUNIT') scale.pressure = value * baseScale;
  }
  const L = scale.length, kN = scale.force / 1000;

  const point = (v: StepValue | undefined): Vec3 => { const p = nums(get(v)?.args[0]); return [(p[0] ?? 0), (p[1] ?? 0), (p[2] ?? 0)]; };
  const direction = (v: StepValue | undefined, d: Vec3): Vec3 => { const e = get(v); if (!e) return d; const p = nums(e.args[0]); return unit([p[0] ?? 0, p[1] ?? 0, p[2] ?? 0]); };
  const axis3 = (v: StepValue | undefined): Frame => {
    const e = get(v);
    if (!e) return IDENTITY;
    const o = point(e.args[0]);
    const z = direction(e.args[1], [0, 0, 1]);
    const xr = direction(e.args[2], Math.abs(z[0]) > 0.9 ? [0, 0, 1] : [1, 0, 0]);
    const xx = unit(sub(xr, [z[0] * dot(xr, z), z[1] * dot(xr, z), z[2] * dot(xr, z)]) as Vec3);
    return { o, x: xx, y: cross(z, xx), z };
  };
  const frames = new Map<number, Frame>();
  const placement = (v: StepValue | undefined): Frame => {
    const e = get(v);
    if (!e || e.type !== 'IFCLOCALPLACEMENT') return IDENTITY;
    if (frames.has(e.id)) return frames.get(e.id)!;
    const fr = compose(placement(e.args[0]), axis3(e.args[1]));
    frames.set(e.id, fr);
    return fr;
  };
  const items = (product: StepEntity): StepEntity[] => {
    const shape = get(product.args[6]);
    return (Array.isArray(shape?.args[2]) ? shape!.args[2] : []).flatMap((r) => {
      const rep = get(r);
      return Array.isArray(rep?.args[3]) ? rep!.args[3].map(get).filter((q): q is StepEntity => !!q) : [];
    });
  };
  const vertexPoint = (v: StepValue | undefined): Vec3 | null => { const e = get(v); return e?.type === 'IFCVERTEXPOINT' ? point(e.args[0]) : null; };
  const scaled = (p: Vec3): Vec3 => [p[0] * L, p[1] * L, p[2] * L];

  const models = all('IFCSTRUCTURALANALYSISMODEL');
  if (!models.length) { f.blocking('ifc.noAnalysisModel', {}); return { model: x, report: { format: 'ifc', findings: f.list, counts: countsOf(x) } }; }
  if (models.length > 1) f.approximated('ifc.severalModels', { count: models.length });

  const nodeOf = new Map<string, string>();
  const nodeAt = (p: Vec3, preferred?: string): string => {
    const key = p.map((v) => Math.round(v * 1e5)).join(',');
    if (!nodeOf.has(key)) {
      const id = preferred && !x.nodes.some((n) => n.id === preferred) ? preferred : `P${x.nodes.length + 1}`;
      nodeOf.set(key, id);
      x.nodes.push({ id, x: p[0], y: p[1], z: p[2] });
    }
    return nodeOf.get(key)!;
  };

  const connections = new Map<number, string>();
  for (const c of all('IFCSTRUCTURALPOINTCONNECTION')) {
    const fr = placement(c.args[5]);
    const v = items(c).find((i) => i.type === 'IFCVERTEXPOINT');
    if (!v) { f.on('skipped', 'ifc.noGeometry', 'node', strOf(c.args[2]) || `#${c.id}`); continue; }
    const id = nodeAt(scaled(apply(fr, point(v.args[0]))), strOf(c.args[2]) || undefined);
    connections.set(c.id, id);
    const cond = get(c.args[7]);
    if (cond?.type.startsWith('IFCBOUNDARYNODECONDITION')) {
      if (get(c.args[8])) f.on('approximated', 'ifc.supportAxes', 'node', id);
      const fixed = {} as Record<Dof, boolean>;
      const springs: Partial<Record<Dof, number>> = {};
      (['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as Dof[]).forEach((d, k) => {
        const val = cond.args[k + 1];
        if (val === null || val === undefined) { fixed[d] = false; return; }
        if (isTyped(val) && val.type === 'IFCBOOLEAN') { fixed[d] = val.value === true; return; }
        const n = isTyped(val) ? Number(val.value) : Number(val);
        fixed[d] = false;
        if (Number.isFinite(n) && n > 0) springs[d] = k < 3 ? (n * scale.force) / L / 1000 : (n * scale.force * L) / 1000;
      });
      if (DOF_ANY(fixed) || Object.keys(springs).length) x.supports.push({ node: id, fixed, ...(Object.keys(springs).length ? { springs } : {}) });
    }
  }

  const materialProps = new Map<number, Map<string, number>>();
  for (const mp of all('IFCMATERIALPROPERTIES')) {
    const m = get(mp.args[3]);
    if (!m) continue;
    const props = materialProps.get(m.id) ?? new Map<string, number>();
    for (const p of Array.isArray(mp.args[2]) ? mp.args[2] : []) {
      const e = get(p);
      if (e?.type === 'IFCPROPERTYSINGLEVALUE') { const v = e.args[2]; const n = isTyped(v!) ? Number(v.value) : Number(v); if (Number.isFinite(n)) props.set(strOf(e.args[0]), n); }
    }
    materialProps.set(m.id, props);
  }
  const materialId = new Map<number, string>();
  const material = (m: StepEntity): string => {
    if (materialId.has(m.id)) return materialId.get(m.id)!;
    const p = materialProps.get(m.id) ?? new Map();
    const name = strOf(m.args[0]) || `M${m.id}`;
    const e = p.get('YoungModulus');
    if (e === undefined) f.on('blocking', 'ifc.materialWithoutE', 'row', name, { name });
    const id = `M${m.id}`;
    x.materials.push({
      id, name, kind: KIND[(strOf(m.args[2]) || name).toLowerCase()] ?? KIND[Object.keys(KIND).find((k) => name.toLowerCase().includes(k)) ?? ''] ?? 'other',
      e: ((e ?? 0) * scale.pressure) / 1e6, nu: p.get('PoissonRatio') ?? 0.3, rho: ((p.get('MassDensity') ?? 0) * 9.80665) / 1000,
      ...(p.get('ThermalExpansionCoefficient') ? { alpha: p.get('ThermalExpansionCoefficient') } : {}),
      ...(p.get('YieldStress') ? { fy: (p.get('YieldStress')! * scale.pressure) / 1e6 } : {}),
      ...(p.get('UltimateStress') ? { fu: (p.get('UltimateStress')! * scale.pressure) / 1e6 } : {}),
      ...(p.get('CompressiveStrength') ? { fc: (p.get('CompressiveStrength')! * scale.pressure) / 1e6 } : {}),
    });
    materialId.set(m.id, id);
    return id;
  };

  const profileProps = new Map<number, Map<string, number>>();
  for (const pp of all('IFCPROFILEPROPERTIES')) {
    const def = get(pp.args[3]);
    if (!def) continue;
    const props = new Map<string, number>();
    for (const p of Array.isArray(pp.args[2]) ? pp.args[2] : []) {
      const e = get(p);
      if (e?.type === 'IFCPROPERTYSINGLEVALUE') { const v = e.args[2]; const n = isTyped(v!) ? Number(v.value) : Number(v); if (Number.isFinite(n)) props.set(strOf(e.args[0]), n); }
    }
    profileProps.set(def.id, props);
  }
  const sections = new Map<number, XSection>();
  const section = (def: StepEntity): XSection | null => {
    if (sections.has(def.id)) return sections.get(def.id)!;
    const name = strOf(def.args[1]) || `S${def.id}`;
    const id = `S${def.id}`;
    const v = (k: number) => (nums([def.args[k] ?? null])[0] ?? NaN) * L;
    const p = profileProps.get(def.id);
    let s: XSection | null = null;
    if (p?.has('CrossSectionArea') && p.has('MomentOfInertiaY') && p.has('MomentOfInertiaZ')) {
      s = propertySection(id, name, { a: p.get('CrossSectionArea')! * L ** 2, iy: p.get('MomentOfInertiaY')! * L ** 4, iz: p.get('MomentOfInertiaZ')! * L ** 4, j: p.has('TorsionalConstantX') ? p.get('TorsionalConstantX')! * L ** 4 : undefined });
    }
    const shaped = def.type === 'IFCISHAPEPROFILEDEF' ? iSection(id, v(4), v(3), v(6), v(5), name)
      : def.type === 'IFCRECTANGLEPROFILEDEF' ? rectangleSection(id, v(3), v(4), name)
      : def.type === 'IFCCIRCLEPROFILEDEF' ? circleSection(id, 2 * v(3), name)
      : def.type === 'IFCCIRCLEHOLLOWPROFILEDEF' ? pipeSection(id, 2 * v(3), v(4), name)
      : def.type === 'IFCRECTANGLEHOLLOWPROFILEDEF' ? tubeSection(id, v(4), v(3), v(5), name) : null;
    const catalogue = catalogueProfile(name, 'any');
    if (catalogue && (!s || Math.abs(catalogueSection(id, catalogue).a - s.a) <= 0.02 * s.a)) s = catalogueSection(id, catalogue);
    else if (s && shaped) s = { ...shaped, a: s.a, iy: s.iy, iz: s.iz, ...(s.j ? { j: s.j } : {}), name };
    else if (!s && shaped && Object.values(shaped).every((q) => typeof q !== 'number' || Number.isFinite(q))) s = shaped;
    if (!s) { f.on('blocking', 'ifc.profileUnknown', 'row', name, { name }); return null; }
    sections.set(def.id, s);
    x.sections.push(s);
    return s;
  };
  const assigned = new Map<number, { material?: StepEntity; profile?: StepEntity }>();
  for (const r of all('IFCRELASSOCIATESMATERIAL')) {
    let m = get(r.args[5]);
    if (m?.type === 'IFCMATERIALPROFILESETUSAGE') m = get(m.args[0]);
    let entry: { material?: StepEntity; profile?: StepEntity } = {};
    if (m?.type === 'IFCMATERIALPROFILESET') {
      const mp = Array.isArray(m.args[2]) ? get(m.args[2][0]) : undefined;
      if (mp) entry = { material: get(mp.args[2]), profile: get(mp.args[3]) };
    } else if (m?.type === 'IFCMATERIAL') entry = { material: m };
    for (const o of Array.isArray(r.args[4]) ? r.args[4] : []) if (isRef(o)) assigned.set(o.ref, { ...assigned.get(o.ref), ...entry });
  }

  const members = new Map<number, string>();
  for (const m of all('IFCSTRUCTURALCURVEMEMBER')) {
    const name = strOf(m.args[2]) || `B${m.id}`;
    const fr = placement(m.args[5]);
    const edge = items(m).find((i) => i.type === 'IFCEDGE' || i.type === 'IFCEDGECURVE' || i.type === 'IFCORIENTEDEDGE');
    const ends = edge ? [vertexPoint(edge.args[0]), vertexPoint(edge.args[1])] : [null, null];
    if (!ends[0] || !ends[1]) { f.on('skipped', 'ifc.noGeometry', 'member', name); continue; }
    const a = scaled(apply(fr, ends[0])), b = scaled(apply(fr, ends[1]));
    if (!(norm(sub(b, a) as Vec3) > 1e-9)) { f.on('skipped', 'ifc.zeroLength', 'member', name); continue; }
    const as = assigned.get(m.id);
    const sec = as?.profile ? section(as.profile) : null;
    if (!sec) { if (!as?.profile) f.on('blocking', 'ifc.noProfile', 'member', name); continue; }
    if (!as?.material) { f.on('blocking', 'ifc.noMaterial', 'member', name); continue; }
    const ex = unit(sub(b, a) as Vec3);
    const zAxis = rotate(fr, direction(m.args[8], [0, 0, 1]));
    const zp = sub(zAxis, [ex[0] * dot(zAxis, ex), ex[1] * dot(zAxis, ex), ex[2] * dot(zAxis, ex)]) as Vec3;
    const roll = norm(zp) > 1e-9 ? rollFor(ex, cross(unit(zp), ex)) : 0;
    if (norm(zp) <= 1e-9) f.on('approximated', 'ifc.axisParallel', 'member', name);
    const type = enumOf(m.args[7]);
    const id = x.members.some((q) => q.id === name) ? `${name}#${m.id}` : name;
    members.set(m.id, id);
    x.members.push({
      id, name, i: nodeAt(a), j: nodeAt(b), section: sec.id, material: material(as.material),
      kind: ['PIN_JOINED_MEMBER', 'TENSION_MEMBER', 'COMPRESSION_MEMBER', 'CABLE'].includes(type) ? 'truss' : 'frame',
      ...(roll ? { roll } : {}),
      ...(type === 'TENSION_MEMBER' || type === 'CABLE' ? { behaviour: 'tension' as const } : type === 'COMPRESSION_MEMBER' ? { behaviour: 'compression' as const } : {}),
    });
  }

  const shells = new Map<number, string>();
  for (const sm of all('IFCSTRUCTURALSURFACEMEMBER')) {
    const name = strOf(sm.args[2]) || `S${sm.id}`;
    const fr = placement(sm.args[5]);
    const face = items(sm).find((i) => i.type === 'IFCFACE' || i.type === 'IFCFACESURFACE');
    const bound = face && Array.isArray(face.args[0]) ? get(face.args[0][0]) : undefined;
    const loop = get(bound?.args[0]);
    const pts = loop?.type === 'IFCPOLYLOOP' && Array.isArray(loop.args[0]) ? loop.args[0].map((p) => scaled(apply(fr, point(p)))) : [];
    if (pts.length !== 3 && pts.length !== 4) { f.on('skipped', 'ifc.surfaceShape', 'shell', name); continue; }
    const mat = assigned.get(sm.id)?.material;
    const t = (nums([sm.args[8] ?? null])[0] ?? NaN) * L;
    if (!mat || !(t > 0)) { f.on('blocking', mat ? 'ifc.noThickness' : 'ifc.noMaterial', 'shell', name); continue; }
    shells.set(sm.id, name);
    x.shells.push({ id: name, nodes: pts.map((p) => nodeAt(p)), material: material(mat), thickness: t });
  }

  for (const r of all('IFCRELCONNECTSSTRUCTURALMEMBER')) {
    const member = x.members.find((m) => m.id === members.get((get(r.args[4])?.id) ?? -1));
    const node = connections.get(get(r.args[5])?.id ?? -1);
    const cond = get(r.args[6]);
    if (!member || !node || !cond?.type.startsWith('IFCBOUNDARYNODECONDITION')) continue;
    const rel: XRelease = {};
    const flexible: string[] = [];
    (['t', 'my', 'mz'] as const).forEach((k, i) => {
      const v = cond.args[4 + i];
      if (v && isTyped(v) && v.type === 'IFCBOOLEAN') { if (v.value === false) rel[k] = true; }
      else if (v !== null && v !== undefined) flexible.push(['RX', 'RY', 'RZ'][i]!);
    });
    for (let i = 1; i <= 3; i++) { const v = cond.args[i]; if (v && !(isTyped(v) && v.value === true)) flexible.push(['TX', 'TY', 'TZ'][i - 1]!); }
    if (flexible.length) f.on('skipped', 'ifc.flexibleRelease', 'member', member.id, { what: flexible.join(' ') });
    if (get(r.args[9])) f.on('approximated', 'ifc.releaseAxes', 'member', member.id);
    if (!Object.keys(rel).length) continue;
    if (member.i === node) member.releaseI = { ...member.releaseI, ...rel };
    else if (member.j === node) member.releaseJ = { ...member.releaseJ, ...rel };
  }

  readIfcLoads();
  const used = new Set([...x.members.flatMap((m) => [m.i, m.j]), ...x.shells.flatMap((e) => e.nodes), ...x.supports.map((s) => s.node), ...x.loads.flatMap((l) => (l.kind === 'nodal' ? [l.node] : []))]);
  x.nodes = x.nodes.filter((n) => used.has(n.id));
  return { model: x, report: { format: 'ifc', findings: f.list, counts: countsOf(x) } };

  function readIfcLoads() {
    const caseOf = new Map<number, string>();
    const comboGroups: StepEntity[] = [];
    for (const g of [...all('IFCSTRUCTURALLOADCASE'), ...all('IFCSTRUCTURALLOADGROUP')]) {
      const kind = enumOf(g.args[5]);
      if (kind === 'LOAD_COMBINATION') { comboGroups.push(g); continue; }
      const name = strOf(g.args[2]) || `LC${g.id}`;
      const id = `LC${g.id}`;
      caseOf.set(g.id, id);
      const coeffs = g.type === 'IFCSTRUCTURALLOADCASE' ? nums(g.args[10]) : [];
      const k = coeffs.findIndex((c) => c && Number.isFinite(c));
      x.loadCases.push({
        id, name, type: SOURCE[enumOf(g.args[7])] ?? (enumOf(g.args[6]) === 'PERMANENT_G' ? 'D' : enumOf(g.args[6]) === 'VARIABLE_Q' ? 'L' : 'other'),
        ...(k >= 0 ? { selfWeight: { axis: (['X', 'Y', 'Z'] as const)[k]!, factor: coeffs[k]! } } : {}),
      });
      if (coeffs.filter((c) => c && Number.isFinite(c)).length > 1) f.on('approximated', 'ifc.selfWeightDirection', 'load', name);
    }
    const actionCase = new Map<number, string>();
    for (const r of all('IFCRELASSIGNSTOGROUP')) {
      const grp = get(r.args[6]);
      const c = grp ? caseOf.get(grp.id) : undefined;
      if (!c) continue;
      for (const o of Array.isArray(r.args[4]) ? r.args[4] : []) if (isRef(o)) actionCase.set(o.ref, c);
    }
    for (const r of all('IFCRELCONNECTSSTRUCTURALACTIVITY')) {
      const on = get(r.args[4]);
      const act = get(r.args[5]);
      if (!on || !act) continue;
      const lc = actionCase.get(act.id);
      if (!lc) { f.on('skipped', 'ifc.actionWithoutCase', 'load', strOf(act.args[2]) || `#${act.id}`); continue; }
      const load = get(act.args[7]);
      const local = enumOf(act.args[8]) === 'LOCAL_COORDS';
      const name = strOf(act.args[2]) || `#${act.id}`;
      const force = (e: StepEntity | undefined, from = 1): Vec3 => [0, 1, 2].map((k) => (nums([e?.args[from + k] ?? null])[0] || 0)) as Vec3;
      if (act.type === 'IFCSTRUCTURALPOINTACTION' && load?.type === 'IFCSTRUCTURALLOADSINGLEFORCE') {
        const F = force(load).map((v) => v * kN) as Vec3, M = force(load, 4).map((v) => v * kN * L) as Vec3;
        if (on.type === 'IFCSTRUCTURALPOINTCONNECTION' && connections.has(on.id)) {
          if (local) f.on('approximated', 'ifc.localNodalLoad', 'load', name);
          x.loads.push({ kind: 'nodal', case: lc, node: connections.get(on.id)!, f: F, m: M });
        } else if (on.type === 'IFCSTRUCTURALCURVEMEMBER' && members.has(on.id)) {
          const m = x.members.find((q) => q.id === members.get(on.id))!;
          const at = scaled(placement(act.args[5]).o);
          const a = nodeCoord(m.i), b = nodeCoord(m.j);
          const s = dot(sub(at, a) as Vec3, unit(sub(b, a) as Vec3));
          x.loads.push({ kind: 'memberPoint', case: lc, member: m.id, frame: local ? 'local' : 'global', p: F, ...(M.some(Boolean) ? { m: M } : {}), a: Math.min(norm(sub(b, a) as Vec3), Math.max(0, s)) });
        } else f.on('skipped', 'ifc.unknownTarget', 'load', name);
      } else if (act.type === 'IFCSTRUCTURALCURVEACTION' && members.has(on.id)) {
        const m = x.members.find((q) => q.id === members.get(on.id))!;
        const length = norm(sub(nodeCoord(m.j), nodeCoord(m.i)) as Vec3);
        const projected = enumOf(act.args[10]) === 'PROJECTED_LENGTH';
        const frame = local ? 'local' : projected ? 'projected' : 'global';
        let values: StepEntity[] = [], locations: number[] = [];
        if (load?.type === 'IFCSTRUCTURALLOADLINEARFORCE') { values = [load, load]; locations = [0, length / L]; }
        else if (load?.type === 'IFCSTRUCTURALLOADCONFIGURATION') {
          values = (Array.isArray(load.args[1]) ? load.args[1] : []).map(get).filter((q): q is StepEntity => !!q);
          locations = (Array.isArray(load.args[2]) ? load.args[2] : []).map((q) => nums(q as StepValue)[0] ?? NaN);
        }
        if (values.length < 2 || values.length !== locations.length || values.some((v) => v.type !== 'IFCSTRUCTURALLOADLINEARFORCE')) { f.on('skipped', 'ifc.loadKind', 'load', name); continue; }
        if (values.some((v) => force(v, 4).some(Boolean))) f.on('skipped', 'ifc.lineMoment', 'load', name);
        for (let k = 0; k + 1 < values.length; k++) {
          const a = locations[k]! * L, b = locations[k + 1]! * L;
          const full = a < 1e-9 && Math.abs(b - length) < 1e-6;
          x.loads.push({ kind: 'memberLine', case: lc, member: m.id, frame, q1: force(values[k]).map((v) => (v * kN) / L) as Vec3, q2: force(values[k + 1]).map((v) => (v * kN) / L) as Vec3, ...(full ? {} : { a, b }) });
        }
      } else if (act.type === 'IFCSTRUCTURALSURFACEACTION' && shells.has(on.id) && load?.type === 'IFCSTRUCTURALLOADPLANARFORCE') {
        const v = force(load).map((q) => (q * kN) / L ** 2) as Vec3;
        const projected = enumOf(act.args[10]) === 'PROJECTED_LENGTH';
        if (local) { if (v[0] || v[1]) f.on('skipped', 'ifc.inPlaneLoad', 'load', name); x.loads.push({ kind: 'shellPressure', case: lc, shell: shells.get(on.id)!, frame: 'local', q: v[2] }); }
        else { const q = norm(v); if (q > 0) x.loads.push({ kind: 'shellPressure', case: lc, shell: shells.get(on.id)!, frame: projected ? 'projected' : 'global', q, dir: unit(v) }); }
      } else f.on('skipped', 'ifc.loadKind', 'load', name);
    }
    for (const g of comboGroups) {
      const factors: Array<{ case: string; factor: number }> = [];
      for (const r of [...all('IFCRELASSIGNSTOGROUPBYFACTOR'), ...all('IFCRELASSIGNSTOGROUP')]) {
        if (get(r.args[6])?.id !== g.id) continue;
        const k = r.type === 'IFCRELASSIGNSTOGROUPBYFACTOR' ? (nums([r.args[7] ?? null])[0] ?? 1) : 1;
        for (const o of Array.isArray(r.args[4]) ? r.args[4] : []) if (isRef(o) && caseOf.has(o.ref)) factors.push({ case: caseOf.get(o.ref)!, factor: k });
      }
      if (factors.length) x.combinations.push({ id: `C${g.id}`, name: strOf(g.args[2]) || `C${g.id}`, factors });
    }
  }

  function nodeCoord(id: string): Vec3 { const n = x.nodes.find((q) => q.id === id)!; return [n.x, n.y, n.z]; }
}

const DOF_ANY = (fixed: Record<Dof, boolean>) => Object.values(fixed).some(Boolean);
