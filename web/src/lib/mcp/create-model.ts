/**
 * A model written out whole, checked entry by entry and put into the store as the snapshot it
 * restores from: any section of the catalogue by name, and every reference checked before
 * anything is placed, so a refusal names the entry at fault.
 */
import { modelStore } from '../store/model.svelte';
import type { ModelSnapshot } from '../store/history.svelte';
import { profileToSectionFull } from '../data/steel-profiles';
import { findProfile } from '../engine/generators/profile-resolve';
import { ToolRefusal } from './refusal';
import { checkNewName } from './scope';
import { shapedSection, springsOf, SHAPE_FIELDS, SPRINGS } from './member-edits';
import { COMBINATIONS_SCHEMA } from './combinations';

const SUPPORT_TYPES = ['fixed3d', 'pinned3d', 'rollerXY', 'rollerXZ', 'rollerYZ', 'custom3d'] as const;
const DOFS = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const;
const CASE_TYPES = ['D', 'L', 'Lr', 'S', 'W', 'E', 'T', ''] as const;
const endOf = (v: unknown) => ({ my: v === 'pinned', mz: v === 'pinned', t: false });

type Obj = Record<string, any>;
const list = (v: unknown, what: string, max: number): Obj[] => {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new ToolRefusal(`${what} must be a list.`);
  if (v.length > max) throw new ToolRefusal(`At most ${max} ${what}; ${v.length} were given.`);
  return v.map((x, i) => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) throw new ToolRefusal(`${what}[${i}] must be an object.`);
    return x as Obj;
  });
};
const finite = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ToolRefusal(`${what} must be a number, given ${JSON.stringify(v)}.`);
  return v;
};
const positive = (v: unknown, what: string) => { const n = finite(v, what); if (n <= 0) throw new ToolRefusal(`${what} must be above zero.`); return n; };
const idOf = (v: unknown, what: string): number => {
  if (!Number.isInteger(v) || (v as number) < 1) throw new ToolRefusal(`${what} must be a whole number from 1.`);
  return v as number;
};
function unique<T extends { id: number }>(items: T[], what: string): Map<number, T> {
  const out = new Map<number, T>();
  for (const it of items) {
    if (out.has(it.id)) throw new ToolRefusal(`Two ${what} have id ${it.id}.`);
    out.set(it.id, it);
  }
  return out;
}

export const CREATE_MODEL_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    nodes: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number', description: 'Up' } }, required: ['id', 'x', 'y', 'z'] } },
    materials: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, e: { type: 'number', description: 'MPa' }, nu: { type: 'number', description: 'Default 0.3' }, rho: { type: 'number', description: 'Unit weight, kN/m³ (steel 78.5). Default 0' }, fy: { type: 'number', description: 'MPa, for reference only' } }, required: ['id', 'name', 'e'] } },
    sections: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string', description: 'A catalogue name (find_sections) takes the catalogue\'s properties' }, a: { type: 'number', description: 'm², only for a section not in the catalogue' }, iy: { type: 'number', description: 'm⁴, about the profile\'s horizontal axis (strong axis of an upright I)' }, iz: { type: 'number', description: 'm⁴, about its vertical axis' }, j: { type: 'number', description: 'm⁴, torsional constant: needed for frame members of a section not in the catalogue' }, ...SHAPE_FIELDS }, required: ['id', 'name'] } },
    elements: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, type: { type: 'string', enum: ['frame', 'truss'] }, nodeI: { type: 'integer' }, nodeJ: { type: 'integer' }, sectionId: { type: 'integer' }, materialId: { type: 'integer' }, end_i: { type: 'string', enum: ['fixed', 'pinned'], description: 'Bending at the I end of a frame member. Default fixed' }, end_j: { type: 'string', enum: ['fixed', 'pinned'] }, behaviour: { type: 'string', enum: ['linear', 'tensionOnly', 'compressionOnly'] }, roll_deg: { type: 'number', description: 'Turn of the section about the member\'s axis' } }, required: ['id', 'type', 'nodeI', 'nodeJ', 'sectionId', 'materialId'] } },
    supports: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, nodeId: { type: 'integer' }, type: { type: 'string', enum: [...SUPPORT_TYPES] }, dofRestraints: { type: 'object', description: 'For custom3d: tx, ty, tz, rx, ry, rz, each true (held) or false (free or on a spring)', properties: Object.fromEntries(DOFS.map((k) => [k, { type: 'boolean' }])) }, ...Object.fromEntries(SPRINGS.map((k) => [k, { type: 'number', ...(k === 'kx' ? { description: 'Spring of a custom3d support, kN/m' } : k === 'krx' ? { description: 'Rotational spring, kN·m/rad' } : {}) }])), uplift_free: { type: 'boolean', description: 'Pushes up and never holds down' } }, required: ['nodeId', 'type'] } },
    load_cases: { type: 'array', description: 'Default: 1 dead (D), 2 live (L), 3 wind (W), 4 earthquake (E); the ones that end up with no load are dropped', items: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string' }, type: { type: 'string', enum: [...CASE_TYPES] } }, required: ['id', 'name'] } },
    loads: {
      type: 'array',
      description: '{"type": "nodal3d", "data": {nodeId, fx, fy, fz, mx, my, mz, caseId}} in kN and kN·m, or {"type": "distributed3d", "data": {elementId, qZI, qZJ, qYI, qYJ, qXI, qXJ, a and b (a partial load, m from node I), frame: "global", "local" or "projected" (per metre of plan), caseId}} in kN/m, or {"type": "pointOnElement3d", "data": {elementId, a (m from node I), pz, py, px, frame, caseId}} in kN, a point load on a member without a node there. Gravity is negative z',
      items: { type: 'object', properties: { type: { type: 'string', enum: ['nodal3d', 'distributed3d', 'pointOnElement3d'] }, data: { type: 'object' } }, required: ['type', 'data'] },
    },
    plates: { type: 'array', items: { type: 'object' }, description: 'Slabs and walls, as edit_plates takes them in add' },
    plate_loads: { type: 'array', items: { type: 'object' }, description: 'Their loads, as in its add_loads' },
    combinations: { ...COMBINATIONS_SCHEMA, description: 'As set_combinations takes them: cases by id, name or type' },
  },
  required: ['nodes', 'materials', 'supports'],
} as const;

/** The snapshot of the model the arguments describe, over the clean store's own defaults. */
const NODAL_KEYS = ['nodeId', 'fx', 'fy', 'fz', 'mx', 'my', 'mz', 'caseId'];
const DISTRIBUTED_KEYS = ['elementId', 'qXI', 'qXJ', 'qYI', 'qYJ', 'qZI', 'qZJ', 'a', 'b', 'frame', 'caseId'];
const POINT_KEYS = ['elementId', 'a', 'px', 'py', 'pz', 'frame', 'caseId'];

export function snapshotFromSpec(spec: Obj): ModelSnapshot {
  const base = modelStore.snapshot() as unknown as Obj;
  const nodes = unique(list(spec.nodes, 'nodes', 20_000).map((n, i) => ({ id: idOf(n.id, `nodes[${i}].id`), x: finite(n.x, `node ${n.id} x`), y: finite(n.y, `node ${n.id} y`), z: finite(n.z, `node ${n.id} z`) })), 'nodes');
  const materials = unique(list(spec.materials, 'materials', 100).map((m, i) => {
    const nu = m.nu === undefined ? 0.3 : finite(m.nu, `material ${m.id} nu`);
    if (nu < 0 || nu >= 0.5) throw new ToolRefusal(`material ${m.id}: nu must be from 0 to below 0.5.`);
    const rho = m.rho === undefined ? 0 : finite(m.rho, `material ${m.id} rho`);
    if (rho < 0) throw new ToolRefusal(`material ${m.id}: rho cannot be negative.`);
    return { id: idOf(m.id, `materials[${i}].id`), name: String(m.name ?? `Material ${m.id}`), e: positive(m.e, `material ${m.id} e`), nu, rho, ...(m.fy !== undefined ? { fy: positive(m.fy, `material ${m.id} fy`) } : {}) };
  }), 'materials');
  if (!materials.size) throw new ToolRefusal('Give at least one material.');
  const custom = new Set<number>();
  const sections = unique(list(spec.sections, 'sections', 500).map((s, i) => {
    const id = idOf(s.id, `sections[${i}].id`);
    const p = typeof s.name === 'string' ? findProfile(s.name) : undefined;
    if (p) return { id, name: p.name, ...profileToSectionFull(p) };
    if (s.shape !== undefined) return { id, ...shapedSection(s, `section ${id}`) } as Obj & { id: number };
    if (s.a === undefined || s.iy === undefined || s.iz === undefined) throw new ToolRefusal(`Section "${String(s.name)}" is not in the catalogue.`, 'Give its a, iy, iz (and j for frame members), or use find_sections for one that is.');
    custom.add(id);
    return { id, name: String(s.name ?? `Section ${id}`), a: positive(s.a, `section ${id} a`), iy: positive(s.iy, `section ${id} iy`), iz: positive(s.iz, `section ${id} iz`), ...(s.j !== undefined ? { j: positive(s.j, `section ${id} j`) } : {}), shape: 'generic' };
  }), 'sections');
  const elements = unique(list(spec.elements, 'elements', 20_000).map((e, i) => {
    const id = idOf(e.id, `elements[${i}].id`);
    if (e.type !== 'frame' && e.type !== 'truss') throw new ToolRefusal(`element ${id}: type is frame or truss.`);
    const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ);
    if (!a || !b) throw new ToolRefusal(`element ${id} joins node ${a ? e.nodeJ : e.nodeI}, which is not in nodes.`);
    if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < 1e-6) throw new ToolRefusal(`element ${id} has no length: its nodes coincide.`);
    const sec = sections.get(e.sectionId);
    if (!sec) throw new ToolRefusal(`element ${id}: section ${e.sectionId} is not in sections.`);
    if (!materials.has(e.materialId)) throw new ToolRefusal(`element ${id}: material ${e.materialId} is not in materials.`);
    if (e.type === 'frame' && custom.has(sec.id) && !(sec as { j?: number }).j) throw new ToolRefusal(`element ${id} is a frame member of section "${sec.name}", which has no j.`, 'Give the section its torsional constant j, or make the member a truss member.');
    return { id, type: e.type, nodeI: a.id, nodeJ: b.id, sectionId: sec.id, materialId: e.materialId, releaseI: endOf(e.end_i), releaseJ: endOf(e.end_j), ...(e.behaviour && e.behaviour !== 'linear' ? { behaviour: e.behaviour } : {}), ...(e.roll_deg ? { rollAngle: e.roll_deg } : {}) };
  }), 'elements');
  if (!elements.size && !spec.plates?.length) throw new ToolRefusal('The model has no members or plates.');
  const supportByNode = new Map<number, Obj>();
  list(spec.supports, 'supports', 20_000).forEach((s, i) => {
    const node = idOf(s.nodeId, `supports[${i}].nodeId`);
    if (!nodes.has(node)) throw new ToolRefusal(`supports[${i}] is on node ${node}, which is not in nodes.`);
    if (supportByNode.has(node)) throw new ToolRefusal(`Node ${node} has two supports.`);
    if (!(SUPPORT_TYPES as readonly string[]).includes(s.type)) throw new ToolRefusal(`supports[${i}]: type is one of ${SUPPORT_TYPES.join(', ')}.`);
    if (s.type === 'custom3d' && !(s.dofRestraints && DOFS.every((k) => typeof s.dofRestraints[k] === 'boolean'))) {
      throw new ToolRefusal(`supports[${i}]: a custom3d support needs dofRestraints with tx, ty, tz, rx, ry and rz, each true (held) or false (free).`);
    }
    supportByNode.set(node, { id: supportByNode.size + 1, nodeId: node, type: s.type, ...(s.type === 'custom3d' ? { dofRestraints: Object.fromEntries(DOFS.map((k) => [k, s.dofRestraints[k]])) } : {}), ...springsOf(s, `supports[${i}]`).springs, ...(s.uplift_free ? { uplift: true } : {}) });
  });
  const cases = spec.load_cases === undefined
    ? (base.loadCases as Obj[])
    : [...unique(list(spec.load_cases, 'load cases', 100).map((c, i) => {
      if (c.type !== undefined && !(CASE_TYPES as readonly string[]).includes(c.type)) throw new ToolRefusal(`load case ${c.id}: type is one of ${CASE_TYPES.filter(Boolean).join(', ')} or empty.`);
      return { id: idOf(c.id, `load_cases[${i}].id`), name: String(c.name ?? `Case ${c.id}`), type: c.type ?? '' };
    }), 'load cases').values()];
  if (spec.load_cases !== undefined) cases.forEach((c, i) => checkNewName(c.name, cases.slice(0, i).map((x) => x.name as string), 'load case'));
  const caseIds = new Set(cases.map((c) => c.id as number));
  const lengthOf = (id: number) => {
    const e = elements.get(id) as Obj, a = nodes.get(e.nodeI) as Obj, b = nodes.get(e.nodeJ) as Obj;
    return Math.hypot((b.x as number) - (a.x as number), (b.y as number) - (a.y as number), ((b.z as number) ?? 0) - ((a.z as number) ?? 0));
  };
  const loads = list(spec.loads, 'loads', 50_000).map((l, i) => {
    const d = l.data as Obj | undefined;
    if (!d || typeof d !== 'object') throw new ToolRefusal(`loads[${i}] has no data.`);
    const caseId = d.caseId === undefined ? 1 : idOf(d.caseId, `loads[${i}].caseId`);
    if (!caseIds.has(caseId)) throw new ToolRefusal(`loads[${i}]: load case ${caseId} is not among the cases (${[...caseIds].join(', ')}).`);
    const f = (k: string) => (d[k] === undefined ? 0 : finite(d[k], `loads[${i}].${k}`));
    const known = l.type === 'nodal3d' ? NODAL_KEYS : l.type === 'distributed3d' ? DISTRIBUTED_KEYS : l.type === 'pointOnElement3d' ? POINT_KEYS : null;
    const unknown = known ? Object.keys(d).filter((k) => !known.includes(k)) : [];
    if (unknown.length) throw new ToolRefusal(`loads[${i}]: ${unknown.join(', ')} ${unknown.length > 1 ? 'are' : 'is'} not a field of a ${l.type} load, and would be ignored.`, `The fields are ${known!.join(', ')}.`);
    if (l.type === 'nodal3d') {
      if (!nodes.has(d.nodeId)) throw new ToolRefusal(`loads[${i}] is on node ${d.nodeId}, which is not in nodes.`);
      return { type: 'nodal3d', data: { id: i + 1, nodeId: d.nodeId, fx: f('fx'), fy: f('fy'), fz: f('fz'), mx: f('mx'), my: f('my'), mz: f('mz'), caseId } };
    }
    if (l.type === 'distributed3d') {
      if (!elements.has(d.elementId)) throw new ToolRefusal(`loads[${i}] is on element ${d.elementId}, which is not in elements.`);
      if (d.frame !== undefined && !['global', 'local', 'projected'].includes(d.frame)) throw new ToolRefusal(`loads[${i}]: frame is global, local or projected.`);
      const qZI = f('qZI'), qYI = f('qYI'), qXI = f('qXI');
      const local = d.frame === 'local';
      const L = lengthOf(d.elementId as number);
      const a = d.a === undefined ? undefined : f('a'), b = d.b === undefined ? undefined : f('b');
      if ((a ?? 0) < 0 || (b ?? L) > L + 1e-9 || !((b ?? L) > (a ?? 0))) throw new ToolRefusal(`loads[${i}]: a and b must satisfy 0 ≤ a < b ≤ ${L.toPrecision(4)} (element ${d.elementId}'s length, m from node I).`);
      return { type: 'distributed3d', data: { id: i + 1, elementId: d.elementId, qYI, qYJ: d.qYJ === undefined ? qYI : f('qYJ'), qZI, qZJ: d.qZJ === undefined ? qZI : f('qZJ'), ...(a ? { a } : {}), ...(b !== undefined && Math.abs(b - L) > 1e-12 ? { b } : {}), ...(qXI !== 0 || f('qXJ') !== 0 ? { qXI, qXJ: d.qXJ === undefined ? qXI : f('qXJ') } : {}), ...(local ? {} : { frame: d.frame ?? 'global' }), caseId } };
    }
    if (l.type === 'pointOnElement3d') {
      if (!elements.has(d.elementId)) throw new ToolRefusal(`loads[${i}] is on element ${d.elementId}, which is not in elements.`);
      if (d.frame !== undefined && d.frame !== 'global' && d.frame !== 'local') throw new ToolRefusal(`loads[${i}]: frame is global or local.`);
      const L = lengthOf(d.elementId as number);
      const a = f('a');
      if (d.a === undefined || a < 0 || a > L + 1e-9) throw new ToolRefusal(`loads[${i}]: a is the distance from node I, 0 to ${L.toPrecision(4)} m.`);
      return { type: 'pointOnElement3d', data: { id: i + 1, elementId: d.elementId, a: Math.min(a, L), py: f('py'), pz: f('pz'), ...(f('px') ? { px: f('px') } : {}), ...(d.frame === 'local' ? {} : { frame: 'global' }), caseId } };
    }
    throw new ToolRefusal(`loads[${i}]: type is nodal3d, distributed3d or pointOnElement3d.`);
  });
  const next = (m: Map<number, unknown> | number[]) => (Array.isArray(m) ? Math.max(0, ...m) : Math.max(0, ...m.keys())) + 1;
  return {
    ...base,
    ...(typeof spec.name === 'string' && spec.name ? { name: spec.name } : {}),
    nodes: [...nodes].map(([id, n]) => [id, n]),
    materials: [...materials].map(([id, m]) => [id, m]),
    sections: [...sections].map(([id, s]) => [id, s]),
    elements: [...elements].map(([id, e]) => [id, e]),
    supports: [...supportByNode.values()].map((s) => [s.id, s]),
    loads,
    loadCases: cases,
    combinations: [],
    nextId: { ...(base.nextId as Obj), node: next(nodes), material: next(materials), section: next(sections), element: next(elements), support: supportByNode.size + 1, load: loads.length + 1, loadCase: next([...caseIds]), combination: 1 },
  } as unknown as ModelSnapshot;
}
