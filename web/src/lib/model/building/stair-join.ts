import { modelStore } from '../../store/model.svelte';
import { onAfterPlateMeshes, onConformedShells } from '../../store/physical-plates';
import { noteShellsReplaced } from '../../store/shells-replaced';
import { splitAtNodes } from '../edit/cut-members';
import { PLATE_EDGE_TOL } from '../physical/plate-analysis';
import { isCirculation, type StoredCirculation } from './circulation-on-plan';

type V = [number, number, number];
const pos = (id: number): V => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; };
const SPLIT_CAP = 400;
const END = 1e-9;

/** Whether a stair or ramp was joined to the slab it rests on, to be meshed with it. */
export function circulationJoined(g: { data?: unknown }): boolean {
  return !!(g.data as { circulation?: StoredCirculation } | undefined)?.circulation?.joined;
}

const isUpright = (nodes: readonly number[]) => {
  const zs = nodes.map((n) => modelStore.nodes.get(n)?.z ?? 0);
  return Math.max(...zs) - Math.min(...zs) > 1e-4;
};

/** Where on the edge `a`→`b` node `p` lies inside it, as a parameter, or null. */
function onEdge(p: V, a: V, b: V): number | null {
  const v: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  if (!(L2 > 0)) return null;
  const w: V = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = (w[0] * v[0] + w[1] * v[1] + w[2] * v[2]) / L2;
  if (t <= END || t >= 1 - END) return null;
  const d = Math.hypot(w[0] - t * v[0], w[1] - t * v[1], w[2] - t * v[2]);
  return d <= Math.max(PLATE_EDGE_TOL, 1e-6) ? t : null;
}

/**
 * A joined stair's plates cut where a node of a slab's mesh, or of its own, lies inside one of
 * their edges: each such plate is split in two across to its opposite edge, and the cut carried on
 * through the plates beyond it, so the two meshes share every node along the joint. The surface
 * loads of a split plate go on both halves. How many stairs changed.
 */
export function conformJoinedStairs(): number {
  let changed = 0;
  for (const g of [...modelStore.model.groups.values()]) {
    if (!isCirculation(g) || !circulationJoined(g)) continue;
    if (conformStair(g.id)) changed++;
  }
  return changed;
}

function conformStair(groupId: number): boolean {
  const others: number[] = [];
  const own = () => new Set(modelStore.model.groups.get(groupId)?.members.quads ?? []);
  {
    const mine = own();
    const seen = new Set<number>();
    for (const shells of [modelStore.quads, modelStore.plates]) for (const s of shells.values()) {
      if (mine.has(s.id) && shells === modelStore.quads) continue;
      if (isUpright(s.nodes)) continue;
      for (const n of s.nodes) if (!seen.has(n)) { seen.add(n); others.push(n); }
    }
  }
  const made: number[] = [];
  let splits = 0;
  for (; splits < SPLIT_CAP; splits++) {
    const quads = [...own()];
    const stairNodes = new Set(quads.flatMap((q) => modelStore.quads.get(q)?.nodes ?? []));
    const hit = firstHanging(quads, [...others, ...stairNodes]);
    if (!hit) break;
    const node = splitQuad(groupId, hit.quad, hit.edge, hit.node, hit.t);
    if (node === null) break;
    made.push(node);
  }
  if (made.length) {
    const near = barsNear(made);
    if (near.length) splitAtNodes(near, made);
  }
  return splits > 0;
}

function firstHanging(quads: readonly number[], candidates: readonly number[]): { quad: number; edge: number; node: number; t: number } | null {
  const pts = candidates.map((id) => ({ id, p: pos(id) }));
  for (const q of quads) {
    const shell = modelStore.quads.get(q);
    if (!shell) continue;
    const ns = shell.nodes;
    for (let k = 0; k < ns.length; k++) {
      const a = pos(ns[k]!), b = pos(ns[(k + 1) % ns.length]!);
      const lo = [0, 1, 2].map((i) => Math.min(a[i]!, b[i]!) - 1e-6), hi = [0, 1, 2].map((i) => Math.max(a[i]!, b[i]!) + 1e-6);
      for (const { id, p } of pts) {
        if (ns.includes(id) || p.some((x, i) => x < lo[i]! || x > hi[i]!)) continue;
        const t = onEdge(p, a, b);
        if (t !== null) return { quad: q, edge: k, node: id, t };
      }
    }
  }
  return null;
}

/** The quad cut from `node`, on its edge `edge` at `t`, across to its opposite edge; the node made or met there. */
function splitQuad(groupId: number, quadId: number, edge: number, node: number, t: number): number | null {
  const q = modelStore.quads.get(quadId);
  if (!q || q.nodes.length !== 4) return null;
  const n = (i: number) => q.nodes[(edge + i) % 4]!;
  const c = pos(n(2)), d = pos(n(3));
  const at: V = [d[0] + (c[0] - d[0]) * t, d[1] + (c[1] - d[1]) * t, d[2] + (c[2] - d[2]) * t];
  let across: number | null = null;
  for (const [id, m] of modelStore.nodes) if (Math.hypot(m.x - at[0], m.y - at[1], (m.z ?? 0) - at[2]) <= 1e-9) { across = id; break; }
  across ??= modelStore.addNode(at[0], at[1], at[2]);
  const meta = { ...(q.offset ? { offset: q.offset } : {}), ...(q.curved ? { curved: true as const } : {}) };
  const loads = modelStore.loads.filter((l) => (l.type === 'surface3d' || l.type === 'thermalQuad3d') && l.data.quadId === quadId && !l.data.on);
  const left = modelStore.addQuad([n(0), node, across, n(3)], q.materialId, q.thickness, meta);
  const right = modelStore.addQuad([node, n(1), n(2), across], q.materialId, q.thickness, meta);
  for (const l of loads) for (const id of [left, right]) {
    const { id: _id, quadId: _q, ...rest } = l.data as unknown as Record<string, unknown> & { id: number; quadId: number };
    if (l.type === 'surface3d') modelStore.addSurfaceLoad3D(id, (rest as { q: number }).q, rest.caseId as number | undefined, rest as never);
    else modelStore.addThermalLoadQuad3D(id, (rest as { dtUniform: number }).dtUniform, (rest as { dtGradient?: number }).dtGradient ?? 0, rest.caseId as number | undefined);
  }
  const g = modelStore.model.groups.get(groupId)!;
  const quads = (g.members.quads ?? []).flatMap((id) => (id === quadId ? [left, right] : [id]));
  modelStore.removeQuad(quadId);
  modelStore.setGroupMembers(groupId, { ...(modelStore.model.groups.get(groupId)?.members ?? g.members), quads });
  noteShellsReplaced([quadId], [left, right]);
  return across;
}

function barsNear(nodes: readonly number[]): number[] {
  const pts = nodes.map(pos);
  const out: number[] = [];
  for (const e of modelStore.elements.values()) {
    const a = pos(e.nodeI), b = pos(e.nodeJ);
    if (pts.some((p) => [0, 1, 2].every((i) => p[i]! >= Math.min(a[i]!, b[i]!) - 1e-4 && p[i]! <= Math.max(a[i]!, b[i]!) + 1e-4))) out.push(e.id);
  }
  return out;
}

onAfterPlateMeshes(conformJoinedStairs);
onConformedShells(() => new Set([...modelStore.model.groups.values()].filter((g) => isCirculation(g) && circulationJoined(g)).flatMap((g) => (g.members.quads ?? []).map((q) => `q${q}`))));
