/** One-way members in the solver input: which they are, the input with them as trusses or without some, and how the whole structure answers each. */
import type { ModelData } from './solver-service';
import type { AnalysisResults3D, ElementForces3D, SolverInput3D } from './types-3d';
import { computeLocalAxes3D } from './local-axes-3d';
import { stabiliseOrphanRotations3D } from './orphan-rotations-3d';
import { transverseToNodes, type MemberRef } from './member-loads';
import type { NonlinearStep } from './member-behaviour';
import type { OneWay, OneWayAnswers, UnitPair } from './slack-prediction';

type El = { behaviour?: string };
export type Curves = Partial<Record<'x' | 'y' | 'z', Array<[number, number]>>>;
export const hasCurves = (s: { curves?: Curves }) => !!s.curves && Object.values(s.curves).some((c) => (c?.length ?? 0) > 0);

/** Local axes of an input member, from the input's own nodes (offsets already expanded). */
export function inputRef(input: SolverInput3D, id: number): MemberRef | null {
  const e = input.elements.get(id);
  if (!e) return null;
  const a = input.nodes.get(e.nodeI), b = input.nodes.get(e.nodeJ);
  if (!a || !b) return null;
  const localY = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
  try {
    const ax = computeLocalAxes3D(a, b, localY, e.rollAngle, input.leftHand);
    return { elementId: id, nodeI: e.nodeI, nodeJ: e.nodeJ, axes: { ex: ax.ex, ey: ax.ey, ez: ax.ez, L: ax.L } };
  } catch { return null; }
}

/**
 * The input without `off`: members out, and the free nodes only they held out, with their loads.
 *
 * A supported node stays even when every member at it is out. The loads that slack members carry
 * are at their end nodes already (`transverseToNodes`), and at an anchor whose guys all went slack
 * that share is the support's to take: dropping the node would drop the load from the solve.
 */
export function withoutMembers(input: SolverInput3D, off: ReadonlySet<number>): SolverInput3D {
  if (off.size === 0) return { ...input, supports: new Map(input.supports) };
  const elements = new Map([...input.elements].filter(([id]) => !off.has(id)));
  const used = new Set<number>();
  for (const s of input.supports.values()) used.add(s.nodeId);
  for (const e of elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of input.quads?.values() ?? []) q.nodes.forEach((n: number) => used.add(n));
  for (const p of input.plates?.values() ?? []) p.nodes.forEach((n: number) => used.add(n));
  for (const c of (input.connectors?.values() ?? []) as Iterable<{ nodeI: number; nodeJ: number }>) { used.add(c.nodeI); used.add(c.nodeJ); }
  for (const c of input.constraints ?? []) for (const v of Object.values(c as unknown as Record<string, unknown>)) {
    if (typeof v === 'number') used.add(v);
    if (Array.isArray(v)) for (const x of v) if (typeof x === 'number') used.add(x);
  }
  // Dropping a loaded free node would turn a mechanism into a false equilibrium.
  const orphanLoads = new Map<number, number[]>();
  for (const load of input.loads) {
    if (load.type !== 'nodal' || used.has(load.data.nodeId) || (load.data.tendonOf !== undefined && off.has(load.data.tendonOf))) continue;
    const d = load.data;
    const sum = orphanLoads.get(d.nodeId) ?? [0, 0, 0, 0, 0, 0];
    [d.fx, d.fy, d.fz, d.mx, d.my, d.mz].forEach((v, i) => { sum[i] += v; });
    orphanLoads.set(d.nodeId, sum);
  }
  for (const [id, force] of orphanLoads) {
    if (force.some(v => Math.abs(v) > 1e-12)) throw new Error(`Unstable active set: loaded node ${id} is held only by slack members`);
  }
  const loads = input.loads.filter((l) => {
    const d = l.data as { elementId?: number; nodeId?: number; tendonOf?: number };
    if (d.elementId !== undefined && off.has(d.elementId)) return false;
    // A tendon is in its member: its anchors leave with it.
    if (d.tendonOf !== undefined && off.has(d.tendonOf)) return false;
    return d.nodeId === undefined || used.has(d.nodeId);
  });
  return {
    ...input,
    elements,
    nodes: new Map([...input.nodes].filter(([id]) => used.has(id))),
    supports: new Map([...input.supports].filter(([, s]) => used.has(s.nodeId))),
    loads,
  };
}

export const meanAxial = (f: ElementForces3D): number => (f.nStart + f.nEnd) / 2;
type Moved = { ux: number; uy: number; uz: number };
export const stretchOf = (axis: readonly number[], a: Moved, b: Moved): number =>
  (b.ux - a.ux) * axis[0]! + (b.uy - a.uy) * axis[1]! + (b.uz - a.uz) * axis[2]!;

/** What the one-way members of a solve carry and stretch, in the order of `ids`; null when one has no answer. */
export function readOneWay(results: AnalysisResults3D, ids: readonly number[], refs: ReadonlyMap<number, MemberRef>): UnitPair | null {
  const force = new Map(results.elementForces.map((f) => [f.elementId, f])), disp = new Map(results.displacements.map((d) => [d.nodeId, d]));
  const out: UnitPair = { force: new Float64Array(ids.length), stretch: new Float64Array(ids.length) };
  for (const [k, id] of ids.entries()) {
    const r = refs.get(id), f = force.get(id), a = r && disp.get(r.nodeI), b = r && disp.get(r.nodeJ);
    if (!f || !a || !b) return null;
    out.force[k] = meanAxial(f);
    out.stretch[k] = stretchOf(r.axes.ex, a, b);
  }
  return out;
}

/**
 * The solves that tell how the whole structure answers each one-way member (`slack-prediction.ts`):
 * one per member, on the structure of the loop's first pass. Null where something else decides the
 * active set too: cables, springs with a curve and lifting supports.
 */
export function oneWayPairs(model: ModelData, input: SolverInput3D): { ids: number[]; steps: NonlinearStep[]; read(results: AnalysisResults3D[]): OneWayAnswers | null } | null {
  for (const s of model.supports.values()) if ((s as { uplift?: boolean }).uplift || hasCurves(s)) return null;
  for (const e of model.elements.values()) if ((e as El).behaviour === 'cable') return null;
  const oneWay = oneWayOf(model, input), refs = new Map<number, MemberRef>();
  for (const id of oneWay.keys()) { const r = inputRef(input, id); if (!r) return null; refs.set(id, r); }
  if (oneWay.size === 0) return null;
  const ids = [...oneWay.keys()], whole = withoutMembers(asTrusses({ ...input, loads: [] }, (id) => oneWay.has(id), refs), new Set());
  stabiliseOrphanRotations3D(whole);
  const push = (nodeId: number, [x, y, z]: readonly number[], f: number) => ({ type: 'nodal' as const, data: { nodeId, fx: x! * f, fy: y! * f, fz: z! * f, mx: 0, my: 0, mz: 0 } });
  return {
    ids,
    steps: ids.map((id) => {
      const { nodeI, nodeJ, axes } = refs.get(id)!;
      return { kind: 'linear', input: { ...whole, loads: [push(nodeI, axes.ex, -1), push(nodeJ, axes.ex, 1)] }, reuse: true };
    }),
    read(results) {
      const pairs = results.map((r) => readOneWay(r, ids, refs));
      return pairs.every((p) => p !== null) ? { ids, pairs: pairs as UnitPair[] } : null;
    },
  };
}

/** One-way members and cables as trusses, their transverse loads at their end nodes. */
export const asTrusses = (input: SolverInput3D, is: (id: number) => boolean, refs: ReadonlyMap<number, MemberRef>): SolverInput3D => ({
  ...input,
  elements: new Map([...input.elements].map(([id, e]) => [id, is(id) ? { ...e, type: 'truss' as const } : e])),
  loads: transverseToNodes(input.loads, (id) => refs.get(id) ?? null),
});

export function oneWayOf(model: ModelData, input: SolverInput3D): Map<number, OneWay> {
  const oneWay = new Map<number, OneWay>();
  for (const e of model.elements.values()) {
    if (!input.elements.has(e.id)) continue;
    const b = (e as El).behaviour;
    if (b === 'tensionOnly') oneWay.set(e.id, 'tension');
    if (b === 'compressionOnly') oneWay.set(e.id, 'compression');
  }
  return oneWay;
}
