/**
 * Every member cut into `n` equal segments for one analysis, the model left as
 * it is: the same split the "Subdivide" command makes (member-split.ts), applied
 * to a copy. The first segment keeps the member's id.
 *
 * Members of variable section or curved are left whole: their pieces are made
 * elsewhere (variable-members.ts) and a straight cut would change their shape.
 * A truss bar or a cable is left whole too: a node inside it would hold nothing
 * across the bar, and the structure would be a mechanism there.
 *
 * A member with offsets is cut along its own axis, from a node at each end of it that
 * a rigid arm holds to the joint. One that rests on what it crosses leaves each end's offset to
 * the piece there, for the seat it takes instead of an arm (`engine/member-seats.ts`).
 */
import type { ModelData } from '../../engine/solver-service';
import { projectSelfWeightMembers, selfWeightMemberProjection } from '../../engine/self-weight';
import type { Element, Load, Node } from '../../store/model.svelte';
import { memberLoadGeometry, segmentFields, splitElementLoads } from './member-split';
import { shouldEmbedFlat2DModelIn3D } from '../../engine/model-embedding';
import { hasMemberOffset, memberReferenceLine, type Vec3 } from '../../engine/member-offsets';
import { computeLocalAxes3D } from '../../engine/local-axes-3d';

export interface Subdivision {
  model: ModelData;
  /** Original member id → its segment ids, from end I to end J. */
  segments: Map<number, number[]>;
  /** Original member id → the nodes added along it, from end I to end J. */
  inner: Map<number, number[]>;
  /** The nodes at the far end of an offset: none is the model's. */
  helpers?: Set<number>;
}

/** The section's direction the solver gives a member from its joints, kept on pieces whose line may lean away from them. */
function orientation(e: Element, ni: Node, nj: Node): Pick<Element, 'localYx' | 'localYy' | 'localYz'> {
  if (e.localYx !== undefined) return {};
  try {
    const { ey } = computeLocalAxes3D({ ...ni, z: ni.z ?? 0 }, { ...nj, z: nj.z ?? 0 });
    return { localYx: ey[0], localYy: ey[1], localYz: ey[2] };
  } catch {
    return {};
  }
}

export function subdivideForAnalysis(model: ModelData, n: number): Subdivision {
  const segments = new Map<number, number[]>();
  const inner = new Map<number, number[]>();
  if (!(n >= 2)) {
    for (const id of model.elements.keys()) { segments.set(id, [id]); inner.set(id, []); }
    return { model, segments, inner };
  }
  const nodes = new Map(model.nodes);
  const elements = new Map<number, Element>();
  let loads: Load[] = [...model.loads];
  let nextNode = Math.max(0, ...nodes.keys()) + 1;
  let nextElem = Math.max(0, ...model.elements.keys()) + 1;
  let nextLoad = Math.max(0, ...model.loads.map((l) => (l.data as { id?: number }).id ?? 0)) + 1;

  const geometry = memberLoadGeometry(model);
  const planar = shouldEmbedFlat2DModelIn3D(model);
  const helpers = new Set<number>();
  const arms: NonNullable<ModelData['constraints']>[number][] = [];
  const held = (joint: number, v: Vec3): number => {
    if (Math.hypot(v.x, v.y, v.z) <= 1e-9) return joint;
    const at = nodes.get(joint)!, id = nextNode++;
    nodes.set(id, { id, x: at.x + v.x, y: at.y + v.y, z: (at.z ?? 0) + v.z });
    helpers.add(id);
    arms.push({ type: 'eccentricConnection', masterNode: joint, slaveNode: id, offsetX: v.x, offsetY: v.y, offsetZ: v.z, releases: [false, false, false, false, false, false] });
    return id;
  };
  for (const [id, e] of model.elements) {
    const ni = nodes.get(e.nodeI), nj = nodes.get(e.nodeJ);
    if (!ni || !nj || e.variableSection || (e as { arc?: unknown }).arc || e.type === 'truss' || (e as { behaviour?: string }).behaviour === 'cable') {
      elements.set(id, e); segments.set(id, [id]); inner.set(id, []);
      continue;
    }
    const ts = Array.from({ length: n - 1 }, (_, k) => (k + 1) / n);
    const added: number[] = [];
    const line = !planar && hasMemberOffset(e) ? memberReferenceLine(e, ni, nj, model.sections) : null;
    const a = line?.i ?? ni, b = line?.j ?? nj;
    for (const t of ts) {
      const node: Node = { id: nextNode++, x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: (a.z ?? 0) + t * ((b.z ?? 0) - (a.z ?? 0)) };
      nodes.set(node.id, node);
      added.push(node.id);
    }
    const armed = line && !e.seat ? line : null;
    const ends = [armed ? held(e.nodeI, armed.offsetI) : e.nodeI, ...added, armed ? held(e.nodeJ, armed.offsetJ) : e.nodeJ];
    const ids = ends.slice(1).map((_, k) => (k === 0 ? id : nextElem++));
    const whole = line ? { ...e, ...orientation(e, ni, nj), offset: undefined } : e;
    ids.forEach((sid, k) => elements.set(sid, { ...segmentFields(whole, k, n, k / n, (k + 1) / n, Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))), id: sid, nodeI: ends[k], nodeJ: ends[k + 1],
      ...(line && e.seat && k === 0 ? { offset: { frame: 'global', i: line.offsetI } } : line && e.seat && k === n - 1 ? { offset: { frame: 'global', j: line.offsetJ } } : {}) } as Element));
    const { bounds, lengths, points } = geometry.partition(e, nodes, elements, ids);
    const split = splitElementLoads(loads, id, bounds(), ids, () => nextLoad++, lengths, points);
    loads = [...split.kept, ...split.added];
    segments.set(id, ids);
    inner.set(id, added);
  }
  return {
    model: {
      ...model, nodes, elements, loads,
      ...(arms.length ? { constraints: [...(model.constraints ?? []), ...arms] } : {}),
      ...(model.groups ? { groups: groupsWithPieces(model, segments, inner) } : {}),
      [selfWeightMemberProjection]: projectSelfWeightMembers(model, segments),
    },
    segments, inner, helpers,
  };
}

/** A group keeps the pieces of its members, and the nodes along a member whose two ends it holds. */
function groupsWithPieces(model: ModelData, segments: Map<number, number[]>, inner: Map<number, number[]>): NonNullable<ModelData['groups']> {
  const out: NonNullable<ModelData['groups']> = new Map();
  for (const [id, g] of model.groups!) {
    const elements = g.members.elements?.flatMap((e) => segments.get(e) ?? [e]);
    let nodes = g.members.nodes;
    if (nodes?.length) {
      const held = new Set(nodes);
      const along: number[] = [];
      for (const [eid, e] of model.elements) if (held.has(e.nodeI) && held.has(e.nodeJ)) along.push(...(inner.get(eid) ?? []));
      if (along.length) nodes = [...nodes, ...along];
    }
    out.set(id, { ...g, members: { ...g.members, ...(elements ? { elements } : {}), ...(nodes ? { nodes } : {}) } });
  }
  return out;
}
