import { pileCentres } from '../model/foundation/piles';
import { GRAVITY_CASES, LATERAL_CASES } from '../engine/detailing/service-reaction';
import type { Reaction3D } from '../engine/types-3d';
import type { FootingAction, FootingColumn, FootingDemand, FootingSoil, ModelledFooting } from './footing-types';

export interface FootingRecord {
  id: number; name: string; nodeId: number; kind: string;
  B: number; L: number; thickness: number; rotationDeg: number;
  eccentricityB: number; eccentricityL: number;
  cover: number; foundingElevation: number; soilProfileId: number | null;
  anchor?: [number, number]; supportedNodeIds?: number[];
  straps?: Array<{ toFootingId: number; nodeId?: number }>;
  piles?: { count: number; diameter: number; length: number; spacing: number };
}

type Reactions = { reactions?: readonly Reaction3D[] };

export interface FootingDemandInput {
  supportNodes: readonly number[];
  nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>;
  footings: readonly FootingRecord[];
  /** The column standing on a node, plan size along X and Y; null where none does. */
  columnAt(nodeId: number): (FootingColumn & { name: string; /** How far its section's centre stands off the node in plan, m. */ off?: readonly [number, number] }) | null;
  /** The soil a footing bears on: its own profile, else the project's default. */
  soilOf(profileId: number | null): FootingSoil | null;
  sets: ReadonlyArray<{ name: string; result: Reactions; deadFactors?: readonly number[]; /** Its earthquake cases at their factors, where the design tells them apart. */ quakes?: ReadonlyArray<{ name: string; factor: number; result: Reactions }> }>;
  /** The load cases solved apart, by type ('D', 'L', 'W', …). */
  cases: ReadonlyArray<{ type: string; result: Reactions }>;
  levelAt?(z: number): string;
  /** The walls that meet at the foundation, columns inside them or not: each stands on one footing (`FootingPier`). */
  piers?: readonly FootingPier[];
}

/** A group of walls at the foundation and the columns inside them: the supported nodes along their base, the plan box their footprint fills, m, and its area, m². */
export interface FootingPier {
  key: string; name: string;
  nodes: number[];
  box: { x0: number; y0: number; x1: number; y1: number };
  area: number;
  /** Up to the first floor, m. */
  storey?: number;
  /** The bottom storey's walls, by row key. */
  walls: string[];
  /** Its section in plan, global X and Y, m. */
  outline?: Array<{ x: number; y: number }>;
  /** The voids its walls close, as `outline`. */
  holes?: Array<Array<{ x: number; y: number }>>;
}

const reactionAt = (r: Reactions, node: number) => r.reactions?.find((x) => x.nodeId === node);

/** The reactions at every node, or null when the result lacks any of them: a sum over the nodes read is no footing's load. */
function reactionsAt<P>(r: Reactions, pts: ReadonlyArray<{ n: number; p: P }>): Array<Reaction3D & { p: P }> | null {
  const out: Array<Reaction3D & { p: P }> = [];
  for (const { n, p } of pts) { const x = reactionAt(r, n); if (!x) return null; out.push({ ...x, p }); }
  return out;
}

const times = (a: FootingAction, k: number): FootingAction => ({ ...a, N: k * a.N, Mx: k * a.Mx, My: k * a.My, Vx: k * a.Vx, Vy: k * a.Vy });

const loads = (r: Pick<Reaction3D, 'fx' | 'fy' | 'fz' | 'mx' | 'my'>) => Math.abs(r.fz) + Math.abs(r.mx) + Math.abs(r.my) + Math.abs(r.fx) + Math.abs(r.fy) > 1e-9;

/** What the solve puts on a footing's nodes: each combination read at all of them (the rest named unread), the gravity cases summed where every one reached every node, and the lateral cases that load any. */
function readAt<P>(m: FootingDemandInput, pts: ReadonlyArray<{ n: number; p: P }>, sum: (combo: string, rs: Array<Reaction3D & { p: P }>) => FootingAction) {
  const combos: FootingAction[] = [], unread: string[] = [];
  for (const s of m.sets) {
    const rs = reactionsAt(s.result, pts);
    if (!rs) { unread.push(s.name); continue; }
    const f = s.deadFactors, quake = (s.quakes ?? []).map((q) => { const own = reactionsAt(q.result, pts); return own && times(sum(q.name, own), q.factor); });
    if (quake.includes(null)) { unread.push(s.name); continue; }
    combos.push({ ...sum(s.name, rs), ...(f?.length ? { dead: { least: Math.min(...f), most: Math.max(...f) } } : {}), ...(quake.length ? { quake: quake as FootingAction[] } : {}) });
  }
  const gravity = m.cases.filter((k) => GRAVITY_CASES.has(k.type)).map((k) => ({ type: k.type, rs: reactionsAt(k.result, pts) }));
  const whole = gravity.length > 0 && gravity.every((g) => g.rs);
  const lateral = m.cases.filter((k) => LATERAL_CASES.has(k.type) && pts.some(({ n }) => { const r = reactionAt(k.result, n); return !!r && loads(r); })).length;
  return {
    combos, lateralLeftOut: lateral, ...(unread.length ? { unread } : {}),
    service: whole ? sum('D + L', gravity.flatMap((g) => g.rs!)) : null,
    ...(whole ? { permanent: gravity.filter((g) => g.type === 'D').flatMap((g) => g.rs!).reduce((t, r) => t + r.fz, 0) } : {}),
  };
}

/** What the structure puts on its footing: the support's reaction turned round. */
export const actionOf = (combo: string, r: Pick<Reaction3D, 'fx' | 'fy' | 'fz' | 'mx' | 'my'>): FootingAction =>
  ({ combo, N: r.fz, Mx: -r.mx, My: -r.my, Vx: -r.fx, Vy: -r.fy });

/** A combined footing of two columns the sheets design: square to the axes, as `combineFootings` and the sheets make it. */
const offQuarter = (f: Pick<FootingRecord, 'rotationDeg'>) => { const r = ((f.rotationDeg % 90) + 90) % 90; return Math.min(r, 90 - r) > 1e-6; };

const designedCombined = (f: FootingRecord) => f.kind === 'combined' && f.supportedNodeIds?.length === 1 && !offQuarter(f);

const pilesStated = (f: FootingRecord) => f.kind === 'pileCap' && !!f.piles && f.piles.count > 0 && f.piles.diameter > 0 && f.piles.length > 0 && (f.piles.count < 2 || f.piles.spacing > 0);

function modelled(f: FootingRecord, all: readonly FootingRecord[]): ModelledFooting {
  const quarter = ((Math.round(f.rotationDeg / 90) % 4) + 4) % 4;
  const outOfScope = designedCombined(f) ? undefined : (f.kind !== 'isolated' && !pilesStated(f)) || (f.supportedNodeIds?.length ?? 0) > 0 ? 'kind' as const : offQuarter(f) ? 'rotated' as const : undefined;
  const straps = (f.straps ?? []).map((s) => s.nodeId ?? all.find((g) => g.id === s.toFootingId)?.nodeId).filter((n): n is number => n !== undefined);
  const [B, L] = quarter % 2 ? [f.L, f.B] : [f.B, f.L];
  const turn = (b: number, l: number): [number, number] => {
    const c = [1, 0, -1, 0][quarter]!, sn = [0, 1, 0, -1][quarter]!;
    return [b * c - l * sn, b * sn + l * c];
  };
  const [ex, ey] = turn(f.eccentricityB, f.eccentricityL);
  const piles = pilesStated(f) ? { diameter: f.piles!.diameter, length: f.piles!.length, spacing: f.piles!.spacing, at: pileCentres(f.piles!).map(([u, v]) => turn(u, v)) } : undefined;
  const anchor = f.anchor ? turn(f.anchor[0], f.anchor[1]) : undefined;
  return {
    id: f.id, name: f.name, B, L, h: f.thickness, ex, ey,
    cover: f.cover, founding: f.foundingElevation, ...(anchor ? { anchor } : {}), ...(straps.length ? { straps } : {}), ...(piles ? { piles } : {}), ...(outOfScope ? { outOfScope } : {}),
  };
}

/** A modelled footing with its centre read from where the column stands, which its node is not under when the column is offset. */
const aboutColumn = (f: ModelledFooting, node: { x: number; y: number }, at: { x: number; y: number }): ModelledFooting =>
  ({ ...f, ex: f.ex + (node.x - at.x), ey: f.ey + (node.y - at.y) });

/** The reactions at several nodes as one action about `c`, m: their forces summed and their moments carried there. */
export function summedAction(combo: string, rs: ReadonlyArray<Reaction3D & { x: number; y: number }>, c: { x: number; y: number }): FootingAction {
  const t = { fx: 0, fy: 0, fz: 0, mx: 0, my: 0 };
  for (const r of rs) {
    t.fx += r.fx; t.fy += r.fy; t.fz += r.fz;
    t.mx += r.mx + (r.y - c.y) * r.fz;
    t.my += r.my - (r.x - c.x) * r.fz;
  }
  return actionOf(combo, t);
}

/** A footing the model holds under every node of a pier, read about the pier's box centre. */
function modelledPier(p: FootingPier, all: readonly FootingRecord[], nodes: FootingDemandInput['nodes']): ModelledFooting | undefined {
  const f = all.find((g) => p.nodes.every((n) => g.nodeId === n || g.supportedNodeIds?.includes(n)));
  const at = f ? nodes.get(f.nodeId) : undefined;
  if (!f || !at) return undefined;
  const c = { x: (p.box.x0 + p.box.x1) / 2, y: (p.box.y0 + p.box.y1) / 2 };
  const m = modelled({ ...f, kind: f.kind === 'pileCap' ? 'pileCap' : 'isolated', supportedNodeIds: [] }, all);
  return { ...m, ex: m.ex + at.x - c.x, ey: m.ey + at.y - c.y, ...(offQuarter(f) ? { outOfScope: 'rotated' as const } : {}) };
}

/** A pier's footing: the reactions of every node along its base summed about the centre of its box, which stands for its column. */
function pierDemand(p: FootingPier, m: FootingDemandInput): FootingDemand | null {
  const pts = p.nodes.map((n) => ({ n, p: m.nodes.get(n) })).filter((x): x is { n: number; p: { x: number; y: number; z?: number } } => !!x.p);
  if (!pts.length) return null;
  const c = { x: (p.box.x0 + p.box.x1) / 2, y: (p.box.y0 + p.box.y1) / 2 }, z = Math.min(...pts.map((x) => x.p.z ?? 0));
  const read = readAt(m, pts, (combo, rs) => summedAction(combo, rs.map((r) => ({ ...r, x: r.p.x, y: r.p.y })), c));
  const own = modelledPier(p, m.footings, m.nodes);
  const rep = pts.reduce((b, x) => (Math.hypot(x.p.x - c.x, x.p.y - c.y) < Math.hypot(b.p.x - c.x, b.p.y - c.y) ? x : b), pts[0]!);
  return {
    key: `footing:${p.key}`, name: p.name, level: m.levelAt?.(z), nodeId: rep.n, at: { x: c.x, y: c.y, z },
    column: { b: p.box.x1 - p.box.x0, h: p.box.y1 - p.box.y0, area: p.area, ...(p.storey ? { storey: p.storey } : {}) },
    ...read,
    soil: m.soilOf(own ? m.footings.find((f) => f.id === own.id)?.soilProfileId ?? null : null),
    ...(own ? { footing: own } : {}), pier: { key: p.key, nodes: p.nodes, walls: p.walls, ...(p.outline ? { outline: p.outline } : {}), ...(p.holes?.length ? { holes: p.holes } : {}), points: pts.map(({ p: q }) => ({ x: q.x, y: q.y })) },
  };
}

/**
 * One footing per supported column base and per modelled footing: the footing the model holds
 * there if any, the column's reactions in every combination and its service gravity load. Nodes
 * another footing carries as well (a combined footing's second column) are that footing's, and
 * the nodes of a pier's base its own footing's, which the model's footing under all of them is.
 */
export function footingDemands(m: FootingDemandInput): FootingDemand[] {
  const owner = new Map<number, string>();
  for (const p of m.piers ?? []) for (const n of p.nodes) owner.set(n, p.key);
  const groups = m.footings.filter((f) => (f.kind === 'strip' || f.kind === 'mat' || f.kind === 'combined') && !designedCombined(f)
    && new Set([f.nodeId, ...(f.supportedNodeIds ?? [])].map((n) => owner.get(n) ?? `n${n}`)).size >= 2);
  const inGroup = new Set(groups.flatMap((f) => [f.nodeId, ...(f.supportedNodeIds ?? [])]));
  const footings = m.footings.filter((f) => !groups.includes(f));
  m = { ...m, footings };
  const byNode = new Map<number, FootingRecord>();
  for (const f of [...m.footings].sort((a, b) => a.id - b.id)) if (!byNode.has(f.nodeId)) byNode.set(f.nodeId, f);
  const onPiers = new Set((m.piers ?? []).flatMap((p) => p.nodes));
  const pierFootings = new Set(m.footings.filter((f) => onPiers.has(f.nodeId)).map((f) => f.id));
  for (const id of pierFootings) for (const [n, f] of byNode) if (f.id === id) byNode.delete(n);
  const carried = new Set([...m.footings.filter((f) => !pierFootings.has(f.id)).flatMap((f) => f.supportedNodeIds ?? []), ...onPiers]);
  const own = (n: number): FootingDemand | null => {
    const p = m.nodes.get(n), col = m.columnAt(n);
    if (!p) return null;
    const at = { x: p.x + (col?.off?.[0] ?? 0), y: p.y + (col?.off?.[1] ?? 0) };
    const read = readAt(m, [{ n, p }], (combo, rs) => summedAction(combo, rs.map((r) => ({ ...r, x: r.p.x, y: r.p.y })), at));
    const z = p.z ?? 0;
    return {
      key: `footing:n${n}`, name: col?.name || `N${n}`, level: m.levelAt?.(z), nodeId: n, at: { ...at, z },
      column: col ? { b: col.b, h: col.h, ...(col.area !== undefined ? { area: col.area } : {}), ...(col.rowKey ? { rowKey: col.rowKey } : {}), ...(col.storey ? { storey: col.storey } : {}) } : null,
      ...read, soil: null,
    };
  };
  const nodes = [...new Set([...m.supportNodes.filter((n) => m.columnAt(n) || inGroup.has(n)), ...byNode.keys()])].filter((n) => !carried.has(n) && m.nodes.has(n));
  const out: FootingDemand[] = [];
  for (const n of nodes.sort((a, b) => a - b)) {
    const f = byNode.get(n), base = own(n)!;
    const second = f && designedCombined(f) ? own(f.supportedNodeIds![0]!) : null;
    out.push({
      ...base, name: f?.name || base.name,
      ...(f ? { footing: aboutColumn(modelled(f, m.footings), m.nodes.get(n)!, base.at) } : {}), soil: m.soilOf(f ? f.soilProfileId : null),
      ...(second ? { carried: second } : {}),
    });
  }
  for (const p of m.piers ?? []) { const d = pierDemand(p, m); if (d) out.push(d); }
  return groups.length ? withModelGroups(out, groups, m) : out;
}

/** The strips and mats the model holds under several footings: each member keeps its own demand with the group's plan read from its own axis. */
function withModelGroups(out: FootingDemand[], groups: readonly FootingRecord[], m: FootingDemandInput): FootingDemand[] {
  const held = new Map<string, { footing: ModelledFooting; soil: FootingSoil | null }>();
  for (const f of groups) {
    const nodes = new Set([f.nodeId, ...(f.supportedNodeIds ?? [])]);
    const members = out.filter((d) => (d.pier ? d.pier.nodes.every((n) => nodes.has(n)) : nodes.has(d.nodeId)));
    const at = m.nodes.get(f.nodeId);
    if (members.length < 2 || !at) continue;
    const base = modelled({ ...f, kind: 'isolated', supportedNodeIds: [] }, m.footings);
    const kind = f.kind === 'mat' ? 'mat' as const : 'strip' as const;
    const keys = members.map((d) => d.key);
    const soil = m.soilOf(f.soilProfileId);
    for (const d of members) { const { outOfScope: _o, ...rest } = base; held.set(d.key, { footing: { ...rest, ex: base.ex + at.x - d.at.x, ey: base.ey + at.y - d.at.y, group: { kind, members: keys }, ...(offQuarter(f) ? { outOfScope: 'rotated' as const } : {}) }, soil }); }
  }
  return out.map((d) => { const f = held.get(d.key); return f ? { ...d, footing: f.footing, soil: f.soil } : d; });
}
