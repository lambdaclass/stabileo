import { isBool, isObject, items, num, optNum, optStr, str, tuple6, uniqueIds, vec3, vecs } from '../sanitize';
import type { RevitCaseCategory, RevitDof, RevitLoad, RevitMaterial, RevitMember, RevitPanel, RevitRole, RevitSection, RevitSnapshot, RevitSupport } from './snapshot';

const ROLES: RevitRole[] = ['beam', 'column', 'brace', 'girder', 'member', 'other'];
const CATEGORIES: RevitCaseCategory[] = ['dead', 'live', 'roofLive', 'snow', 'wind', 'seismic', 'temperature', 'accidental', 'other'];
const DOFS: RevitDof[] = ['fixed', 'released', 'spring'];
const isDof = (v: unknown): v is RevitDof => DOFS.includes(v as RevitDof);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function member(v: unknown): RevitMember | null {
  if (!isObject(v)) return null;
  const id = str(v.id), start = vec3(v.start), end = vec3(v.end), ey = vec3(v.ey), ez = vec3(v.ez);
  const section = str(v.section), material = str(v.material);
  const rs = tuple6(v.releaseStart, isBool) ?? [false, false, false, false, false, false];
  const re = tuple6(v.releaseEnd, isBool) ?? [false, false, false, false, false, false];
  if (!id || !start || !end || !ey || !ez || section === null || material === null) return null;
  const physical = isObject(v.physical) && str(v.physical.id) !== null ? { id: str(v.physical.id)!, family: str(v.physical.family) ?? '', type: str(v.physical.type) ?? '' } : undefined;
  return {
    id, role: ROLES.includes(v.role as RevitRole) ? (v.role as RevitRole) : 'other', start, end, ...(v.curved === true ? { curved: true } : {}),
    ey, ez, rotation: num(v.rotation) ?? 0, section, material, releaseStart: rs, releaseEnd: re, ...(physical ? { physical } : {}),
  };
}

function section(v: unknown): RevitSection | null {
  if (!isObject(v)) return null;
  const id = str(v.id);
  if (!id) return null;
  const pos = (k: string) => { const n = optNum(v[k]); return n !== undefined && n > 0 ? n : undefined; };
  const out: RevitSection = { id, family: str(v.family) ?? '', type: str(v.type) ?? '' };
  const key = optStr(v.key), shape = optStr(v.shape);
  if (key) out.key = key;
  if (shape) out.shape = shape;
  for (const k of ['a', 'iy', 'iz', 'j', 'b', 'h', 'tw', 'tf', 't', 'd'] as const) { const n = pos(k); if (n !== undefined) out[k] = n; }
  return out;
}

function material(v: unknown): RevitMaterial | null {
  if (!isObject(v)) return null;
  const id = str(v.id);
  if (!id) return null;
  const out: RevitMaterial = { id, name: str(v.name) ?? id, class: str(v.class) ?? 'Generic' };
  for (const k of ['e', 'nu', 'density', 'fy', 'fu', 'fc', 'alpha'] as const) { const n = optNum(v[k]); if (n !== undefined) out[k] = n; }
  return out;
}

function panel(v: unknown): RevitPanel | null {
  if (!isObject(v)) return null;
  const id = str(v.id);
  if (!id) return null;
  return { id, role: v.role === 'floor' || v.role === 'wall' ? v.role : 'panel', outline: vecs(v.outline) ?? [], openings: Array.isArray(v.openings) ? v.openings.flatMap((o) => { const loop = vecs(o); return loop && loop.length >= 3 ? [loop] : []; }) : [], thickness: num(v.thickness) ?? 0, material: str(v.material) ?? '' };
}

function support(v: unknown): RevitSupport | null {
  if (!isObject(v)) return null;
  const id = str(v.id), dofs = tuple6(v.dofs, isDof);
  if (!id || !dofs) return null;
  const kind = v.kind === 'line' || v.kind === 'area' ? v.kind : 'point';
  const at = vec3(v.at), line = vecs(v.line, 2);
  const springs = tuple6(v.springs, isNum) ?? [0, 0, 0, 0, 0, 0];
  return {
    id, kind, ...(optStr(v.host) ? { host: optStr(v.host) } : {}), ...(at ? { at } : {}), ...(line && line.length === 2 ? { line: [line[0], line[1]] as [typeof line[0], typeof line[0]] } : {}),
    dofs, springs: springs.map((s) => Math.max(0, s)) as RevitSupport['springs'], orient: v.orient === 'host' ? 'host' : 'project',
  };
}

function load(v: unknown): RevitLoad | null {
  if (!isObject(v)) return null;
  const id = str(v.id), c = str(v.case);
  const kind = v.kind === 'line' || v.kind === 'area' ? v.kind : v.kind === 'point' ? 'point' : null;
  const points = vecs(v.points, kind === 'line' ? 2 : 1), forces = vecs(v.forces, 1), moments = vecs(v.moments) ?? [];
  if (!id || !c || !kind || !points || !forces) return null;
  const plane = isObject(v.plane) ? { ex: vec3(v.plane.ex), ey: vec3(v.plane.ey), ez: vec3(v.plane.ez) } : null;
  const orient = v.orient === 'host' ? 'host' : v.orient === 'workplane' && plane?.ex && plane.ey && plane.ez ? 'workplane' : 'project';
  return {
    id, case: c, kind, ...(optStr(v.host) ? { host: optStr(v.host) } : {}), orient,
    ...(orient === 'workplane' ? { plane: { ex: plane!.ex!, ey: plane!.ey!, ez: plane!.ez! } } : {}),
    points, forces, moments, ...(v.projected === true ? { projected: true } : {}), ...(vecs(v.outline) ? { outline: vecs(v.outline)! } : {}),
  };
}

/**
 * The snapshot with only items of the right shape, ids made unique, and how many were dropped per
 * list: an add-in of another version, or a file edited by hand, never makes the reader fail.
 */
export function sanitizeRevit(data: Record<string, unknown>): { snap: RevitSnapshot; dropped: number } {
  let dropped = 0;
  const take = <T>(v: unknown, read: (x: unknown) => T | null) => { const r = items(v, read); dropped += r.dropped; return r.ok; };
  const doc = isObject(data.document) ? data.document : {};
  const snap: RevitSnapshot = {
    schema: 'stabileo.revit', version: 1, revit: str(data.revit) ?? '',
    document: { title: str(doc.title) ?? '', path: str(doc.path) ?? '' },
    nodes: uniqueIds(take(data.nodes, (v) => (isObject(v) && str(v.id) && vec3(v.at) ? { id: str(v.id)!, at: vec3(v.at)! } : null))),
    members: uniqueIds(take(data.members, member)),
    panels: uniqueIds(take(data.panels, panel)),
    sections: uniqueIds(take(data.sections, section)),
    materials: uniqueIds(take(data.materials, material)),
    supports: uniqueIds(take(data.supports, support)),
    loadCases: uniqueIds(take(data.loadCases, (v) => (isObject(v) && str(v.id) ? {
      id: str(v.id)!, name: str(v.name) ?? str(v.id)!, number: num(v.number) ?? 0, nature: str(v.nature) ?? '',
      category: CATEGORIES.includes(v.category as RevitCaseCategory) ? (v.category as RevitCaseCategory) : 'other',
    } : null))),
    loads: uniqueIds(take(data.loads, load)),
    combinations: uniqueIds(take(data.combinations, (v) => (isObject(v) && str(v.id) ? {
      id: str(v.id)!, name: str(v.name) ?? str(v.id)!,
      factors: items(v.factors, (q) => (isObject(q) && str(q.of) && num(q.factor) !== null ? { of: str(q.of)!, factor: num(q.factor)! } : null)).ok,
    } : null))),
  };
  return { snap, dropped };
}
