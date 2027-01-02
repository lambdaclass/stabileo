/**
 * Splitting one member into consecutive segments: what each segment inherits.
 *
 * Every geometry command that cuts a member — split at a point, subdivide, split where another
 * member crosses, a bar dropped perpendicular onto it — reduces to this. The store used to carry
 * two independent copies, and each lost something different: one left 3D loads on the deleted
 * member and dropped its joints and curve tag, the other replicated a partial load along the
 * whole length and deleted point loads outright.
 *
 * ── The rule for loads ─────────────────────────────────────────────
 *
 * A distributed load is a trapezoid on [a, b] measured from node I. Segment k spans
 * [s_k, s_k+1]. It receives the overlap of the two, with the load's intensity interpolated at the
 * overlap's ends and the positions re-measured from the segment's own start; an end that
 * coincides with the segment's is left unstated, which is how the model stores a full-length
 * load. A point load goes to the segment that contains it — the later one when it sits exactly
 * on a cut. A thermal load is a state of the whole member and goes to every segment. A tendon goes
 * to every segment as the stretch of its parabola there.
 *
 * The sum of the pieces is the original load, force and moment: that is what the tests assert.
 *
 * ── The rule for the member's properties ───────────────────────────
 *
 * Material, section, type, local axes, roll and the curve tag belong to the whole member and go
 * to every segment. What belongs to an END goes to the segment at that end and nowhere else: the
 * I-end release and joint to the first segment, the J-end ones to the last. Offsets are
 * interpolated at each cut so every flexible segment stays on the original line. An
 * interior cut is a rigid continuous connection, which is what cutting a continuous member means.
 *
 * A member of variable section's two sections are neither: each segment takes the section at its
 * own ends, which the caller makes (`section/variable.ts`, `variableCutSection`), so
 * `variableSection` is left out here.
 *
 * Reinforcement does not follow. Bars are laid out against a member's length and supports, and
 * a segment is neither; the segments are left undesigned and the caller reports it.
 *
 * Pure: no store.
 */

import type { ModelData } from '../../engine/solver-service';
import { shouldEmbedFlat2DModelIn3D } from '../../engine/model-embedding';
import { computeLocalAxes3D } from '../../engine/local-axes-3d';
import { offsetVecToSolver } from '../../engine/member-offsets';

import type {
  Element, Load, Release, DistributedLoad, PointLoadOnElement, ThermalLoad,
  DistributedLoad3D, PointLoadOnElement3D, PrestressLoad3D,
} from '../../store/model.svelte';
import { canonicalSpanLoad, generatedMemberBounds, remapSpanInterval, spanMeasure, type SpanMeasure, type MemberEndpoints } from '../../engine/member-span-loads';
import { tendonStretch } from '../../engine/prestress';

const EPS = 1e-9;

/** Cut positions, as distances from node I, turned into segment boundaries [0, …, L]. */
export function segmentBounds(L: number, ts: readonly number[]): number[] {
  const inner = [...ts].filter((t) => t > EPS && t < 1 - EPS).sort((a, b) => a - b);
  return [0, ...inner.map((t) => t * L), L];
}

function lerp(qa: number, qb: number, a: number, b: number, s: number): number {
  return s === a ? qa : s === b ? qb : qa + (qb - qa) * ((s - a) / (b - a));
}

/**
 * A trapezoid on [a, b], clipped to one segment and re-measured from its start.
 *
 * `values` are the intensities at a and at b, as pairs, one pair per component, so the same
 * clipping serves the 2D load (one component) and the 3D one (two).
 */
function clipTrapezoid(
  a: number, b: number, values: ReadonlyArray<readonly [number, number]>, s0: number, s1: number, id: number, length: number, measure: SpanMeasure,
): { a?: number; b?: number; values: Array<[number, number]> } | null {
  const interval = remapSpanInterval(id, a, b, s0, s1, length, measure);
  if (!interval) return null;
  const { lo, hi } = interval;
  const out = {
    a: interval.a, b: interval.b,
    values: values.map(([qa, qb]): [number, number] => [lerp(qa, qb, a, b, lo) * interval.scale, lerp(qa, qb, a, b, hi) * interval.scale]),
  };
  return out;
}

const segmentOf = (bounds: readonly number[], x: number): number => {
  // The later segment when x sits on a cut, within a micron.
  for (let k = bounds.length - 2; k >= 0; k--) if (x >= bounds[k]! - 1e-6) return k;
  return 0;
};

function endedAtCuts<S extends { a: number; b: number }>(span: S, bounds: readonly number[], rounding: number): S {
  if (!rounding) return span;
  const at = (x: number) => bounds.slice(1, -1).find((cut) => Math.abs(cut - x) <= rounding) ?? x;
  return { ...span, a: at(span.a), b: at(span.b) };
}

/** A nodal load that names the member it weighs on, naming the segment that reaches its node. */
export function onSegmentAtNode(l: Load, member: { id: number; nodeI: number; nodeJ: number }, segmentIds: readonly number[]): Load {
  if (l.type !== 'nodal3d' || l.data.carrier !== member.id) return l;
  const at = l.data.nodeId === member.nodeI ? segmentIds[0]! : l.data.nodeId === member.nodeJ ? segmentIds[segmentIds.length - 1]! : member.id;
  return at === member.id ? l : { type: 'nodal3d', data: { ...l.data, carrier: at } };
}

/**
 * The element's loads, redistributed over its segments.
 *
 * Returns the loads that do not belong to the element untouched, and the new ones. `newId` hands
 * out load ids. `cutRounding`: how near a cut, in metres, the end of a distributed load is at it.
 */
export function splitElementLoads(
  loads: readonly Load[],
  elementId: number,
  sourceBounds: readonly number[] | (() => readonly number[]),
  segmentIds: readonly number[],
  newId: () => number,
  segmentLengths: readonly number[],
  points?: MemberEndpoints,
  inherit: (descendant: Load, source: Load) => Load = load => load,
  cutRounding = 0,
): { kept: Load[]; added: Load[] } {
  const kept: Load[] = [];
  const added: Load[] = [];
  const onThis = (l: Load) => (l.data as { elementId?: number }).elementId === elementId
    && (l.type === 'distributed' || l.type === 'pointOnElement' || l.type === 'thermal'
      || l.type === 'distributed3d' || l.type === 'pointOnElement3d' || l.type === 'prestress3d');

  if (!loads.some(onThis)) return { kept: [...loads], added };
  const bounds = typeof sourceBounds === 'function' ? sourceBounds() : sourceBounds;
  const L = bounds[bounds.length - 1]!;

  for (const l of loads) {
    if (!onThis(l)) { kept.push(l); continue; }
    const deliver = (load: Load) => added.push(inherit(load, l));
    switch (l.type) {
      case 'distributed': {
        const d = l.data as DistributedLoad;
        const source = endedAtCuts(canonicalSpanLoad(elementId, d.a ?? 0, d.b ?? L, L, [[d.qI, d.qJ]], points), bounds, cutRounding);
        for (let k = 0; k < segmentIds.length; k++) {
          const c = clipTrapezoid(source.a, source.b, source.values, bounds[k]!, bounds[k + 1]!, segmentIds[k]!, segmentLengths[k]!, spanMeasure(d));
          if (!c) continue;
          const { id: _id, elementId: _e, a: _a, b: _b, qI: _qi, qJ: _qj, ...meta } = d;
          const data: DistributedLoad = { ...meta, id: newId(), elementId: segmentIds[k]!, qI: c.values[0]![0], qJ: c.values[0]![1] };
          if (c.a !== undefined) data.a = c.a;
          if (c.b !== undefined) data.b = c.b;
          deliver({ type: 'distributed', data });
        }
        break;
      }
      case 'distributed3d': {
        const d = l.data as DistributedLoad3D;
        const source = endedAtCuts(canonicalSpanLoad(elementId, d.a ?? 0, d.b ?? L, L, [[d.qYI, d.qYJ], [d.qZI, d.qZJ], [d.qXI ?? 0, d.qXJ ?? 0]], points), bounds, cutRounding);
        for (let k = 0; k < segmentIds.length; k++) {
          const c = clipTrapezoid(source.a, source.b, source.values, bounds[k]!, bounds[k + 1]!, segmentIds[k]!, segmentLengths[k]!, spanMeasure(d));
          if (!c) continue;
          const { id: _id, elementId: _e, a: _a, b: _b, qXI: _xi, qXJ: _xj, ...meta } = d;
          const data: DistributedLoad3D = {
            ...meta, id: newId(), elementId: segmentIds[k]!,
            qYI: c.values[0]![0], qYJ: c.values[0]![1], qZI: c.values[1]![0], qZJ: c.values[1]![1],
            // The axial (or global X) part is clipped like the others, and kept only when given.
            ...(d.qXI !== undefined || d.qXJ !== undefined ? { qXI: c.values[2]![0], qXJ: c.values[2]![1] } : {}),
          };
          if (c.a !== undefined) data.a = c.a;
          if (c.b !== undefined) data.b = c.b;
          deliver({ type: 'distributed3d', data });
        }
        break;
      }
      case 'pointOnElement': {
        const d = l.data as PointLoadOnElement;
        const k = segmentOf(bounds, d.a);
        deliver({ type: 'pointOnElement', data: { ...d, id: newId(), elementId: segmentIds[k]!, a: Math.max(0, d.a - bounds[k]!) } });
        break;
      }
      case 'pointOnElement3d': {
        const d = l.data as PointLoadOnElement3D;
        const k = segmentOf(bounds, d.a);
        deliver({ type: 'pointOnElement3d', data: { ...d, id: newId(), elementId: segmentIds[k]!, a: Math.max(0, d.a - bounds[k]!) } });
        break;
      }
      case 'thermal': {
        const d = l.data as ThermalLoad;
        for (const sid of segmentIds) deliver({ type: 'thermal', data: { ...d, id: newId(), elementId: sid } });
        break;
      }
      case 'prestress3d': {
        // A parabola restricted to a segment is a parabola: each takes the tendon at its own ends
        // and middle, and the anchor loads of neighbours cancel at the node they share (exact).
        const d = l.data as PrestressLoad3D;
        for (let k = 0; k < segmentIds.length; k++) {
          deliver({ type: 'prestress3d', data: { ...tendonStretch(d, bounds[k]!, bounds[k + 1]!, L), id: newId(), elementId: segmentIds[k]! } });
        }
        break;
      }
    }
  }
  return { kept, added };
}

const NO_RELEASE: Release = { my: false, mz: false, t: false };

/**
 * The fields segment `k` of `count` takes from the original member, node ids aside.
 *
 * `reinforcement` and `variableSection` are left out on purpose; see the module note.
 */
export function segmentFields(elem: Element, k: number, count: number, t0 = k / count, t1 = (k + 1) / count, length?: number): Omit<Element, 'id' | 'nodeI' | 'nodeJ'> {
  const first = k === 0, last = k === count - 1;
  const { id: _id, nodeI: _i, nodeJ: _j, reinforcement: _r, variableSection: _v, releaseI, releaseJ, jointI, jointJ, offset, ...whole } = elem;
  const out: Omit<Element, 'id' | 'nodeI' | 'nodeJ'> = {
    ...whole,
    releaseI: first ? { ...(releaseI ?? NO_RELEASE) } : { ...NO_RELEASE },
    releaseJ: last ? { ...(releaseJ ?? NO_RELEASE) } : { ...NO_RELEASE },
  };
  if (first && jointI) out.jointI = JSON.parse(JSON.stringify(jointI));
  if (last && jointJ) out.jointJ = JSON.parse(JSON.stringify(jointJ));
  /*
   * A semi-rigid end belongs to its end: the first segment keeps end I's, the last end J's, and
   * the cuts are rigid. The unbraced length and K do go to every segment, since they describe the
   * physical member between its bracings, which a cut for a node does not change.
   */
  const sr = (elem as { semiRigid?: { i?: unknown; j?: unknown } }).semiRigid;
  if (sr) {
    const kept = { ...(first && sr.i ? { i: JSON.parse(JSON.stringify(sr.i)) } : {}), ...(last && sr.j ? { j: JSON.parse(JSON.stringify(sr.j)) } : {}) };
    if (Object.keys(kept).length) (out as { semiRigid?: unknown }).semiRigid = kept;
    else delete (out as { semiRigid?: unknown }).semiRigid;
  }
  /*
   * The tension connection, like the semi-rigid end, belongs to its end. The cuts are continuous
   * material: `memberEndsFor` reads the chain and asks for no connection there.
   */
  const tc = elem.tensionConnection;
  if (tc) {
    const kept = { ...(first && tc.i ? { i: JSON.parse(JSON.stringify(tc.i)) } : {}), ...(last && tc.j ? { j: JSON.parse(JSON.stringify(tc.j)) } : {}) };
    if (Object.keys(kept).length) out.tensionConnection = kept;
    else delete out.tensionConnection;
  }
  // Flange holds are measured from the element's start node, so each segment keeps its own, from its own start.
  const br = elem.bracing;
  if (br && length !== undefined && (Array.isArray(br.top) || Array.isArray(br.bottom))) {
    const a = t0 * length, b = t1 * length;
    const cut = (h: typeof br.top) => (Array.isArray(h) ? h.filter((x) => x >= a - 1e-9 && x <= b + 1e-9).map((x) => Math.round((x - a) * 1e9) / 1e9) : h);
    out.bracing = { ...br, ...(br.top !== undefined ? { top: cut(br.top) } : {}), ...(br.bottom !== undefined ? { bottom: cut(br.bottom) } : {}) };
  }
  if (offset) {
    const o: NonNullable<Element['offset']> = { frame: offset.frame };
    const at = (t: number) => ({
      x: (1 - t) * (offset.i?.x ?? 0) + t * (offset.j?.x ?? 0),
      y: (1 - t) * (offset.i?.y ?? 0) + t * (offset.j?.y ?? 0),
      z: (1 - t) * (offset.i?.z ?? 0) + t * (offset.j?.z ?? 0),
    });
    const i = at(t0), j = at(t1);
    if (Math.hypot(i.x, i.y, i.z) > EPS) o.i = i;
    if (Math.hypot(j.x, j.y, j.z) > EPS) o.j = j;
    if (o.i || o.j) out.offset = o;
  }
  if (whole.arc) out.arc = JSON.parse(JSON.stringify(whole.arc));
  return out;
}

/** Loads are measured along the flexible segment, which may differ from the node-to-node line. */
function flexibleMemberEnds(
  elem: Element,
  ni: { id: number; x: number; y: number; z?: number },
  nj: { id: number; x: number; y: number; z?: number },
  sectionRotation = 0,
) {
  const a = { ...ni, z: ni.z ?? 0 }, b = { ...nj, z: nj.z ?? 0 };
  if (elem.offset) {
    const localY = elem.localYx === undefined ? undefined
      : { x: elem.localYx, y: elem.localYy ?? 0, z: elem.localYz ?? 0 };
    const axes = computeLocalAxes3D(a, b, localY, (elem.rollAngle ?? 0) + sectionRotation);
    for (const [point, offset] of [[a, elem.offset.i], [b, elem.offset.j]] as const) {
      if (!offset) continue;
      const v = offsetVecToSolver(offset, elem.offset.frame, axes);
      point.x += v.x; point.y += v.y; point.z += v.z;
    }
  }
  return [a, b] as const;
}

export function memberLoadGeometry(model: ModelData) {
  const embedded = shouldEmbedFlat2DModelIn3D(model);
  const ends = (elem: Element, nodes: ModelData['nodes']) => flexibleMemberEnds(
    embedded ? { ...elem, offset: undefined } : elem,
    nodes.get(elem.nodeI)!, nodes.get(elem.nodeJ)!, model.sections.get(elem.sectionId)?.rotation,
  );
  const measuredLength = ([a, b]: ReturnType<typeof flexibleMemberEnds>) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };
  return {
    length: (elem: Element) => measuredLength(ends(elem, model.nodes)),
    partition: (elem: Element, nodes: ModelData['nodes'], elements: ReadonlyMap<number, Element>, ids: readonly number[]) => {
      const children = ids.map(id => ends(elements.get(id)!, nodes));
      const lengths = children.map(measuredLength);
      const source = ends(elem, nodes);
      return {
        lengths,
        points: [[source[0].x, source[0].y, source[0].z], [source[1].x, source[1].y, source[1].z]] as MemberEndpoints,
        bounds: () => {
          return generatedMemberBounds(measuredLength(source), lengths,
            [source[0], ...children.flat(), source[1]].map(p => [p.x, p.y, p.z]));
        },
      };
    },
  };
}
