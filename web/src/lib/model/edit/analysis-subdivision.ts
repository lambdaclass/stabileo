/**
 * Every member cut into `n` equal segments for one analysis, the model left as
 * it is: the same split the "Subdivide" command makes (member-split.ts), applied
 * to a copy. The first segment keeps the member's id.
 *
 * Members of variable section or curved are left whole: their pieces are made
 * elsewhere (variable-members.ts) and a straight cut would change their shape.
 * A truss bar or a cable is left whole too: a node inside it would hold nothing
 * across the bar, and the structure would be a mechanism there.
 */
import type { ModelData } from '../../engine/solver-service';
import { projectSelfWeightMembers, selfWeightMemberProjection } from '../../engine/self-weight';
import type { Element, Load, Node } from '../../store/model.svelte';
import { memberLoadGeometry, segmentFields, splitElementLoads } from './member-split';

export interface Subdivision {
  model: ModelData;
  /** Original member id → its segment ids, from end I to end J. */
  segments: Map<number, number[]>;
  /** Original member id → the nodes added along it, from end I to end J. */
  inner: Map<number, number[]>;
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
  for (const [id, e] of model.elements) {
    const ni = nodes.get(e.nodeI), nj = nodes.get(e.nodeJ);
    if (!ni || !nj || e.variableSection || (e as { arc?: unknown }).arc || e.type === 'truss' || (e as { behaviour?: string }).behaviour === 'cable') {
      elements.set(id, e); segments.set(id, [id]); inner.set(id, []);
      continue;
    }
    const ts = Array.from({ length: n - 1 }, (_, k) => (k + 1) / n);
    const added: number[] = [];
    for (const t of ts) {
      const node: Node = { id: nextNode++, x: ni.x + t * (nj.x - ni.x), y: ni.y + t * (nj.y - ni.y), z: (ni.z ?? 0) + t * ((nj.z ?? 0) - (ni.z ?? 0)) };
      nodes.set(node.id, node);
      added.push(node.id);
    }
    const ends = [e.nodeI, ...added, e.nodeJ];
    const ids = ends.slice(1).map((_, k) => (k === 0 ? id : nextElem++));
    ids.forEach((sid, k) => elements.set(sid, { ...segmentFields(e, k, n, k / n, (k + 1) / n, Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0))), id: sid, nodeI: ends[k], nodeJ: ends[k + 1] } as Element));
    const { bounds, lengths, points } = geometry.partition(e, nodes, elements, ids);
    const split = splitElementLoads(loads, id, bounds(), ids, () => nextLoad++, lengths, points);
    loads = [...split.kept, ...split.added];
    segments.set(id, ids);
    inner.set(id, added);
  }
  return {
    model: {
      ...model, nodes, elements, loads,
      ...(model.groups ? { groups: groupsWithPieces(model, segments, inner) } : {}),
      [selfWeightMemberProjection]: projectSelfWeightMembers(model, segments),
    },
    segments, inner,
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
