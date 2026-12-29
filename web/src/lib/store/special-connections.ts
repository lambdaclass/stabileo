/**
 * Tubular truss joints and timber dowel-type connections, as the design reads them.
 *
 *  · Tubular joints: at a node the person names, the chord is the pair of collinear hollow
 *    sections with the larger area and the branches are the other hollow sections; the joint
 *    type follows from the geometry (one branch: T or Y by its angle; two on one side: K; two on
 *    opposite sides: X) unless stated. Each combination is checked and each row keeps its worst one;
 *    the chord's force and in-plane moment are those of its side with the lower compression, the
 *    moment taken as compressing the face the branches meet. Checked by CIRSOC 302 9.4 (`cirsoc302-truss.ts`) under CIRSOC 301, by AISC 360-10 chapter K (`hss-truss.ts`) otherwise.
 *  · Timber connections: the fastener and the members' bearing values the person states, and the
 *    force, stated or read from a member's largest axial force; NDS 12.3 (`timber-dowel.ts`).
 */
import { modelStore } from './model.svelte';
import { activePerCombo3D, activeResultSet3D } from './active-results';
import { combinationNameShown } from '../axes/case-names';
import { envelopeAt, specialElements, statusOf } from './special-elements';
import { gradeById } from '../data/structural-grades';
import { extractForcesAtStation } from '../engine/station-forces';
import { axesOf } from '../engine/design/design-spans';
import { hssTrussRows, type HssBranch, type HssJoint, type HssTrussInput } from '../engine/design/connections/hss-truss';
import { cirsoc302TrussRows } from '../engine/design/connections/cirsoc302-truss';
import { regulationsStore } from './regulations.svelte';
import { timberConnectionRows } from '../engine/design/connections/timber-dowel';
import type { CheckRow } from '../design-contract';
import type { DowelEntry, HssJointEntry } from '../model/special-elements';

export type { DowelEntry, HssJointEntry };

type V = { x: number; y: number; z: number };
const pos = (id: number): V => { const n = modelStore.nodes.get(id)!; return { x: n.x, y: n.y ?? 0, z: n.z ?? 0 }; };
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: V) => Math.hypot(a.x, a.y, a.z);
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V): V => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

const hollow = (sectionId: number) => { const s = modelStore.sections.get(sectionId); const k = (s?.shape ?? '').toUpperCase(); return s && (k === 'RHS' || k === 'CHS') ? s : null; };

/** A tube as the joint reads it: a rectangular one's width across the plane of the truss and its depth in it; null where it is turned to neither. */
function memberOf(elementId: number, normal: V): { shape: 'round' | 'rect'; m: HssBranch | (HssTrussInput['chord']) } | null {
  const e = modelStore.elements.get(elementId), s = e ? hollow(e.sectionId) : null;
  if (!e || !s || !s.t) return null;
  const mat = modelStore.materials.get(e.materialId) as { fy?: number; fu?: number; gradeId?: string } | undefined;
  const Fy = mat?.fy ?? 240, Fu = (mat?.gradeId ? gradeById(mat.gradeId)?.fu : undefined) ?? mat?.fu ?? 370;
  const round = (s.shape ?? '').toUpperCase() === 'CHS';
  const base = { t: s.t * 1000, Fy, Fu };
  return round ? { shape: 'round', m: { ...base, D: (s.h ?? s.b ?? 0) * 1000 } as never } : { shape: 'rect', m: { ...base, ...sides(elementId, s, normal) } as never };
}

/** The section's b lies along the local y axis and its h along z. */
function sides(elementId: number, s: { b?: number; h?: number }, normal: V): { B: number; H: number } {
  const { ey, ez } = axesOf(modelStore, elementId), b = (s.b ?? 0) * 1000, h = (s.h ?? 0) * 1000;
  const along = (a: readonly number[]) => Math.abs(a[0]! * normal.x + a[1]! * normal.y + a[2]! * normal.z);
  return along(ez) > along(ey) ? { B: h, H: b } : { B: b, H: h };
}

const ALIGNED = Math.cos((5 * Math.PI) / 180);
function turned(elementId: number, normal: V): boolean {
  const s = hollow(modelStore.elements.get(elementId)!.sectionId);
  if ((s?.shape ?? '').toUpperCase() !== 'RHS') return false;
  const { ey, ez } = axesOf(modelStore, elementId);
  return Math.max(...[ey, ez].map((a) => Math.abs(a[0]! * normal.x + a[1]! * normal.y + a[2]! * normal.z))) < ALIGNED;
}

export interface HssJointCheck { entry: HssJointEntry; joint: HssJoint | null; input: HssTrussInput | null; rows: CheckRow[]; status: CheckRow['status'] }

export interface HssGeometry {
  chord: [number, number]; branches: Array<{ elementId: number; theta: number; side: number }>; joint: HssJoint;
  /** Unit normal of the plane of the chord and its first branch. */
  normal: V;
  /** Why no table reads the joint: branches in several planes, more than two of them, a K whose two lean the same way, or a tube turned about its axis. */
  outside?: 'planes' | 'branches' | 'lean' | 'turned';
}

/** The joint at a node: chord, branches with their angles, and the type the geometry gives. */
export function hssJointGeometry(nodeId: number): HssGeometry | null {
  const at = [...modelStore.elements.values()].filter((e) => (e.nodeI === nodeId || e.nodeJ === nodeId) && hollow(e.sectionId));
  if (at.length < 2) return null;
  const dirOf = (id: number) => { const e = modelStore.elements.get(id)!; const far = e.nodeI === nodeId ? e.nodeJ : e.nodeI; const d = sub(pos(far), pos(nodeId)); const l = len(d) || 1; return { x: d.x / l, y: d.y / l, z: d.z / l }; };
  let chord: [number, number] | null = null, best = -1;
  for (const a of at) for (const b of at) {
    if (a.id >= b.id || dot(dirOf(a.id), dirOf(b.id)) > -0.999) continue;
    const area = (modelStore.sections.get(a.sectionId)?.a ?? 0) + (modelStore.sections.get(b.sectionId)?.a ?? 0);
    if (area > best) { best = area; chord = [a.id, b.id]; }
  }
  if (!chord) return null;
  const axis = dirOf(chord[0]);
  const rest = at.filter((e) => !chord!.includes(e.id));
  if (!rest.length) return null;
  const across0 = cross(axis, dirOf(rest[0]!.id)), size = len(across0) || 1;
  const normal = { x: across0.x / size, y: across0.y / size, z: across0.z / size }, across = cross(normal, axis);
  const branches = rest.map((e) => {
    const d = dirOf(e.id), theta = (Math.acos(Math.min(1, Math.abs(dot(d, axis)))) * 180) / Math.PI;
    return { elementId: e.id, theta, side: Math.sign(dot(d, across)) || 1 };
  });
  const joint: HssJoint = branches.length === 1 ? (Math.abs(branches[0]!.theta - 90) < 5 ? 'T' : 'Y') : branches.every((b) => b.side === branches[0]!.side) ? 'K' : 'X';
  const lean = rest.map((e) => dot(dirOf(e.id), axis));
  const outside = rest.some((e) => Math.abs(dot(dirOf(e.id), normal)) > Math.sin((5 * Math.PI) / 180)) ? 'planes' as const
    : branches.length > 2 ? 'branches' as const
    : joint === 'K' && lean[0]! * lean[1]! > 1e-6 ? 'lean' as const
    : [...chord, ...rest.map((e) => e.id)].some((id) => turned(id, normal)) ? 'turned' as const : undefined;
  return { chord, branches, joint, normal, ...(outside ? { outside } : {}) };
}

type ResultSet = ReturnType<typeof activePerCombo3D> extends Map<number, infer R> ? R : never;

/** Axial force at the node end of a member in one result set, kN (+ tension), and its moment about the normal of the joint's plane, kN·m. */
function endAt(r: ResultSet, elementId: number, nodeId: number, normal: V): { P: number; M: number } {
  const e = modelStore.elements.get(elementId)!, ef = r.elementForces.find((f) => f.elementId === elementId);
  if (!ef) return { P: 0, M: 0 };
  const s = extractForcesAtStation(ef, e.nodeI === nodeId ? 0 : 1), { ey, ez } = axesOf(modelStore, elementId);
  return { P: s.n, M: Math.abs([normal.x, normal.y, normal.z].reduce((sum, c, k) => sum + c * (s.my * ey[k]! + s.mz * ez[k]!), 0)) };
}

const TINY_FORCE = 1e-6;
const OUTSIDE = {
  planes: 'branches in one plane with the chord', branches: 'one or two branches', lean: 'branches leaning to opposite sides', turned: 'the walls of the tubes parallel to the plane of the joint',
} as const;

/** The worst of each row over the combinations; one outside the tables answers for the joint. */
export function worstRows(runs: ReadonlyArray<{ name?: string; rows: CheckRow[] }>): CheckRow[] {
  const named = runs.map(({ name, rows }) => (name ? rows.map((r) => (r.ratio === null && r.status === 'ok' ? r : { ...r, combination: name })) : rows));
  const outside = named.find((rows) => rows.some((r) => r.status === 'unsupported'));
  if (outside) return outside;
  const worst = new Map<string, CheckRow>();
  for (const rows of named) {
    const seen = new Map<string, number>();
    for (const r of rows) {
      const kind = `${r.titleKey}|${r.clause}`, n = seen.get(kind) ?? 0, key = `${kind}|${n}`, was = worst.get(key);
      seen.set(kind, n + 1);
      if (!was || (r.ratio ?? -1) > (was.ratio ?? -1)) worst.set(key, r);
    }
  }
  return [...worst.values()];
}

export function hssJointChecks(): HssJointCheck[] {
  const steelCode = regulationsStore.binding('steel').adapterId, argentine = !steelCode || steelCode.startsWith('cirsoc301');
  const names = new Map(modelStore.model.combinations.map((c) => [c.id, combinationNameShown(c)]));
  let sets: Array<{ name?: string; r: ResultSet }> = [...activePerCombo3D()].map(([id, r]) => ({ name: names.get(id) ?? String(id), r }));
  const single = sets.length === 0 ? activeResultSet3D() : null;
  if (single) sets = [{ r: single }];
  return (specialElements().hss ?? []).map((entry) => {
    const g = hssJointGeometry(entry.nodeId), chordM = g ? memberOf(g.chord[0], g.normal) : null;
    const missing = !g || !chordM ? 'a hollow chord and hollow branches at the node' : g.outside ? OUTSIDE[g.outside] : !sets.length ? 'solve the model' : null;
    if (!g || !chordM || missing) {
      const rows: CheckRow[] = [{ ...(argentine ? { code: 'cirsoc-302', edition: '2005', clause: '9.4' } : { code: 'aisc-360', edition: '2010', clause: 'K2' }), title: 'Tubular joint', titleKey: 'check.hss.geometry', formula: missing!, inputs: [], ratio: null, status: 'notVerified' }];
      return { entry, joint: g?.joint ?? null, input: null, rows, status: 'notVerified' };
    }
    const joint = entry.joint ?? g.joint;
    const inputs = sets.map(({ name, r }) => {
      const branches = g.branches.map((b) => { const m = memberOf(b.elementId, g.normal); return m ? { ...(m.m as HssBranch), theta: b.theta, P: endAt(r, b.elementId, entry.nodeId, g.normal).P } : null; }).filter((b): b is HssBranch => !!b);
      const sidesOf = g.chord.map((id) => endAt(r, id, entry.nodeId, g.normal)).sort((a, b) => b.P - a.P), least = sidesOf[0]!;
      const input: HssTrussInput = { joint, shape: chordM.shape, chord: chordM.m as HssTrussInput['chord'], branches, chordForce: { P: least.P, M: -least.M }, gapForce: Math.max(...sidesOf.map((s) => Math.abs(s.P))),
        ...(entry.gap !== undefined ? { gap: entry.gap } : {}), ...(entry.e !== undefined ? { e: entry.e } : {}) };
      return { name, input };
    });
    const loaded = inputs.filter(({ input }) => input.branches.some((b) => Math.abs(b.P) > TINY_FORCE));
    const read = loaded.length ? loaded : inputs.slice(0, 1), most = (i: HssTrussInput) => i.branches.reduce((s, b) => s + Math.abs(b.P), 0);
    const rows = worstRows(read.map(({ name, input }) => ({ ...(name ? { name } : {}), rows: argentine ? cirsoc302TrussRows(input) : hssTrussRows(input) })));
    return { entry, joint, input: read.reduce((a, b) => (most(b.input) > most(a.input) ? b : a)).input, rows, status: statusOf(rows) };
  });
}

// ─── Timber connections ───

export interface DowelCheck { entry: DowelEntry; demand: number | null; rows: CheckRow[]; status: CheckRow['status'] }

export function dowelChecks(): DowelCheck[] {
  return (specialElements().dowels ?? []).map((entry) => {
    let demand = entry.demand ?? null;
    if (entry.from) { let n = 0; for (const t of [0, 0.5, 1]) n = Math.max(n, envelopeAt(entry.from.elementId, t)?.n ?? 0); demand = n; }
    if (demand === null) return { entry, demand, rows: [{ code: 'nds', clause: '12.3', title: 'Connection force', titleKey: 'check.dowel.demand', formula: 'state the force or the member', inputs: [], ratio: null, status: 'notVerified' } as CheckRow], status: 'notVerified' as const };
    const { id: _i, name: _n, from: _f, demand: _d, ...dowel } = entry;
    const rows = timberConnectionRows({ ...dowel, demand });
    return { entry, demand, rows, status: statusOf(rows) };
  });
}
