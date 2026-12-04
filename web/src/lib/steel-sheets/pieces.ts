/**
 * The pieces a steel structure is fabricated in: each run of collinear members between joints
 * (`memberLengths`' chain), of one section and one grade, with the level it stands on, its length
 * between axes and its cut length. A beam or a brace framing into a column is cut to the column's
 * face; a column runs between its end nodes.
 */
import type { Element, Node, Section } from '../store/model.svelte';
import type { Level } from '../model/grid';
import { memberLengths, type LengthModel } from '../engine/steel/unbraced-length';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { steelRole, ROLE_ORDER, type SteelRole } from './groups';

export interface SteelPiece {
  key: string;
  role: SteelRole;
  /** Its number within its role, in the order the sheet lists them (by level, then plan position). */
  index: number;
  elementIds: number[];
  sectionId: number;
  materialId: number;
  /** The design group whose profile it takes (`groups.ts`). */
  groupKey: string;
  startNode: number;
  endNode: number;
  /** Between the axes of its end joints, m. */
  length: number;
  /** As it is cut: a beam or brace less the half-depth of the column it frames into at each end, m. */
  cutLength: number;
  /** The height it stands on: its lower end, m. */
  z: number;
  /** The model's level at that height, when there is one; with no levels in the model, the height itself (+4.00). */
  level?: string;
}

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LEVEL_TOL = 0.05;

export interface PieceModel extends LengthModel {
  elements: ReadonlyMap<number, Element>;
  nodes: ReadonlyMap<number, Node>;
  sections: ReadonlyMap<number, Section>;
}

/** The level a height belongs to: the one at it, else the highest one under it. */
export function levelAt(z: number, levels: readonly Level[]): string | undefined {
  const at = levels.find((l) => Math.abs(l.z - z) <= LEVEL_TOL);
  if (at) return at.name;
  return [...levels].filter((l) => l.z < z).sort((a, b) => b.z - a.z)[0]?.name;
}

/**
 * The pieces of the given steel members, ordered columns, beams, braces and each role by level
 * then plan position. A chain that changes section or grade along its length is split there.
 */
export function steelPieces(model: PieceModel, ids: readonly number[], groupOf: (id: number) => string, levels: readonly Level[] = []): SteelPiece[] {
  const want = new Set(ids);
  const lengths = memberLengths(model);
  const seen = new Set<number>();
  const raw: Omit<SteelPiece, 'index' | 'cutLength'>[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const chain = (lengths.get(id)?.chain ?? [id]).filter((c) => want.has(c));
    const first = model.elements.get(id)!;
    const run = chain.filter((c) => { const e = model.elements.get(c)!; return e.sectionId === first.sectionId && e.materialId === first.materialId; });
    for (const c of run) seen.add(c);
    const [startNode, endNode] = ends(run, model.elements);
    const a = model.nodes.get(startNode), b = model.nodes.get(endNode);
    if (!a || !b) continue;
    const length = run.reduce((s, c) => s + elementLength(model, c), 0);
    const z = Math.min(a.z ?? 0, b.z ?? 0);
    const level = levels.length ? levelAt(z, levels) : `+${z.toFixed(2)}`;
    raw.push({
      key: `p${Math.min(...run)}`, role: steelRole(first, model.nodes), elementIds: run, sectionId: first.sectionId, materialId: first.materialId,
      groupKey: groupOf(id), startNode, endNode, length, z, ...(level ? { level } : {}),
    });
  }
  const columnsAt = columnsByNode(raw, model);
  const mid = (p: (typeof raw)[number]) => { const a = model.nodes.get(p.startNode)!, b = model.nodes.get(p.endNode)!; return [(a.x + b.x) / 2, (a.y + b.y) / 2]; };
  const sorted = [...raw].sort((p, q) => ROLE_ORDER.indexOf(p.role) - ROLE_ORDER.indexOf(q.role) || p.z - q.z || mid(p)[1]! - mid(q)[1]! || mid(p)[0]! - mid(q)[0]!);
  const counter = new Map<SteelRole, number>();
  return sorted.map((p) => {
    const index = (counter.get(p.role) ?? 0) + 1;
    counter.set(p.role, index);
    return { ...p, index, cutLength: p.role === 'column' ? p.length : Math.max(0, p.length - faceSetback(p, model, columnsAt)) };
  });
}

function elementLength(model: PieceModel, id: number): number {
  const e = model.elements.get(id), a = e && model.nodes.get(e.nodeI), b = e && model.nodes.get(e.nodeJ);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0;
}

/** The two nodes a chain ends at: the ones only one of its elements reaches. */
function ends(run: readonly number[], elements: ReadonlyMap<number, Element>): [number, number] {
  const count = new Map<number, number>();
  for (const id of run) { const e = elements.get(id)!; for (const n of [e.nodeI, e.nodeJ]) count.set(n, (count.get(n) ?? 0) + 1); }
  const free = [...count].filter(([, k]) => k === 1).map(([n]) => n);
  const e0 = elements.get(run[0]!)!;
  return free.length === 2 ? [free[0]!, free[1]!] : [e0.nodeI, e0.nodeJ];
}

type ColumnAt = { section: Section; ey: V; ez: V };

function columnsByNode(pieces: readonly Omit<SteelPiece, 'index' | 'cutLength'>[], model: PieceModel): Map<number, ColumnAt[]> {
  const out = new Map<number, ColumnAt[]>();
  for (const p of pieces) {
    if (p.role !== 'column') continue;
    const section = model.sections.get(p.sectionId);
    if (!section) continue;
    for (const id of p.elementIds) {
      const e = model.elements.get(id)!;
      const axes = axesOf(e, model);
      if (!axes) continue;
      for (const n of [e.nodeI, e.nodeJ]) {
        const list = out.get(n) ?? [];
        if (!list.some((c) => c.section === section)) list.push({ section, ...axes });
        out.set(n, list);
      }
    }
  }
  return out;
}

function axesOf(e: Element, model: PieceModel): { ex: V; ey: V; ez: V } | null {
  const a = model.nodes.get(e.nodeI), b = model.nodes.get(e.nodeJ);
  if (!a || !b) return null;
  const localY = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
  try {
    const ax = computeLocalAxes3D({ id: 0, x: a.x, y: a.y, z: a.z ?? 0 }, { id: 0, x: b.x, y: b.y, z: b.z ?? 0 }, localY, (e.rollAngle ?? 0) + (model.sections.get(e.sectionId)?.rotation ?? 0));
    return { ex: ax.ex as V, ey: ax.ey as V, ez: ax.ez as V };
  } catch { return null; }
}

/** What the columns at a piece's two ends take off its length: each one's half-extent along the piece. */
function faceSetback(p: Omit<SteelPiece, 'index' | 'cutLength'>, model: PieceModel, columnsAt: ReadonlyMap<number, ColumnAt[]>): number {
  const a = model.nodes.get(p.startNode)!, b = model.nodes.get(p.endNode)!;
  const L = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
  if (!(L > 0)) return 0;
  const d: V = [(b.x - a.x) / L, (b.y - a.y) / L, ((b.z ?? 0) - (a.z ?? 0)) / L];
  let off = 0;
  for (const n of [p.startNode, p.endNode]) {
    const half = Math.max(0, ...(columnsAt.get(n) ?? []).map((c) => (Math.abs(dot(d, c.ez)) * (c.section.h ?? 0) + Math.abs(dot(d, c.ey)) * (c.section.b ?? 0)) / 2));
    off += half;
  }
  return off;
}

/** The outside surface of a metre of the section, m²/m, the area a coat of paint covers; null for a shape it cannot tell. */
export function paintPerMetre(s: Pick<Section, 'shape' | 'h' | 'b' | 'tw'>): number | null {
  const h = s.h ?? 0, b = s.b ?? 0;
  if (!(h > 0)) return null;
  switch (s.shape) {
    case 'I': case 'H': case 'U': case 'C': return 2 * h + 4 * b - 2 * (s.tw ?? 0);
    case 'RHS': case 'L': case 'invL': case 'T': case 'rect': return 2 * (h + b);
    case 'CHS': return Math.PI * h;
    default: return null;
  }
}
