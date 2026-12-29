import { isBool, isObject, items, num, optNum, str, tuple6, uniqueIds, vec3, vecs } from '../sanitize';
import type { TeklaAnalysis, TeklaDof, TeklaEnd, TeklaLoad, TeklaPart, TeklaSnapshot } from './snapshot';

const KINDS: TeklaPart['kind'][] = ['beam', 'column', 'polybeam', 'panel', 'footing', 'other'];
const DOFS: TeklaDof[] = ['fixed', 'free', 'spring', 'partial'];
const isDof = (v: unknown): v is TeklaDof => DOFS.includes(v as TeklaDof);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function part(v: unknown): TeklaPart | null {
  if (!isObject(v)) return null;
  const id = str(v.id), profile = str(v.profile), start = vec3(v.start), end = vec3(v.end), axisY = vec3(v.axisY);
  if (!id || profile === null || !start || !end || !axisY) return null;
  const props: NonNullable<TeklaPart['props']> = {};
  if (isObject(v.props)) for (const k of ['a', 'iy', 'iz', 'j', 'h', 'b', 'tw', 'tf', 't', 'd'] as const) { const n = optNum(v.props[k]); if (n !== undefined && n > 0) props[k] = n; }
  return {
    id, kind: KINDS.includes(v.kind as TeklaPart['kind']) ? (v.kind as TeklaPart['kind']) : 'other', name: str(v.name) ?? '', profile,
    material: str(v.material) ?? '', materialType: str(v.materialType) ?? '', start, end, axisY,
    ...(str(v.profileType) ? { profileType: str(v.profileType)! } : {}), ...(Object.keys(props).length ? { props } : {}),
  };
}

function end(v: unknown): TeklaEnd | null {
  if (!isObject(v)) return null;
  const dofs = tuple6(v.dofs, isDof);
  if (!dofs) return null;
  const springs = tuple6(v.springs, isNum) ?? [0, 0, 0, 0, 0, 0];
  return { dofs, springs: springs.map((s) => Math.max(0, s)) as TeklaEnd['springs'], support: isBool(v.support) ? v.support : false };
}

function analysis(v: unknown, drop: (n: number) => void): TeklaAnalysis | undefined {
  if (!isObject(v)) return undefined;
  const nodes = items(v.nodes, (n) => (isObject(n) && str(n.id) && vec3(n.at) ? { id: str(n.id)!, at: vec3(n.at)! } : null));
  const members = items(v.members, (m) => {
    if (!isObject(m) || !str(m.part)) return null;
    const ns = items(m.nodes, str);
    const s = end(m.start), e = end(m.end);
    return ns.ok.length >= 2 && !ns.dropped && s && e ? { part: str(m.part)!, nodes: ns.ok, start: s, end: e } : null;
  });
  const combinations = items(v.combinations, (c) => (isObject(c) && str(c.id) ? {
    id: str(c.id)!, name: str(c.name) ?? str(c.id)!,
    factors: items(c.factors, (q) => (isObject(q) && str(q.group) && num(q.factor) !== null ? { group: str(q.group)!, factor: num(q.factor)! } : null)).ok,
  } : null));
  drop(nodes.dropped + members.dropped + combinations.dropped);
  return { name: str(v.name) ?? '', nodes: uniqueIds(nodes.ok), members: members.ok, combinations: uniqueIds(combinations.ok) };
}

function load(v: unknown): TeklaLoad | null {
  if (!isObject(v)) return null;
  const id = str(v.id), group = str(v.group);
  const kind = (['point', 'line', 'area', 'uniform'] as const).find((k) => k === v.kind);
  const points = vecs(v.points, kind === 'line' ? 2 : kind === 'point' ? 1 : 0), forces = vecs(v.forces, 1);
  if (!id || group === null || !kind || !points || !forces) return null;
  return { id, group, kind, ...(str(v.part) ? { part: str(v.part)! } : {}), points, forces, moments: vecs(v.moments) ?? [] };
}

/** The snapshot with only items of the right shape, ids made unique, and how many were dropped. */
export function sanitizeTekla(data: Record<string, unknown>): { snap: TeklaSnapshot; dropped: number } {
  let dropped = 0;
  const take = <T>(v: unknown, read: (x: unknown) => T | null) => { const r = items(v, read); dropped += r.dropped; return r.ok; };
  const model = isObject(data.model) ? data.model : {};
  const snap: TeklaSnapshot = {
    schema: 'stabileo.tekla', version: 1, tekla: str(data.tekla) ?? '',
    model: { name: str(model.name) ?? '', path: str(model.path) ?? '' },
    parts: uniqueIds(take(data.parts, part)),
    plates: uniqueIds(take(data.plates, (v) => (isObject(v) && str(v.id) ? { id: str(v.id)!, profile: str(v.profile) ?? '', material: str(v.material) ?? '', outline: vecs(v.outline) ?? [], thickness: num(v.thickness) ?? 0 } : null))),
    materials: take(data.materials, (v) => (isObject(v) && str(v.name) !== null ? {
      name: str(v.name)!, type: str(v.type) ?? '',
      ...(optNum(v.e) !== undefined ? { e: optNum(v.e) } : {}), ...(optNum(v.nu) !== undefined ? { nu: optNum(v.nu) } : {}),
      ...(optNum(v.density) !== undefined ? { density: optNum(v.density) } : {}), ...(optNum(v.alpha) !== undefined ? { alpha: optNum(v.alpha) } : {}),
    } : null)),
    loadGroups: uniqueIds(take(data.loadGroups, (v) => (isObject(v) && str(v.id) ? { id: str(v.id)!, name: str(v.name) ?? str(v.id)!, type: str(v.type) ?? '' } : null))),
    loads: uniqueIds(take(data.loads, load)),
  };
  const a = analysis(data.analysis, (n) => { dropped += n; });
  if (a) snap.analysis = a;
  return { snap, dropped };
}
