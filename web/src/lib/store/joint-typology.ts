/**
 * The typologies of the model's steel joints: what each joint reads of the members meeting there
 * (their role, direction, section and end forces over the combinations), the proposal for every
 * joint, plates made equal across joints alike, and every joint's state.
 */
import { modelStore, type Element, type Support } from './model.svelte';
import { jointDesignStore } from './joint-design.svelte';
import { activeResultSet3D, designCombinationsWithheld } from './active-results';
import { jointCode, jointCombinations } from './steel-demand-basis';
import { resolveConcreteProperties } from './concrete-properties';
import { shouldEmbedFlat2DModelIn3D } from '../engine/model-embedding';
import { supportDofs3D, turnSprings3D } from '../engine/support-dofs-3d';
import { projectNodeToScene } from '../geometry/coordinate-system';
import { detectJoints } from '../engine/connection-design';
import { materialFamilyOf } from '../engine/steel/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { memberOffsetAt } from '../engine/member-offsets';
import { memberSectionAt } from '../section/variable';
import { sameSize } from '../connection/typology/meeting';
import { add, cross, dot, norm } from '../connection/typology/shared';
import { proposeAndSize, type JointActions, type JointMember, type JointSection, type TypologyContext, type TypologyDesign, type TypologyParams, type V3 } from '../connection/typology';

/** The sine of 70° from the horizontal, above which a bar is a column. */
const COLUMN_RISE = Math.sin((70 * Math.PI) / 180);

type At = { x: number; y: number; z: number };
const P = (id: number) => modelStore.nodes.get(id) as { x: number; y: number; z?: number } | undefined;

/** A member's section where it meets the joint, as it is solved: of variable section, the one at that end. */
function sectionOf(elementId: number, nodeId: number): JointSection | null {
  const e = modelStore.elements.get(elementId);
  const s = e ? memberSectionAt(modelStore.sections, e, e.nodeI === nodeId ? 0 : 1) as unknown as { name: string; shape?: string; h?: number; b?: number; tf?: number; tw?: number; t?: number; a?: number; r?: number } | undefined : undefined;
  const m = e ? modelStore.materials.get(e.materialId) as { fy?: number; fu?: number } | undefined : undefined;
  // An angle or a tube has one wall thickness, which is both its «flange» and its «web».
  const tf = s?.tf ?? s?.t, tw = s?.tw ?? s?.t;
  if (!s?.h || !s.b || !tf || !tw || !s.a) return null;
  return { name: s.name, ...(s.shape ? { shape: s.shape } : {}), d: s.h * 1000, bf: s.b * 1000, tf: tf * 1000, tw: tw * 1000, ...(s.r ? { r: s.r * 1000 } : {}), A: s.a * 1e6, Fy: m?.fy ?? 240, Fu: m?.fu ?? 370 };
}

/** Its local axes as it is solved, between the points its offsets move it to and turned as between its nodes, or null where two of its points coincide. */
function axesOf(e: Element, i: At, j: At, nodeI: At, nodeJ: At): ReturnType<typeof computeLocalAxes3D> | null {
  try {
    const y = e.type === 'frame' ? computeLocalAxes3D({ id: 0, ...nodeI }, { id: 1, ...nodeJ }).ey : undefined;
    const localY = e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : y && { x: y[0], y: y[1], z: y[2] };
    return computeLocalAxes3D({ id: 0, ...i }, { id: 1, ...j }, localY, memberRoll(e, modelStore.sections));
  } catch { return null; }
}

/** Whether a support holds a turn about a level axis, by a restraint or a spring, as it is solved: in a flat model stood up, about the one across its plane. */
function holdsTurn(s: Support, flat: boolean): boolean {
  const k = turnSprings3D(s, flat);
  if ((k.krx ?? 0) > 0 || (k.kry ?? 0) > 0) return true;
  try {
    const d = supportDofs3D(s, flat);
    return d.rry || (!flat && (d.rrx || (s.dofFrame === 'local' && d.rrz)));
  } catch { return false; }
}

/** The members of a joint as the typologies read them, upright: a flat model is read standing, as it is solved. */
export function typologyContext(nodeId: number, elementIds: readonly number[]): TypologyContext | null {
  const flat = shouldEmbedFlat2DModelIn3D(modelStore.model as never), at = (id: number) => { const p = P(id); return p && projectNodeToScene(p, flat); };
  const n = at(nodeId);
  if (!n || designCombinationsWithheld()) return null;
  const perCombo = jointCombinations();
  if (!perCombo) return null;
  const single = perCombo.size === 0 ? activeResultSet3D() : null;
  const forces = [...(perCombo.size ? perCombo.values() : single ? [single] : [])];
  const members: JointMember[] = [];
  for (const id of elementIds) {
    const e = modelStore.elements.get(id);
    if (!e) continue;
    const atI = e.nodeI === nodeId, o = at(atI ? e.nodeJ : e.nodeI);
    if (!o) continue;
    const d = { x: o.x - n.x, y: o.y - n.y, z: o.z - n.z }, L = Math.hypot(d.x, d.y, d.z) || 1;
    const dir = { x: d.x / L, y: d.y / L, z: d.z / L }, inclination = (Math.asin(Math.max(-1, Math.min(1, dir.z))) * 180) / Math.PI;
    const kind: JointMember['kind'] = Math.abs(dir.z) > COLUMN_RISE ? 'column' : (e.type === 'truss' || (Math.abs(inclination) > 20)) ? 'brace' : 'beam';
    const offset = (id: number) => (flat ? { x: 0, y: 0, z: 0 } : memberOffsetAt(e, id, modelStore.nodes, modelStore.sections)), arm = offset(nodeId);
    const here = add(n, arm), there = add(o, offset(atI ? e.nodeJ : e.nodeI));
    const axes = atI ? axesOf(e, here, there, n, o) : axesOf(e, there, here, o, n), along = (a: readonly number[], k: number) => ({ x: a[0]! * k, y: a[1]! * k, z: a[2]! * k });
    const actions: JointActions[] = [], none = along([0, 0, 0], 0), s = atI ? 1 : -1;
    const whole = (a: number, b: number, c: number) => (axes ? along([0, 1, 2].map((k) => a * axes.ex[k]! + b * axes.ey[k]! + c * axes.ez[k]!), s) : none);
    let N = 0, V = 0, M = 0, Mw = 0;
    for (const r of forces) {
      const f = r.elementForces?.find((x) => x.elementId === id);
      if (!f) { actions.push({ N: 0, V: 0, M: none, force: none, moment: none }); continue; }
      const n0 = atI ? f.nStart : f.nEnd, v0 = atI ? Math.hypot(f.vyStart, f.vzStart) : Math.hypot(f.vyEnd, f.vzEnd), m0 = Math.abs(atI ? f.myStart : f.myEnd);
      if (Math.abs(n0) > Math.abs(N)) N = n0;
      const force = atI ? whole(-f.nStart, f.vyStart, f.vzStart) : whole(-f.nEnd, f.vyEnd, f.vzEnd), turning = atI ? whole(f.mxStart, f.myStart, f.mzStart) : whole(f.mxEnd, f.myEnd, f.mzEnd);
      actions.push({ N: n0, V: v0, M: along(axes?.ey ?? [0, 0, 0], atI ? f.myStart : -f.myEnd), force, moment: add(turning, cross(arm, force)) });
      V = Math.max(V, v0); M = Math.max(M, m0); Mw = Math.max(Mw, Math.abs(atI ? f.mzStart : f.mzEnd));
    }
    const released = (atI ? e.releaseI : e.releaseJ)?.[flat ? 'mz' : 'my'] === true;
    members.push({ id, kind, dir, inclination, section: sectionOf(id, nodeId), N, V, M, Mw, actions, ...(axes ? { depth: along(axes.ez, 1) } : {}), released });
  }
  const under = [...modelStore.supports.values()].filter((s) => s.nodeId === nodeId);
  const support = !under.length ? null : under.some((s) => holdsTurn(s, flat)) ? 'fixed' : 'pinned';
  const fc = resolveConcreteProperties().fc;
  return { nodeId, origin: n, members, support, code: jointCode(), ...(flat ? { flat } : {}), ...(fc > 0 ? { concreteFc: fc } : {}) };
}

const steelJoint = (elementIds: readonly number[]) => elementIds.length > 0 && elementIds.every((id) => {
  const e = modelStore.elements.get(id), m = e ? modelStore.materials.get(e.materialId) : undefined;
  return !!m && materialFamilyOf(m as never, catalogueGradeFamily).family === 'steel';
});

/** Which way a member leaves a node and whether it is a column there, as the joints read it. */
function leaving(elementId: number, nodeId: number, flat: boolean): V3 | null {
  const e = modelStore.elements.get(elementId);
  const a = e && P(nodeId), b = e && P(e.nodeI === nodeId ? e.nodeJ : e.nodeI);
  if (!a || !b) return null;
  const from = projectNodeToScene(a, flat), to = projectNodeToScene(b, flat), d = norm({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
  return Math.abs(d.z) > COLUMN_RISE ? d : null;
}

/** A steel bar cut at a support it runs on through, as a pile is at each spring of the ground: nothing is joined there. */
function runsOn(nodeId: number, elementIds: readonly number[], flat: boolean): boolean {
  const [a, b] = elementIds, dirs = elementIds.map((id) => leaving(id, nodeId, flat)), bars = elementIds.map((id) => modelStore.elements.get(id));
  if (elementIds.length !== 2 || !dirs[0] || !dirs[1] || dot(dirs[0], dirs[1]) > -0.99 || !steelJoint(elementIds)) return false;
  const free = bars.some((e) => { const r = e?.nodeI === nodeId ? e.releaseI : e?.releaseJ; return !!r && (r.my || r.mz); });
  const one = sectionOf(a!, nodeId), other = sectionOf(b!, nodeId);
  return !free && (one && other ? sameSize(one, other) : bars[0]?.sectionId === bars[1]?.sectionId);
}

/**
 * The joints of the model: where members meet, and where a steel column stands alone on its support.
 * A bar the ground holds along its length is a pile, and has no base at its tip.
 */
export function modelJoints() {
  const flat = shouldEmbedFlat2DModelIn3D(modelStore.model as never);
  const held = new Map([...modelStore.supports.values()].map((s) => [s.nodeId, [] as number[]]));
  for (const e of modelStore.elements.values()) { held.get(e.nodeI)?.push(e.id); held.get(e.nodeJ)?.push(e.id); }
  const through = new Set([...held].filter(([n, ids]) => runsOn(n, ids, flat)).map(([n]) => n));
  const stands = (id: number, nodeId: number) => {
    const e = modelStore.elements.get(id)!;
    return (leaving(id, nodeId, flat)?.z ?? 0) > 0 && !through.has(e.nodeI === nodeId ? e.nodeJ : e.nodeI) && steelJoint([id]);
  };
  return detectJoints(modelStore.nodes as never, modelStore.elements as never, modelStore.supports as never, { stands }).filter((j) => !through.has(j.nodeId));
}

export function steelJoints() {
  return modelJoints().filter((j) => steelJoint(j.elementIds));
}

export interface UnresolvedJoint { nodeId: number; reasonKey: string; moment?: TypologyDesign['unresolvedMoment'] }

/** Propose and size a typology at every steel joint (or those given) that has none. Returns how many. */
export function proposeAllJoints(nodeIds?: readonly number[], overwrite = false): { proposed: number; unresolved: UnresolvedJoint[] } {
  let proposed = 0;
  const unresolved: UnresolvedJoint[] = [];
  for (const j of steelJoints()) {
    if (nodeIds && !nodeIds.includes(j.nodeId)) continue;
    if (!overwrite && jointDesignStore.choicesFor(j.nodeId).typology) continue;
    const ctx = typologyContext(j.nodeId, j.elementIds);
    if (!ctx) continue;
    const r = proposeAndSize(ctx);
    if (!r.kind) { unresolved.push({ nodeId: j.nodeId, reasonKey: r.reasonKey }); continue; }
    jointDesignStore.set(j.nodeId, { typology: { kind: r.kind, params: r.params, ...(r.mainId !== undefined ? { mainId: r.mainId } : {}) } });
    if (r.state === 'unresolved' || r.unresolvedKey) unresolved.push({ nodeId: j.nodeId, reasonKey: r.unresolvedKey ?? 'joint.typ.unresolved.limits', ...(r.unresolvedMoment ? { moment: r.unresolvedMoment } : {}) });
    proposed++;
  }
  return { proposed, unresolved };
}

/**
 * Make the plates equal across joints alike: the same typology between the same sections takes the
 * largest of each parameter among them, so one detail serves them all. Given nodes, only their joints
 * are read and written. Returns the groups changed.
 */
export function equalizeJointPlates(nodeIds?: readonly number[]): number {
  const groups = new Map<string, Array<{ nodeId: number; params: Partial<TypologyParams> }>>();
  for (const j of steelJoints()) {
    if (nodeIds && !nodeIds.includes(j.nodeId)) continue;
    const t = jointDesignStore.choicesFor(j.nodeId).typology;
    if (!t?.params) continue;
    const key = `${t.kind}|${j.elementIds.map((id) => sectionOf(id, j.nodeId)?.name ?? '?').sort().join('+')}`;
    groups.set(key, [...(groups.get(key) ?? []), { nodeId: j.nodeId, params: t.params }]);
  }
  let changed = 0;
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const max: Partial<TypologyParams> = {};
    for (const k of ['plateT', 'boltD', 'rows', 'weldLeg', 'plateN', 'plateB', 'anchorD', 'anchors', 'anchorEmbed', 'anchorHead'] as const) {
      const vals = g.map((x) => x.params[k]).filter((v): v is number => typeof v === 'number');
      if (vals.length) (max as Record<string, number>)[k] = Math.max(...vals);
    }
    if (g.some((x) => x.params.stiffeners)) max.stiffeners = true;
    for (const x of g) {
      const t = jointDesignStore.choicesFor(x.nodeId).typology!;
      jointDesignStore.set(x.nodeId, { typology: { ...t, params: { ...t.params, ...max } } });
    }
    changed++;
  }
  return changed;
}

/** Every steel joint with its typology and state, for the list. */
export function jointsReport() {
  return steelJoints().map(jointState);
}

/** One joint of `steelJoints` with its typology and state; designs it again when it has one. */
export function jointState(j: { nodeId: number; elementIds: number[] }) {
  const c = jointDesignStore.choicesFor(j.nodeId);
  const d = c.typology ? jointDesignStore.designFor(j.nodeId, j.elementIds) : null;
  const worst = d?.typology ? Math.max(0, ...d.typology.checks.map((x) => x.ratio)) : null;
  return { nodeId: j.nodeId, elementIds: j.elementIds, kind: c.typology?.kind ?? null, state: d?.typology?.state ?? null, worst, unresolvedKey: d?.typology?.unresolvedKey ?? null, assumptions: d?.typology?.assumptions ?? [], assumptionValues: d?.typology?.assumptionValues ?? {}, ...(d?.typology?.unresolvedMoment ? { unresolvedMoment: d.typology.unresolvedMoment } : {}) };
}
