import { modelStore } from '../../store/model.svelte';
import { analyzeKinematics3D, type KinematicResult3D } from '../../engine/kinematic-3d';
import { pairsCloserThan } from '../../engine/model-diagnostics';
import { weldTolerance } from '../../model/weld-tolerance';
import { PlateAnalysisError } from '../../engine/plate-analysis-refusal';
import { SolveAccountingError } from '../../engine/plate-accounting';

/** Two nodes nearer than this that nothing joins may be a member stopping short of the one it meets: a suspicion, never a finding, m. */
const NEAR = 0.05;
/** At most this many items of each kind; the rest are counted. */
const MAX_EACH = 5;

/**
 * One thing the review of a drafted building found: `proven` when the engine's own rank analysis
 * shows it (a mechanism, a part joined to no support), not when it only looks wrong (two nodes
 * close together that nothing joins). Where it is, by level and coordinates, what causes it and
 * what would mend it; nothing is mended by the review.
 */
export interface ReviewItem {
  proven: boolean;
  kind: 'floating' | 'mechanism' | 'near';
  level: string | null;
  at: [number, number, number];
  nodeIds: number[];
  elementIds: number[];
  cause: string;
  repair: string;
}

export interface DraftReview {
  items: ReviewItem[];
  /** Items left out past `MAX_EACH` of their kind. */
  omitted: number;
  /** Whether the rank analysis ran (it needs the plates meshed): without it no mechanism beyond the parts with no path to a support is claimed either way. */
  rank: 'available' | 'unavailable';
}

const f2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

function levelOf(z: number): string | null {
  const l = (modelStore.grid?.levels ?? []).find((x) => Math.abs(x.z - z) < 1e-3);
  return l ? l.name : null;
}

function where(nodes: readonly number[]): { level: string | null; at: [number, number, number] } {
  const pts = nodes.map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
  const low = pts.reduce((m, p) => ((p.z ?? 0) < (m.z ?? 0) ? p : m), pts[0]!);
  return { level: levelOf(low.z ?? 0), at: [low.x, low.y, low.z ?? 0] };
}

function elementsAt(nodes: ReadonlySet<number>): number[] {
  const out: number[] = [];
  for (const e of modelStore.elements.values()) if (nodes.has(e.nodeI) || nodes.has(e.nodeJ)) out.push(e.id);
  return out;
}

function kinematics(): KinematicResult3D | null {
  try {
    const input = modelStore.buildSolverInput3D(false, false, { expandMemberOffsets: false, uncut: true });
    return input ? analyzeKinematics3D(input) : null;
  } catch (error) {
    if (error instanceof PlateAnalysisError || error instanceof SolveAccountingError) return null;
    throw error;
  }
}

/** Point on a segment's line within `tol` of it, between its ends. */
function onSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }, tol: number): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  if (L2 < 1e-12) return false;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
  return t >= -1e-9 && t <= 1 + 1e-9 && Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy) <= tol;
}

function insideRing(p: { x: number; y: number }, r: ReadonlyArray<{ x: number; y: number }>): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i]!, b = r[j]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

/**
 * The parts of the model with no path to a support: through members, shells, connectors, links,
 * and a plate drawn but not yet meshed, which joins the nodes on or inside its outline at its
 * level as its mesh will. A part with no path to any support moves as a rigid body whatever its
 * stiffness: proven without the solve, so it holds before the slabs are meshed.
 */
function unsupportedParts(): number[][] {
  const parent = new Map<number, number>();
  const find = (n: number): number => { let r = n; while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!; parent.set(n, r); return r; };
  const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const used = new Set<number>();
  const touch = (n: number) => { if (!parent.has(n)) parent.set(n, n); used.add(n); };
  for (const e of modelStore.elements.values()) { touch(e.nodeI); touch(e.nodeJ); join(e.nodeI, e.nodeJ); }
  for (const shell of [...modelStore.quads.values(), ...modelStore.plates.values()]) { shell.nodes.forEach(touch); for (const n of shell.nodes) join(shell.nodes[0]!, n); }
  for (const c of (modelStore.model.connectors?.values() ?? []) as Iterable<{ nodeI: number; nodeJ: number }>) { touch(c.nodeI); touch(c.nodeJ); join(c.nodeI, c.nodeJ); }
  for (const c of (modelStore.model.constraints ?? []) as unknown as Array<{ masterNode?: number; slaveNode?: number; slaveNodes?: number[]; terms?: Array<{ nodeId?: number }> }>) {
    const ns = [c.masterNode, c.slaveNode, ...(c.slaveNodes ?? []), ...(c.terms ?? []).map((t) => t.nodeId)].filter((n): n is number => n !== undefined);
    ns.forEach(touch); for (const n of ns) join(ns[0]!, n);
  }
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as { surface?: { loops?: number[] } } | undefined;
    const ring = (g.members.nodes ?? []).slice(0, d?.surface?.loops?.[0] ?? (g.members.nodes ?? []).length).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (!d?.surface || ring.length < 3) continue;
    const z = ring[0]!.z ?? 0;
    ring.forEach((n) => touch(n.id));
    for (const n of ring) join(ring[0]!.id, n.id);
    for (const id of used) {
      const p = modelStore.nodes.get(id);
      if (!p || Math.abs((p.z ?? 0) - z) > 1e-3) continue;
      if (insideRing(p, ring) || ring.some((a, i) => onSegment(p, a, ring[(i + 1) % ring.length]!, 0.02))) join(ring[0]!.id, id);
    }
  }
  const held = new Set([...modelStore.supports.values()].map((s) => find(s.nodeId)));
  const parts = new Map<number, number[]>();
  for (const n of used) { const r = find(n); if (!held.has(r)) parts.set(r, [...(parts.get(r) ?? []), n]); }
  return [...parts.values()].filter((p) => elementsAt(new Set(p)).length > 0);
}

/** Pairs of nodes that hold something, nearer than `NEAR` and further than the weld (which the model's own check names), that no member, shell, connector or link joins. */
function nearPairs(): Array<[number, number, number]> {
  const used = new Set<number>();
  const joined = new Set<string>();
  const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); joined.add(key(e.nodeI, e.nodeJ)); }
  for (const shell of [...modelStore.quads.values(), ...modelStore.plates.values()]) {
    for (const n of shell.nodes) used.add(n);
    for (const a of shell.nodes) for (const b of shell.nodes) if (a !== b) joined.add(key(a, b));
  }
  for (const c of (modelStore.model.connectors?.values() ?? []) as Iterable<{ nodeI?: number; nodeJ?: number }>) if (c.nodeI !== undefined && c.nodeJ !== undefined) joined.add(key(c.nodeI, c.nodeJ));
  for (const c of (modelStore.model.constraints ?? []) as unknown as Array<{ masterNode?: number; slaveNode?: number; slaveNodes?: number[]; terms?: Array<{ nodeId?: number }> }>) {
    const ns = [c.masterNode, c.slaveNode, ...(c.slaveNodes ?? []), ...(c.terms ?? []).map((t) => t.nodeId)].filter((n): n is number => n !== undefined);
    for (const a of ns) for (const b of ns) if (a !== b) joined.add(key(a, b));
  }
  const ids = [...used].filter((n) => modelStore.nodes.has(n));
  const pts = ids.map((n) => modelStore.nodes.get(n)!);
  const weld = weldTolerance();
  return pairsCloserThan(pts, NEAR).flatMap(([i, j]) => {
    const a = pts[i]!, b = pts[j]!, d = Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
    return d > weld && !joined.has(key(ids[i]!, ids[j]!)) ? [[ids[i]!, ids[j]!, d] as [number, number, number]] : [];
  });
}

/** Members' free ends (a node of one member only, holding no support) within `NEAR` of another member they do not meet: a member that may stop short of it. */
function shortEnds(): Array<[number, number, number]> {
  const count = new Map<number, number>();
  for (const e of modelStore.elements.values()) for (const n of [e.nodeI, e.nodeJ]) count.set(n, (count.get(n) ?? 0) + 1);
  const held = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
  for (const c of (modelStore.model.connectors?.values() ?? []) as Iterable<{ nodeI: number; nodeJ: number }>) { held.add(c.nodeI); held.add(c.nodeJ); }
  for (const c of (modelStore.model.constraints ?? []) as unknown as Array<{ masterNode?: number; slaveNode?: number; slaveNodes?: number[]; terms?: Array<{ nodeId?: number }> }>) {
    for (const n of [c.masterNode, c.slaveNode, ...(c.slaveNodes ?? []), ...(c.terms ?? []).map((t) => t.nodeId)]) if (n !== undefined) held.add(n);
  }
  const out: Array<[number, number, number]> = [];
  const weld = weldTolerance();
  for (const [n, c] of count) {
    if (c !== 1 || held.has(n)) continue;
    const p = modelStore.nodes.get(n);
    if (!p) continue;
    for (const e of modelStore.elements.values()) {
      if (e.nodeI === n || e.nodeJ === n) continue;
      const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
      if (!a || !b) continue;
      const d = [b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)], w = [p.x - a.x, p.y - a.y, (p.z ?? 0) - (a.z ?? 0)];
      const L2 = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
      if (L2 < 1e-12) continue;
      const t = Math.max(0, Math.min(1, (w[0]! * d[0]! + w[1]! * d[1]! + w[2]! * d[2]!) / L2));
      const dist = Math.hypot(w[0]! - t * d[0]!, w[1]! - t * d[1]!, w[2]! - t * d[2]!);
      if (dist > weld && dist < NEAR) { out.push([n, e.id, dist]); break; }
    }
  }
  return out;
}

/**
 * A compact review of the building just drafted, from the engine's checks: the parts that stand on
 * no support and the mechanisms its rank analysis proves first, then the nodes close enough to be a
 * member stopping short. Nothing in the model is changed: no node merged, no support added.
 */
export function reviewDraft(): DraftReview {
  const items: ReviewItem[] = [];
  let omitted = 0;
  const push = (it: ReviewItem) => { if (items.filter((x) => x.kind === it.kind).length < MAX_EACH) items.push(it); else omitted++; };
  const inParts = new Set<number>();
  for (const part of unsupportedParts()) {
    part.forEach((n) => inParts.add(n));
    push({
      proven: true, kind: 'floating', ...where(part), nodeIds: part.slice(0, 8), elementIds: elementsAt(new Set(part)).slice(0, 8),
      cause: `${part.length} nodes joined to one another but with no path to a support: they move as one body`,
      repair: 'join them to what stands below (a column, a wall, a beam framing into a column) or give them a support',
    });
  }
  const k = kinematics();
  const rank = k && k.rankAnalysis === 'available' ? 'available' : 'unavailable';
  if (k && rank === 'available') {
    const free = k.unconstrainedDofs.filter((d) => !inParts.has(d.nodeId));
    const byLevel = new Map<string, typeof free>();
    for (const d of free) { const lv = levelOf(modelStore.nodes.get(d.nodeId)?.z ?? 0) ?? '?'; byLevel.set(lv, [...(byLevel.get(lv) ?? []), d]); }
    for (const [lv, ds] of byLevel) {
      const nodes = [...new Set(ds.map((d) => d.nodeId))];
      push({
        proven: true, kind: 'mechanism', ...where(nodes), level: lv === '?' ? null : lv, nodeIds: nodes.slice(0, 8), elementIds: elementsAt(new Set(nodes)).slice(0, 8),
        cause: `nothing holds ${[...new Set(ds.map((d) => d.dof))].join(', ')} at ${nodes.length} node${nodes.length === 1 ? '' : 's'}: a mechanism`,
        repair: 'add the member or the restraint that direction lacks, or release fewer member ends there',
      });
    }
  }
  for (const [a, b, d] of nearPairs()) {
    if (inParts.has(a) && inParts.has(b)) continue;
    push({
      proven: false, kind: 'near', ...where([a, b]), nodeIds: [a, b], elementIds: elementsAt(new Set([a, b])).slice(0, 6),
      cause: `two nodes ${f2(d * 100)} cm apart that nothing joins`,
      repair: 'if a member was meant to meet the other there, end it on that node; if the gap is meant, leave it',
    });
  }
  for (const [n, e, d] of shortEnds()) {
    if (inParts.has(n) || items.some((x) => x.kind === 'near' && x.nodeIds.includes(n))) continue;
    push({
      proven: false, kind: 'near', ...where([n]), nodeIds: [n], elementIds: [e, ...elementsAt(new Set([n]))].slice(0, 6),
      cause: `a member ends ${f2(d * 100)} cm from member ${e} without meeting it`,
      repair: 'if it was meant to frame into that member, end it on it; if the gap is meant, leave it',
    });
  }
  items.sort((x, y) => Number(y.proven) - Number(x.proven));
  return { items, omitted, rank };
}

/** The review as lines short enough to send back to the AI with the draft. */
export function reviewLines(r: DraftReview): string[] {
  const at = (it: ReviewItem) => `${it.level ?? `z ${f2(it.at[2])}`} at ${f2(it.at[0])}, ${f2(it.at[1])}`;
  const lines = r.items.map((it) => `${it.proven ? 'proven' : 'suspected'} ${it.kind} (${at(it)}; nodes ${it.nodeIds.join(', ')}): ${it.cause}; ${it.repair}`);
  if (r.omitted) lines.push(`${r.omitted} more of the same kinds left out`);
  if (r.rank === 'unavailable') lines.push('the rank analysis needs the plates meshed and did not run: beyond parts with no path to a support, no mechanism is claimed either way');
  return lines;
}
