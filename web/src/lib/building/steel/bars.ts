import { catalogueGradeFamily } from '../../engine/steel/grade-family';
import { materialFamilyOf } from '../../engine/steel/material-family';
import { computeLocalAxes3D } from '../../engine/local-axes-3d';
import { memberReferenceLine } from '../../engine/member-offsets';
import { modelStore, type Element } from '../../store/model.svelte';
import { add, dot, length, sub, unit, type Vec3 } from '../solids';
import { depthOf, profileOf, widthOf, type Profile } from './profile';

export type BarRole = 'column' | 'beam' | 'brace';
/** A piece of steel as it is brought to site: one or more members of the model in line, of one profile, that nothing interrupts. */
export interface Bar {
  id: string;
  elements: number[];
  /** The nodes it goes through, from one end to the other, and how far along each is, m. */
  nodes: number[]; at: number[];
  a: Vec3; b: Vec3; length: number;
  x: Vec3; y: Vec3; z: Vec3;
  /** The profile at its first end, and at the other where it is of variable section. */
  profile: Profile; end: Profile;
  role: BarRole;
  /** It carries axial force alone in the model. */
  pinned: boolean;
  /** At each end, whether the model lets it turn there. */
  released: [boolean, boolean];
  materialId: number;
  /** The side it sits on what carries it, where the model says so, and whether the model already has it there. */
  toward?: Vec3; placed: boolean;
}

const LINE = Math.cos((0.6 * Math.PI) / 180);
const TURN = Math.cos((2 * Math.PI) / 180);
const nodeAt = (id: number): Vec3 | null => { const n = modelStore.nodes.get(id); if (!n) return null; const { x, y, z } = n; return [x, y, z ?? 0]; };

export const isSteel = (materialId: number): boolean => { const m = modelStore.materials.get(materialId); return !!m && materialFamilyOf(m as never, catalogueGradeFamily).family === 'steel'; };

interface Piece { e: Element; i: Vec3; j: Vec3; x: Vec3; y: Vec3; z: Vec3; L: number; p: Profile; q: Profile; secI: number; secJ: number }

function pieceOf(e: Element): Piece | null {
  const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ), sec = modelStore.sections.get(e.sectionId);
  if (!a || !b || !sec || e.slabRib !== undefined || !isSteel(e.materialId)) return null;
  const other = e.variableSection ? modelStore.sections.get(e.variableSection.sectionJ) : undefined, p = profileOf(sec), q = other ? profileOf(other) : p;
  if (!p || !q) return null;
  const line = memberReferenceLine(e, a, b, modelStore.sections), i: Vec3 = [line.i.x, line.i.y, line.i.z], j: Vec3 = [line.j.x, line.j.y, line.j.z], L = length(sub(j, i));
  if (L < 1e-3) return null;
  const stated = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
  const ax = computeLocalAxes3D({ ...a, z: a.z ?? 0 } as never, { ...b, z: b.z ?? 0 } as never, stated, e.rollAngle), turn = ((sec.rotation ?? 0) * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
  const mix = (m: number, n: number): Vec3 => [ax.ey[0] * m + ax.ez[0] * n, ax.ey[1] * m + ax.ez[1] * n, ax.ey[2] * m + ax.ez[2] * n];
  return { e, i, j, x: unit(sub(j, i)), y: mix(c, s), z: mix(-s, c), L, p, q: q.rings[0]!.outer.length === p.rings[0]!.outer.length ? q : p, secI: e.sectionId, secJ: e.variableSection?.sectionJ ?? e.sectionId };
}

const free = (r: { my: boolean; mz: boolean } | undefined) => !!r && (r.my || r.mz);
const releasedAt = (e: Element, node: number): boolean => e.type === 'truss' || free(e.nodeI === node ? e.releaseI : e.releaseJ);
const taper = (p: Piece) => (depthOf(p.q) - depthOf(p.p)) / p.L;

/** Whether two members are one piece of steel where they meet. */
function goesOn(p: Piece, q: Piece, node: number): boolean {
  if (p.e.materialId !== q.e.materialId || releasedAt(p.e, node) !== releasedAt(q.e, node) || (releasedAt(p.e, node) && p.e.type !== 'truss')) return false;
  const outP = p.e.nodeI === node ? 1 : -1, outQ = q.e.nodeI === node ? 1 : -1;
  if (dot(p.x, q.x) * outP * outQ > -LINE) return false;
  if ((outP > 0 ? p.secI : p.secJ) !== (outQ > 0 ? q.secI : q.secJ) || Math.abs(taper(p) * outP + taper(q) * outQ) > 2e-3) return false;
  if (length(sub(outP > 0 ? p.i : p.j, outQ > 0 ? q.i : q.j)) > 1e-3) return false;
  const same = dot(p.x, q.x) > 0 ? 1 : -1;
  return Math.abs(dot(p.z, q.z)) > TURN && (same * dot(p.y, q.y) * dot(p.z, q.z) > 0 || p.p.shape === 'i' || p.p.shape === 'box' || p.p.shape === 'tube');
}

const roleOf = (x: Vec3): BarRole => { const up = Math.abs(x[2]); return up > Math.sin((70 * Math.PI) / 180) ? 'column' : up > Math.sin((30 * Math.PI) / 180) ? 'brace' : 'beam'; };

/** The steel of the model as pieces, before anything is cut: members in line that are the same profile are one. */
export function steelBars(): { bars: Bar[]; left: number[] } {
  const pieces = new Map<number, Piece>(), left: number[] = [], at = new Map<number, number[]>();
  for (const e of modelStore.elements.values()) {
    const p = pieceOf(e);
    if (!p) { if (isSteel(e.materialId) && e.slabRib === undefined) left.push(e.id); continue; }
    pieces.set(e.id, p);
    for (const n of [e.nodeI, e.nodeJ]) at.set(n, [...(at.get(n) ?? []), e.id]);
  }
  const next = (id: number, node: number): number | null => { const p = pieces.get(id)!, on = at.get(node)!.filter((o) => o !== id && goesOn(p, pieces.get(o)!, node)); return on.length === 1 ? on[0]! : null; };
  const seen = new Set<number>(), bars: Bar[] = [];
  for (const id of pieces.keys()) {
    if (seen.has(id)) continue;
    const walk = (from: number, node: number): Array<[number, number]> => { const out: Array<[number, number]> = []; let e = from, n = node; for (;;) { const k = next(e, n); if (k === null || k === id || out.some(([o]) => o === k)) return out; const q = pieces.get(k)!.e; n = q.nodeI === n ? q.nodeJ : q.nodeI; out.push([k, n]); e = k; } };
    const own = pieces.get(id)!.e, before = walk(id, own.nodeI).reverse(), after = walk(id, own.nodeJ);
    const ring = before.some(([k]) => after.some(([o]) => o === k)) ? [] : before;
    const elements = [...ring.map(([k]) => k), id, ...after.map(([k]) => k)], nodes = [...ring.map(([, n]) => n), own.nodeI, own.nodeJ, ...after.map(([, n]) => n)];
    for (const k of elements) seen.add(k);
    const first = pieces.get(elements[0]!)!, last = pieces.get(elements[elements.length - 1]!)!, startsAtI = first.e.nodeI === nodes[0], endsAtJ = last.e.nodeJ === nodes[nodes.length - 1];
    const a = startsAtI ? first.i : first.j, b = endsAtJ ? last.j : last.i, x = unit(sub(b, a)), square = (v: Vec3): Vec3 => { const k = dot(v, x); return unit([v[0] - x[0] * k, v[1] - x[1] * k, v[2] - x[2] * k]); };
    const toward = elements.map((k) => (pieces.get(k)!.e as { seat?: { toward: Vec3 } }).seat?.toward).find(Boolean);
    bars.push({
      id: `s${Math.min(...elements)}`, elements, nodes, at: nodes.map((n) => dot(sub(nodeAt(n)!, a), x)), a, b, length: length(sub(b, a)), x, y: square(first.y), z: square(first.z),
      profile: startsAtI ? first.p : first.q, end: endsAtJ ? last.q : last.p, role: roleOf(x), pinned: elements.every((k) => pieces.get(k)!.e.type === 'truss'),
      released: [releasedAt(first.e, nodes[0]!), releasedAt(last.e, nodes[nodes.length - 1]!)], materialId: first.e.materialId, placed: elements.some((k) => !!pieces.get(k)!.e.offset), ...(toward ? { toward } : {}),
    });
  }
  return { bars, left };
}

/** The profile's reach from the bar's axis towards a direction of space, m. */
export function reachTo(b: Bar, n: Vec3, far = false): number { const p = far ? b.end : b.profile, y = dot(b.y, n), z = dot(b.z, n); return Math.max(...p.rings.flatMap((r) => r.outer.map((q) => q[0] * y + q[1] * z))); }
export const pointOn = (b: Bar, s: number): Vec3 => add(b.a, [b.x[0] * s, b.x[1] * s, b.x[2] * s]);
export const nodePoint = nodeAt;
export const light = (p: Profile): boolean => p.shape === 'angle' || p.shape === 'tube' || p.shape === 'bar' || p.shape === 'tee' || (p.shape === 'other') || widthOf(p) < 0.03;
