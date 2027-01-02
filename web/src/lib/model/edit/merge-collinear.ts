/**
 * Merge chains of collinear members into one member each — the inverse of cutting.
 *
 * A beam split at every joist is analysed correctly, but it is forty members where the engineer
 * sees one, and its design and drawings are forty short pieces. Merging makes it one again.
 *
 * ── When two members may merge through a node ──────────────────────
 *
 * Only when the node is nothing but the place they meet, and the two are one member already in
 * everything but name:
 *
 *   · the node has exactly these two members and nothing else — no third member, no shell corner,
 *     no support, no nodal load, no constraint, connector or footing, no time-history force.
 *     Removing it must lose nothing;
 *   · they are collinear and drawn head to tail, so the merged member's I→J is theirs;
 *   · same type, material and section, and the same local frame (same explicit reference and roll);
 *   · neither of variable section: the merged member has one section at each end, and two
 *     members of which one tapers are no one taper;
 *   · no release, joint or offset at the shared ends — an interior hinge is a structure, not a
 *     drawing artefact.
 *
 * A pair that fails any of these is left as it is, and counted.
 *
 * ── What the merged member carries ────────────────────────────────
 *
 * Its I end is the first segment's, its J end the last's — releases, joints and offsets included.
 * Loads are re-measured from the new node I: a load on segment k at a becomes a load at s_k + a.
 * A thermal load becomes one only when every segment carries the same one; otherwise the chain is
 * not merged, because a partial thermal load cannot be stated. Groups that held any segment hold
 * the merged member. Reinforcement is dropped, as in a split.
 *
 * One undo step.
 */

import { modelStore } from '../../store/model.svelte';
import type { Element, Load } from '../../store/model.svelte';
import { dot, type Vec3 } from './affine';

const ANGLE_TOL = 1e-6;

export interface MergeReport {
  /** The member each merged chain became, and how many it absorbed. */
  merged: Array<{ elementId: number; absorbed: number }>;
  /** Nodes removed. */
  removedNodes: number;
  /** Shared nodes where two collinear members could NOT merge, and why. */
  refused: Partial<Record<RefuseReason, number>>;
  reinforcementDropped: number;
}

export type RefuseReason = 'nodeBusy' | 'differentProperties' | 'endConditions' | 'reversed' | 'thermal' | 'variableSection' | 'prestress';

type N = { x: number; y: number; z?: number };
const pv = (n: N): Vec3 => [n.x, n.y, n.z ?? 0];

function direction(e: Element): Vec3 {
  const a = pv(modelStore.nodes.get(e.nodeI)!), b = pv(modelStore.nodes.get(e.nodeJ)!);
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = Math.hypot(...d);
  return [d[0] / L, d[1] / L, d[2] / L];
}
const lengthOf = (e: Element) => {
  const a = pv(modelStore.nodes.get(e.nodeI)!), b = pv(modelStore.nodes.get(e.nodeJ)!);
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
};
const released = (r: Element['releaseI']) => !!r && (r.my || r.mz || r.t || !!r.slide);

/** Every node a constraint ties, whatever its kind. */
function constraintNodes(c: unknown): number[] {
  const x = c as { masterNode?: number; slaveNode?: number; slaveNodes?: number[]; terms?: Array<{ nodeId: number }> };
  return [x.masterNode, x.slaveNode, ...(x.slaveNodes ?? []), ...(x.terms ?? []).map((t) => t.nodeId)]
    .filter((n): n is number => typeof n === 'number');
}

/** Everything that makes a node more than the meeting point of two members. */
function busyNodes(): (nodeId: number) => boolean {
  const members = new Map<number, number>();
  const held = new Set<number>();
  for (const e of modelStore.elements.values()) {
    members.set(e.nodeI, (members.get(e.nodeI) ?? 0) + 1);
    if (e.nodeJ !== e.nodeI) members.set(e.nodeJ, (members.get(e.nodeJ) ?? 0) + 1);
  }
  for (const s of modelStore.supports.values()) held.add(s.nodeId);
  for (const q of modelStore.quads.values()) for (const n of q.nodes) held.add(n);
  for (const p of modelStore.plates.values()) for (const n of p.nodes) held.add(n);
  for (const n of modelStore.loadsByTarget().of.node.keys()) held.add(n);
  for (const c of modelStore.model.connectors?.values() ?? []) { held.add(c.nodeI); held.add(c.nodeJ); }
  for (const c of modelStore.model.constraints ?? []) for (const n of constraintNodes(c)) held.add(n);
  for (const f of modelStore.model.footings?.values() ?? []) held.add(f.nodeId);
  // Kept beside the model and named by node id: removing the node left the force on a number the
  // next node drawn would take.
  for (const f of modelStore.model.dynamics?.timeHistory?.forces ?? []) held.add(f.nodeId);
  // A point mass of the mass source, likewise.
  for (const p of modelStore.model.massSource?.points ?? []) held.add(p.nodeId);
  return (nodeId) => members.get(nodeId) !== 2 || held.has(nodeId);
}

/** Why two collinear, head-to-tail members may not merge, or null. */
function whyNot(a: Element, b: Element): RefuseReason | null {
  if (a.type !== b.type || a.materialId !== b.materialId || a.sectionId !== b.sectionId) return 'differentProperties';
  if (a.variableSection || b.variableSection) return 'variableSection';
  if (a.localYx !== b.localYx || a.localYy !== b.localYy || a.localYz !== b.localYz || (a.rollAngle ?? 0) !== (b.rollAngle ?? 0)) return 'differentProperties';
  if (released(a.releaseJ) || released(b.releaseI) || a.jointJ || b.jointI) return 'endConditions';
  // Members that stand by the same things take their offsets again from them.
  const by = (e: Element) => JSON.stringify([e.seat ?? null, e.place ?? null]);
  if (a.seat || b.seat || a.place || b.place ? by(a) !== by(b) : a.offset?.j || b.offset?.i) return 'endConditions';
  // A semi-rigid end where the two meet is an end condition the merged member would lose.
  const sa = (a as { semiRigid?: { j?: unknown } }).semiRigid, sb = (b as { semiRigid?: { i?: unknown } }).semiRigid;
  if (sa?.j || sb?.i) return 'endConditions';
  // So is a described tension connection there (a splice): the merged member has no end there.
  if (a.tensionConnection?.j || b.tensionConnection?.i) return 'endConditions';
  // What the analysis and the design read off the member: the merged one keeps only one of them.
  const same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  const e = (m: Element) => m as { behaviour?: unknown; cablePretension?: unknown; stiffness?: unknown; kStrong?: unknown; kWeak?: unknown; unbracedLength?: unknown };
  if (!same(e(a).behaviour, e(b).behaviour) || !same(e(a).cablePretension, e(b).cablePretension) || !same(e(a).stiffness, e(b).stiffness)
    || !same(e(a).kStrong, e(b).kStrong) || !same(e(a).kWeak, e(b).kWeak) || !same(e(a).unbracedLength, e(b).unbracedLength)) return 'differentProperties';
  // Flange holds are measured from each element's own start, so the merged member would misplace them.
  const points = (m: Element) => Array.isArray(m.bracing?.top) || Array.isArray(m.bracing?.bottom);
  if (!same(a.bracing, b.bracing) || points(a) || points(b)) return 'differentProperties';
  return null;
}

interface MemberLoads { thermalKey(elementId: number): string; hasTendon(elementId: number): boolean }

function memberLoads(): MemberLoads {
  const thermal = new Map<number, string[]>();
  const tendons = new Set<number>();
  for (const l of [...modelStore.loadsByTarget().of.member.values()].flat()) {
    if (l.type === 'thermal') {
      const d = l.data as { elementId: number; dtUniform: number; dtGradient: number; dtGradientY?: number; strain?: number; caseId?: number };
      (thermal.get(d.elementId) ?? thermal.set(d.elementId, []).get(d.elementId)!).push(`${d.caseId ?? 1}:${d.dtUniform}:${d.dtGradient}:${d.dtGradientY ?? 0}:${d.strain ?? 0}`);
    }
    // A tendon is one parabola per member; two members' tendons are not one parabola in general.
    else if (l.type === 'prestress3d') tendons.add(l.data.elementId);
  }
  return { thermalKey: (id) => [...(thermal.get(id) ?? [])].sort().join('|'), hasTendon: (id) => tendons.has(id) };
}

export function mergeConflict(a: Element, b: Element, busy?: () => boolean, loads: MemberLoads = memberLoads()): RefuseReason | null {
  return whyNot(a, b) ?? (busy?.() ? 'nodeBusy' : null) ?? (loads.thermalKey(a.id) !== loads.thermalKey(b.id) ? 'thermal' : null)
    ?? (loads.hasTendon(a.id) || loads.hasTendon(b.id) ? 'prestress' : null);
}

export function mergeCollinear(elementIds: Iterable<number>, preserveNodes?: ReadonlySet<number>): MergeReport {
  const report: MergeReport = { merged: [], removedNodes: 0, refused: {}, reinforcementDropped: 0 };
  const refuse = (r: RefuseReason) => { report.refused[r] = (report.refused[r] ?? 0) + 1; };
  const pool = new Set([...elementIds].filter((id) => modelStore.elements.has(id)));

  // Chains, head to tail, through mergeable nodes only.
  const byStart = new Map<number, number>(), byEnd = new Map<number, number>();
  for (const id of pool) { const e = modelStore.elements.get(id)!; byStart.set(e.nodeI, id); byEnd.set(e.nodeJ, id); }
  let busy: ReturnType<typeof busyNodes> | undefined, onMembers: MemberLoads | undefined;
  const nodeIsBusy = (n: number) => (busy ??= busyNodes())(n);
  const next = (id: number): number | null => {
    const e = modelStore.elements.get(id)!;
    const cand = byStart.get(e.nodeJ);
    if (cand === undefined || cand === id) {
      // A collinear neighbour drawn the other way is not merged; say so.
      for (const other of pool) {
        const o = modelStore.elements.get(other)!;
        if (other !== id && o.nodeJ === e.nodeJ && 1 + dot(direction(e), direction(o)) < ANGLE_TOL) { refuse('reversed'); break; }
      }
      return null;
    }
    const f = modelStore.elements.get(cand)!;
    // Not collinear: a corner, not a refusal.
    if (1 - dot(direction(e), direction(f)) > ANGLE_TOL) return null;
    const why = mergeConflict(e, f, () => !!preserveNodes?.has(e.nodeJ) || nodeIsBusy(e.nodeJ), onMembers ??= memberLoads());
    if (why) { refuse(why); return null; }
    return cand;
  };
  const hasPrev = new Set<number>();
  const links = new Map<number, number>();
  for (const id of pool) { const n = next(id); if (n !== null) { links.set(id, n); hasPrev.add(n); } }
  const chains: number[][] = [];
  for (const id of pool) {
    if (hasPrev.has(id) || !links.has(id)) continue;
    const chain = [id];
    let cur = id;
    while (links.has(cur)) { cur = links.get(cur)!; chain.push(cur); }
    chains.push(chain);
  }
  if (chains.length === 0) return report;

  modelStore.batch(() => {
    for (const chain of chains) {
      const segs = chain.map((id) => JSON.parse(JSON.stringify(modelStore.elements.get(id)!)) as Element);
      const lengths = segs.map(lengthOf);
      const starts: number[] = [];
      for (let k = 0; k < lengths.length; k++) starts.push(k === 0 ? 0 : starts[k - 1]! + lengths[k - 1]!);
      const keep = segs[0]!, last = segs[segs.length - 1]!;
      const ids = new Set(chain);
      const loaded = modelStore.loadsByTarget().on('member', ids);

      // Loads of the chain, re-measured from the new node I.
      const moved: Load[] = [];
      if (loaded) for (const l of modelStore.loads) {
        const eid = (l.data as { elementId?: number }).elementId;
        if (eid === undefined || !ids.has(eid)) continue;
        const k = chain.indexOf(eid);
        const s0 = starts[k]!, Lk = lengths[k]!;
        const d = JSON.parse(JSON.stringify(l.data)) as Record<string, number>;
        if (l.type === 'distributed' || l.type === 'distributed3d') {
          d.a = s0 + (d.a ?? 0);
          d.b = s0 + (d.b ?? Lk);
        } else if (l.type === 'pointOnElement' || l.type === 'pointOnElement3d') {
          d.a = s0 + d.a!;
        } else if (l.type === 'thermal') {
          if (k !== 0) continue; // identical on every segment: kept once
        }
        d.elementId = keep.id;
        moved.push({ type: l.type, data: d } as unknown as Load);
      }
      const total = starts[starts.length - 1]! + lengths[lengths.length - 1]!;
      // A load now spanning the whole merged member is stated as full-length again.
      for (const l of moved) {
        const d = l.data as unknown as { a?: number; b?: number };
        if ((l.type === 'distributed' || l.type === 'distributed3d')) {
          if (d.a !== undefined && d.a < 1e-9) delete d.a;
          if (d.b !== undefined && Math.abs(d.b - total) < 1e-9) delete d.b;
        }
      }
      if (loaded) modelStore.replaceLoads(modelStore.loads.filter((l) => {
        const eid = (l.data as { elementId?: number }).elementId;
        return eid === undefined || !ids.has(eid);
      }));

      // Groups that held any segment hold the merged member.
      for (const g of modelStore.model.groups.values()) {
        const list = g.members.elements ?? [];
        if (list.some((x) => ids.has(x)) && !list.includes(keep.id)) {
          modelStore.setGroupMembers(g.id, { ...g.members, elements: [...list, keep.id] });
        }
      }
      // References to absorbed segments move to the merged member.
      for (const s of modelStore.supports.values()) {
        if (s.dofLocalElementId !== undefined && ids.has(s.dofLocalElementId)) modelStore.updateSupport(s.id, { dofLocalElementId: keep.id });
      }

      const interior = segs.slice(1).map((e) => e.nodeI);
      // A self-weight list, deflection rule or view that named a segment names the merged member.
      for (const e of segs.slice(1)) modelStore.followMember(e.id, [keep.id]);
      for (const e of segs.slice(1)) modelStore.removeElement(e.id);
      const offset = keep.offset || last.offset
        ? { frame: (keep.offset ?? last.offset)!.frame, ...(keep.offset?.i ? { i: keep.offset.i } : {}), ...(last.offset?.j ? { j: last.offset.j } : {}) }
        : undefined;
      const patch: Partial<Element> = {
        nodeJ: last.nodeJ, releaseJ: { ...(last.releaseJ ?? { my: false, mz: false, t: false }) },
        jointJ: last.jointJ, offset: offset && (offset.i || offset.j) ? offset : undefined, reinforcement: undefined,
        // The J end is the last segment's, its spring included.
        semiRigid: keep.semiRigid?.i || last.semiRigid?.j
          ? { ...(keep.semiRigid?.i ? { i: keep.semiRigid.i } : {}), ...(last.semiRigid?.j ? { j: last.semiRigid.j } : {}) }
          : undefined,
        // The tension connection likewise: end I the first segment's, end J the last's.
        tensionConnection: keep.tensionConnection?.i || last.tensionConnection?.j
          ? { ...(keep.tensionConnection?.i ? { i: keep.tensionConnection.i } : {}), ...(last.tensionConnection?.j ? { j: last.tensionConnection.j } : {}) }
          : undefined,
      };
      if (segs.some((e) => e.reinforcement)) report.reinforcementDropped++;
      modelStore.updateElement(keep.id, patch);
      for (const n of interior) { modelStore.removeNode(n); report.removedNodes++; }
      modelStore.addLoadEntries(moved);
      report.merged.push({ elementId: keep.id, absorbed: chain.length - 1 });
    }
  });
  return report;
}
