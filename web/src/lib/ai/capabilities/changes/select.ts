import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { columnParts } from './columns';
import { roofParts } from './roofs';
import { type Data, entries, fold, idOf, type LoadEntry, loadsOf, nodeMap, type P3, pointOf, SHELLS } from './snap';

export type Range = [number, number];
export const PARTS = ['column', 'truss', 'rafter'] as const;
export type Part = (typeof PARTS)[number];
type Names = string | number | Array<string | number>;

/** What a change picks by: every criterion given must hold, and a list holds when any of its values does. */
export interface Where {
  ids?: number[];
  name?: Names;
  section?: Names;
  material?: Names;
  group?: Names;
  case?: Names;
  type?: string;
  part?: Part;
  orientation?: 'vertical' | 'horizontal' | 'inclined';
  x?: Range;
  y?: Range;
  z?: Range;
  supported?: boolean;
  unused?: boolean;
  members?: number[];
  nodes?: number[];
}
export const WHERE_KEYS = ['ids', 'name', 'section', 'material', 'group', 'case', 'type', 'part', 'orientation', 'x', 'y', 'z', 'supported', 'unused', 'members', 'nodes'] as const satisfies ReadonlyArray<keyof Where>;

const TOL = 1e-3;
const ORIENTATIONS = ['vertical', 'horizontal', 'inclined'];

export function readWhere(raw: unknown, at: string): Where {
  if (raw === undefined) return {};
  if (!isPlainObject(raw)) throw new AiActionError(`${at} must be an object`);
  const unknown = Object.keys(raw).filter((k) => !(WHERE_KEYS as readonly string[]).includes(k));
  if (unknown.length) throw new AiActionError(`${at} has no ${unknown.join(', ')}; it takes ${WHERE_KEYS.join(', ')}`);
  for (const k of ['ids', 'members', 'nodes'] as const) {
    const v = raw[k];
    if (v !== undefined && !(Array.isArray(v) && v.every((n) => Number.isInteger(n)))) throw new AiActionError(`${at}.${k} must be a list of ids`);
  }
  for (const k of ['x', 'y', 'z'] as const) {
    const v = raw[k];
    if (v !== undefined && !(Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n)))) throw new AiActionError(`${at}.${k} must be [min, max] in metres`);
  }
  if (raw.orientation !== undefined && !ORIENTATIONS.includes(raw.orientation as string)) throw new AiActionError(`${at}.orientation must be one of ${ORIENTATIONS.join(', ')}`);
  if (raw.part !== undefined && !(PARTS as readonly unknown[]).includes(raw.part)) throw new AiActionError(`${at}.part must be one of ${PARTS.join(', ')}`);
  return raw as Where;
}

const within = (p: P3, w: Where): boolean => (['x', 'y', 'z'] as const).every((k, i) => {
  const r = w[k];
  return !r || (p[i]! >= Math.min(...r) - TOL && p[i]! <= Math.max(...r) + TOL);
});
const listOf = (v: Names): Array<string | number> => (Array.isArray(v) ? v : [v]);

/** The ids a name or an id stands for: every entry of that name, for a model may hold a profile twice. */
export function idsNamed(rows: ReadonlyArray<readonly [number, Data]>, names: Names): Set<number> {
  const out = new Set<number>();
  for (const n of listOf(names)) {
    const id = typeof n === 'number' ? n : /^\d+$/.test(n.trim()) ? Number(n) : undefined;
    if (id !== undefined && rows.some(([i]) => i === id)) { out.add(id); continue; }
    for (const [i, d] of rows) if (typeof d.name === 'string' && fold(d.name) === fold(String(n))) out.add(i);
  }
  return out;
}

export const casesOf = (snap: Json): Array<[number, Data]> => (Array.isArray(snap.loadCases) ? (snap.loadCases as Data[]) : []).map((c) => [idOf(c.id), c]);
export const soilsOf = (snap: Json): Array<[number, Data]> => (((snap.geotechnical as Data | undefined)?.profiles as Data[] | undefined) ?? []).map((p) => [idOf(p.id), p]);
export const combosOf = (snap: Json): Array<[number, Data]> => (Array.isArray(snap.combinations) ? (snap.combinations as Data[]) : []).map((c) => [idOf(c.id), c]);

export function orientationOf(a: P3, b: P3, space: boolean): Where['orientation'] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
  const rise = Math.abs(space ? b[2] - a[2] : b[1] - a[1]) / L;
  return rise > 0.99 ? 'vertical' : rise < 0.01 ? 'horizontal' : 'inclined';
}

/** The ids of one family in the groups named. */
function inGroups(snap: Json, w: Where, family: 'nodes' | 'elements' | 'quads' | 'plates'): Set<number> | null {
  if (w.group === undefined) return null;
  const rows = entries(snap, 'groups'), named = idsNamed(rows, w.group);
  return new Set(rows.filter(([id]) => named.has(id)).flatMap(([, g]) => ((g.members as Record<string, number[]> | undefined)?.[family] ?? [])));
}

/** The members that are columns, roof trusses or solid-web rafters, whole. */
export function membersOfPart(snap: Json, part: Part, space: boolean): Set<number> {
  if (part === 'column') return columnParts(snap, space).all;
  const { trusses, rafters } = roofParts(snap, space);
  return part === 'truss' ? new Set(trusses.flat()) : rafters;
}

export function pickMembers(snap: Json, w: Where, space: boolean): number[] {
  const nodes = nodeMap(snap);
  const ids = w.ids && new Set(w.ids), group = inGroups(snap, w, 'elements');
  const sections = w.section !== undefined ? idsNamed(entries(snap, 'sections'), w.section) : null;
  const materials = w.material !== undefined ? idsNamed(entries(snap, 'materials'), w.material) : null;
  const names = w.name !== undefined ? idsNamed(entries(snap, 'elements'), w.name) : null;
  const part = w.part ? membersOfPart(snap, w.part, space) : null;
  const at = w.nodes && new Set(w.nodes);
  return entries(snap, 'elements').filter(([id, e]) => {
    if ((ids && !ids.has(id)) || (group && !group.has(id)) || (names && !names.has(id)) || (part && !part.has(id))) return false;
    if ((sections && !sections.has(idOf(e.sectionId))) || (materials && !materials.has(idOf(e.materialId))) || (w.type && e.type !== w.type)) return false;
    if (at && !at.has(idOf(e.nodeI)) && !at.has(idOf(e.nodeJ))) return false;
    const a = nodes.get(idOf(e.nodeI)), b = nodes.get(idOf(e.nodeJ));
    return !!a && !!b && within(a, w) && within(b, w) && (!w.orientation || orientationOf(a, b, space) === w.orientation);
  }).map(([id]) => id);
}

export function pickNodes(snap: Json, w: Where): number[] {
  const ids = w.ids && new Set(w.ids), group = inGroups(snap, w, 'nodes');
  const names = w.name !== undefined ? idsNamed(entries(snap, 'nodes'), w.name) : null;
  const held = w.supported !== undefined ? new Set(entries(snap, 'supports').map(([, s]) => idOf(s.nodeId))) : null;
  const of = w.members && new Set(entries(snap, 'elements').filter(([id]) => w.members!.includes(id)).flatMap(([, e]) => [idOf(e.nodeI), idOf(e.nodeJ)]));
  return entries(snap, 'nodes').filter(([id, d]) =>
    (!ids || ids.has(id)) && (!group || group.has(id)) && (!names || names.has(id)) && (!of || of.has(id)) && (!held || held.has(id) === w.supported) && within(pointOf(d), w)).map(([id]) => id);
}

export interface ShellRef { key: (typeof SHELLS)[number]; id: number }
export function pickShells(snap: Json, w: Where): ShellRef[] {
  const nodes = nodeMap(snap), ids = w.ids && new Set(w.ids);
  const materials = w.material !== undefined ? idsNamed(entries(snap, 'materials'), w.material) : null;
  return SHELLS.flatMap((key) => {
    const group = inGroups(snap, w, key);
    return entries(snap, key).filter(([id, s]) => {
      if ((ids && !ids.has(id)) || (group && !group.has(id)) || (materials && !materials.has(idOf(s.materialId)))) return false;
      const pts = (s.nodes as number[]).map((n) => nodes.get(n));
      if (pts.some((p) => !p || !within(p, w))) return false;
      const z = pts.map((p) => p![2]), flat = Math.max(...z) - Math.min(...z) < TOL;
      const plumb = !flat && isPlumb(pts as P3[]);
      return !w.orientation || (w.orientation === 'horizontal' ? flat : w.orientation === 'vertical' ? plumb : !flat && !plumb);
    }).map(([id]) => ({ key, id }));
  });
}
function isPlumb([a, b, c]: P3[]): boolean {
  const u = [b![0] - a![0], b![1] - a![1], b![2] - a![2]], v = [c![0] - a![0], c![1] - a![1], c![2] - a![2]];
  const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  return Math.abs(n[2]!) < 0.01 * Math.hypot(...n);
}

export function pickSupports(snap: Json, w: Where): number[] {
  const ids = w.ids && new Set(w.ids);
  const { ids: _ids, type: _type, ...place } = w;
  const at = new Set(pickNodes(snap, { ...place, ...(w.nodes ? { ids: w.nodes } : {}) }));
  return entries(snap, 'supports').filter(([id, s]) => (!ids || ids.has(id)) && (!w.type || s.type === w.type) && at.has(idOf(s.nodeId))).map(([id]) => id);
}

const DEFAULT_CASE = 1;
/** The loads picked by their own id, type and case, and by what they stand on. */
export function pickLoads(snap: Json, w: Where, space: boolean): LoadEntry[] {
  const { ids, type, case: cases, ...host } = w;
  const wantedIds = ids && new Set(ids), wantedCases = cases !== undefined ? idsNamed(casesOf(snap), cases) : null;
  const placed = Object.keys(host).length > 0;
  const onlyNodes = host.nodes !== undefined, onlyMembers = host.members !== undefined;
  const { nodes, members, ...place } = host;
  const m = placed && !onlyNodes ? new Set(pickMembers(snap, { ...place, ...(members ? { ids: members } : {}) }, space)) : null;
  const byMember = place.section !== undefined || place.part !== undefined || place.orientation !== undefined || onlyMembers;
  const n = placed && !byMember ? new Set(pickNodes(snap, { ...place, ...(nodes ? { ids: nodes } : {}) })) : null;
  const s = placed && !onlyNodes && !onlyMembers && place.section === undefined && place.part === undefined ? new Set(pickShells(snap, place).map((x) => x.id)) : null;
  return loadsOf(snap).filter(({ type: t, data }) => {
    if ((wantedIds && !wantedIds.has(idOf(data.id))) || (type && t !== type) || (wantedCases && !wantedCases.has(idOf(data.caseId ?? DEFAULT_CASE)))) return false;
    if (!placed) return true;
    return (data.elementId !== undefined && !!m?.has(idOf(data.elementId))) || (data.nodeId !== undefined && !!n?.has(idOf(data.nodeId))) || (data.quadId !== undefined && !!s?.has(idOf(data.quadId)));
  });
}

/** Sections or materials by name, or the ones nothing uses. */
export function pickNamed(rows: ReadonlyArray<readonly [number, Data]>, w: Where, used: () => Set<number>): number[] {
  const ids = w.ids && new Set(w.ids), names = w.name !== undefined ? idsNamed(rows, w.name) : null, inUse = w.unused !== undefined ? used() : null;
  return rows.filter(([id, d]) => (!ids || ids.has(id)) && (!names || names.has(id)) && (!inUse || inUse.has(id) !== w.unused) && (!w.type || d.type === w.type)).map(([id]) => id);
}

export function sectionsInUse(snap: Json): Set<number> {
  const out = new Set<number>();
  for (const [, e] of entries(snap, 'elements')) {
    out.add(idOf(e.sectionId));
    const far = (e.variableSection as { sectionJ?: number } | undefined)?.sectionJ;
    if (far !== undefined) out.add(far);
  }
  return out;
}
export function materialsInUse(snap: Json): Set<number> {
  const out = new Set<number>();
  for (const key of ['elements', ...SHELLS]) for (const [, e] of entries(snap, key)) out.add(idOf(e.materialId));
  for (const [, g] of entries(snap, 'groups')) {
    const surface = (g.data as { surface?: { materialId?: number } } | undefined)?.surface?.materialId;
    if (surface !== undefined) out.add(surface);
  }
  for (const [, s] of entries(snap, 'sections')) {
    const d = s.drawn as { refMaterialId?: number; parts?: Array<{ materialId?: number }> } | undefined;
    for (const id of [d?.refMaterialId, ...(d?.parts ?? []).map((p) => p.materialId)]) if (id !== undefined) out.add(id);
  }
  return out;
}
