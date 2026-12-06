/**
 * A column's span from one storey to another, changed after it was drawn: the storeys it leaves
 * lose their pieces, the storeys it reaches get pieces like its nearest one (same section, turn,
 * offset and material), and all of them stay one column with one name. One undo step.
 */
import { modelStore } from '../../store/model.svelte';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { sortedLevels, type Level } from '../grid';
import { nodeFinder, nodeZ } from './draw-on-plan';

interface Piece { id: number; lo: number; hi: number; z0: number }
const data = (g: { data?: unknown }) => g.data as PhysicalData | undefined;

/** A column's pieces, bottom up, with the storeys they are in (indexes into the sorted levels). */
export function columnPieces(groupId: number, levels: readonly Level[] = sortedLevels(modelStore.grid)): Piece[] {
  const g = modelStore.model.groups.get(groupId);
  // A piece cut between two levels (a landing's beam frames in there) spans the storey it is in.
  const below = (z: number) => levels.reduce((k, l, i) => (l.z <= z + 0.05 ? i : k), -1);
  const above = (z: number) => levels.findIndex((l) => l.z >= z - 0.05);
  const out: Piece[] = [];
  for (const id of g?.members.elements ?? []) {
    const e = modelStore.elements.get(id);
    const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
    if (!e || !a || !b) continue;
    const [z0, z1] = [(a.z ?? 0), (b.z ?? 0)].sort((p, q) => p - q) as [number, number];
    out.push({ id, lo: below(z0), hi: above(z1), z0 });
  }
  return out.sort((p, q) => p.z0 - q.z0);
}

const orphan = (n: number) => ![...modelStore.elements.values()].some((e) => e.nodeI === n || e.nodeJ === n)
  && ![...modelStore.quads.values(), ...modelStore.plates.values()].some((q) => q.nodes.includes(n))
  && ![...modelStore.model.groups.values()].some((g) => g.members.nodes?.includes(n));
/** A node left with nothing on it goes, and its support with it. */
function dropIfOrphan(n: number) {
  if (!orphan(n)) return;
  for (const [id, s] of modelStore.supports) if (s.nodeId === n) modelStore.removeSupport(id);
  modelStore.removeNode(n);
}

/**
 * Spans the column from `fromId` to `toId`. False when the levels are not a span of two or more, or
 * the column has no piece to copy from.
 */
export function setColumnRange(groupId: number, fromId: string, toId: string): boolean {
  const levels = sortedLevels(modelStore.grid);
  const lo = levels.findIndex((l) => l.id === fromId), hi = levels.findIndex((l) => l.id === toId);
  const g = modelStore.model.groups.get(groupId);
  if (!g || g.kind !== PHYSICAL_GROUP_KIND || lo < 0 || hi <= lo) return false;
  const pieces = columnPieces(groupId, levels).filter((p) => p.lo >= 0 && p.hi > p.lo);
  if (!pieces.length) return false;
  const shape = new Map(pieces.map((p) => {
    const e = modelStore.elements.get(p.id)!;
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const bottom = (a.z ?? 0) <= (b.z ?? 0) ? a : b;
    const off = e.offset?.frame === 'global' ? (bottom.id === e.nodeI ? e.offset.i : e.offset.j) : undefined;
    return [p.id, { x: bottom.x, y: bottom.y, off, sectionId: e.sectionId, materialId: e.materialId, rollAngle: e.rollAngle ?? 0 }];
  }));
  const oldBase = baseNode(groupId);
  const baseSupport = oldBase === undefined ? undefined : [...modelStore.supports.values()].find((s) => s.nodeId === oldBase);
  modelStore.batch(() => {
    const nodeAt = nodeFinder();
    const keep: number[] = [];
    for (const p of pieces) {
      if (p.lo >= lo && p.hi <= hi) { keep.push(p.id); continue; }
      const e = modelStore.elements.get(p.id)!;
      const ends = [e.nodeI, e.nodeJ];
      modelStore.removeElement(p.id);
      for (const n of ends) dropIfOrphan(n);
    }
    const near = (k: number) => shape.get(pieces.reduce((best, p) => (Math.abs(p.lo - k) < Math.abs(best.lo - k) ? p : best), pieces[0]!).id)!;
    for (let k = lo; k < hi; k++) {
      if (pieces.some((p) => p.lo === k && keep.includes(p.id))) continue;
      const proto = near(k);
      const i = nodeAt(proto.x, proto.y, levels[k]!.z), j = nodeAt(proto.x, proto.y, levels[k + 1]!.z);
      const id = modelStore.addElement(i, j);
      const moved = proto.off && Math.hypot(proto.off.x, proto.off.y, proto.off.z ?? 0) > 1e-9;
      modelStore.updateElement(id, { sectionId: proto.sectionId, materialId: proto.materialId, rollAngle: proto.rollAngle, ...(moved ? { offset: { frame: 'global' as const, i: proto.off, j: proto.off } } : {}) } as never);
      keep.push(id);
    }
    const keptNodes = new Set(keep.map((id) => modelStore.elements.get(id)!).flatMap((e) => [e.nodeI, e.nodeJ]));
    if (baseSupport && !keptNodes.has(baseSupport.nodeId) && modelStore.nodes.has(baseSupport.nodeId)) modelStore.removeSupport(baseSupport.id);
    const base = [...keptNodes].find((n) => Math.abs(nodeZ(n) - levels[0]!.z) < 1e-6);
    if (lo === 0 && base !== undefined && data(g)?.kind === 'column' && ![...modelStore.supports.values()].some((s) => s.nodeId === base)) modelStore.addSupport(base, baseSupport?.type ?? 'fixed3d');
    const data0 = g.data as PhysicalData | undefined;
    modelStore.setGroupMembers(groupId, { ...g.members, elements: keep });
    modelStore.setGroupData(groupId, { ...(data0 ?? {}), levelFrom: fromId, levelTo: toId } as unknown as Record<string, unknown>);
  });
  return true;
}

/** The node a column stands on: the lowest of its lowest piece. */
function baseNode(groupId: number): number | undefined {
  const p = columnPieces(groupId)[0];
  const e = p ? modelStore.elements.get(p.id) : undefined;
  return e ? [e.nodeI, e.nodeJ].sort((a, b) => (modelStore.nodes.get(a)?.z ?? 0) - (modelStore.nodes.get(b)?.z ?? 0))[0] : undefined;
}

/** Fix a column's base, or free it; one undo step. */
export function setColumnBase(groupId: number, fixed: boolean): boolean {
  const n = baseNode(groupId);
  if (n === undefined) return false;
  const had = [...modelStore.supports.values()].filter((s) => s.nodeId === n);
  if (fixed === had.length > 0) return true;
  modelStore.batch(() => {
    if (fixed) modelStore.addSupport(n, 'fixed3d');
    else for (const s of had) modelStore.removeSupport(s.id);
  });
  return true;
}

/** Give a column the sections, buckling factors and head releases of another, storey by storey; one undo step. */
export function copyColumnFrom(target: number, source: number, resize: (id: number, b: number, h: number) => boolean): number {
  const from = new Map(columnPieces(source).map((p) => [p.lo, p.id]));
  let n = 0;
  modelStore.batch(() => {
    for (const p of columnPieces(target)) {
      const s = from.get(p.lo);
      const se = s !== undefined ? modelStore.elements.get(s) : undefined;
      if (!se) continue;
      const sec = modelStore.sections.get(se.sectionId);
      const rect = !!sec?.b && !!sec?.h && !sec.composite && (!sec.shape || sec.shape === 'rect');
      if (rect) resize(p.id, sec!.b!, sec!.h!);
      else modelStore.updateElement(p.id, { sectionId: se.sectionId });
      modelStore.updateElement(p.id, { kStrong: se.kStrong, kWeak: se.kWeak, releaseJ: se.releaseJ } as never);
      n++;
    }
  });
  return n;
}

/** Rename columns C1, C2, … in the order given; the others follow in their own order. */
export function renumberColumns(order: readonly number[]): void {
  const cols = [...modelStore.model.groups.values()].filter((g) => g.kind === PHYSICAL_GROUP_KIND && data(g)?.kind === 'column')
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const rest = cols.filter((g) => !order.includes(g.id)).map((g) => g.id);
  modelStore.batch(() => {
    [...order, ...rest].forEach((id, k) => modelStore.renameGroup(id, `__C${k + 1}`));
    [...order, ...rest].forEach((id, k) => modelStore.renameGroup(id, `C${k + 1}`));
  });
}
