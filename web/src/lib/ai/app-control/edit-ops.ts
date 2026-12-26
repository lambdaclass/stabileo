import { t, tp } from '../../i18n';
import { cleanUpModel, coincidentNodeGroups } from '../../model/edit/cleanup';
import { norm, reflection, repeatOffsets, rotation, translation, type Affine, type Vec3 } from '../../model/edit/affine';
import { intersectMembers, splitAtNodes } from '../../model/edit/cut-members';
import { flipMembers } from '../../model/edit/flip-members';
import type { EntitySet } from '../../model/edit/fragment';
import { freeShellEdges, looseParts, unconnectedCrossings } from '../../model/edit/hygiene';
import { mergeCollinear } from '../../model/edit/merge-collinear';
import { type AxisOrder, renumber } from '../../model/edit/renumber';
import { transformInPlace } from '../../model/edit/transform-in-place';
import { copyTransformed } from '../../model/edit/transformed-copy';
import { modelStore, uiStore } from '../../store';
import { bool, int, list, num, object, oneOf, text } from '../capabilities/changes/kinds';
import type { Where } from '../capabilities/changes/select';
import { AiActionError } from '../capabilities/limits';
import { axis, nothing, refusedBy, scope, vector } from './edit-kinds';
import { membersWhere, MEMBERS_OF, picked, WHERE } from './where';
import type { AppCommand, CommandEnd } from './types';

type Settings = Readonly<Record<string, unknown>>;
const MAX_COPIES = 200;
const MAX_COPIED = 20_000;
const ORDERS: readonly AxisOrder[] = ['zyx', 'zxy', 'xyz', 'yxz'];

const TURN = object({ through: vector('m'), axis: axis('what it turns about'), angle: num('degrees') }, ['through', 'axis', 'angle']);
const MIRROR = object({ through: vector('m'), normal: axis('perpendicular to the plane') }, ['through', 'normal']);
const HOW = { by: vector('m'), turn: TURN, mirror: MIRROR };

const leftHand = () => uiStore.axisConvention3D === 'leftHand';

/** What where picks, with what lies wholly between its nodes, as the Transform panel takes a selection; the whole model without it. */
function setOf(where: unknown): EntitySet & { size: number } {
  const p = where === undefined ? { members: [...modelStore.elements.keys()], nodes: [...modelStore.nodes.keys()], quads: [...modelStore.quads.keys()], plates: [...modelStore.plates.keys()] } : picked(where as Where);
  const nodes = new Set(p.nodes), elements = new Set(p.members), quads = new Set(p.quads), plates = new Set(p.plates);
  for (const e of modelStore.elements.values()) if (nodes.has(e.nodeI) && nodes.has(e.nodeJ)) elements.add(e.id);
  for (const q of modelStore.quads.values()) if (q.nodes.every((n) => nodes.has(n))) quads.add(q.id);
  for (const s of modelStore.plates.values()) if (s.nodes.every((n) => nodes.has(n))) plates.add(s.id);
  return { nodes, elements, quads, plates, size: nodes.size + elements.size + quads.size + plates.size };
}

/** Where each copy goes, or the one place it moves to. */
function transforms({ by, turn, mirror, times = 1, spacings }: Settings): Affine[] {
  if ([by, turn, mirror].filter((x) => x !== undefined).length !== 1) throw new AiActionError('give one of by, turn or mirror');
  const n = times as number;
  if (spacings !== undefined && by === undefined) throw new AiActionError('spacings go along by');
  if (mirror) { const m = mirror as { through: Vec3; normal: Vec3 }; return [reflection(m.through, m.normal)]; }
  if (turn) { const r = turn as { through: Vec3; axis: Vec3; angle: number }; return Array.from({ length: n }, (_, k) => rotation(r.through, r.axis, r.angle * (k + 1))); }
  if (!(norm(by as Vec3) > 1e-9)) throw new AiActionError('by moves nothing');
  return repeatOffsets(by as Vec3, n, spacings as number[] | undefined).map(translation);
}

function linkOf(section: unknown, first: number | undefined): { type: 'frame'; materialId: number; sectionId: number } | null {
  if (section === undefined) return null;
  const found = [...modelStore.sections.values()].find((s) => s.name === section || String(s.id) === section);
  if (!found) throw new AiActionError(`link: no section "${section as string}" in the model; it has ${[...modelStore.sections.values()].map((s) => s.name).slice(0, 20).join(', ')}`);
  const like = [...modelStore.elements.values()].find((e) => e.sectionId === found.id) ?? (first === undefined ? undefined : modelStore.elements.get(first));
  return { type: 'frame', sectionId: found.id, materialId: like?.materialId ?? [...modelStore.materials.keys()][0]! };
}

function copy(s: Settings): CommandEnd {
  const set = setOf(s.where), T = transforms(s);
  if (!set.size) return nothing();
  if (set.size * T.length > MAX_COPIED) throw new AiActionError(`that would add ${set.size * T.length} pieces, and ${MAX_COPIED} at once is the most`);
  const r = copyTransformed(set, T, {
    withLoads: s.loads !== false, withSupports: s.supports !== false, withGroups: true, leftHand: leftHand(),
    link: linkOf(s.link, [...set.elements][0]),
  });
  if (r.refused) return refusedBy(r.refused);
  return { ok: true, data: { nodes: r.nodes.length, members: r.elements.length, shells: r.quads.length + r.plates.length, linkMembers: r.links.length, joinedToExisting: r.welded, alreadyThere: r.duplicates, ...(Object.keys(r.warnings).length ? { warnings: r.warnings } : {}) } };
}

function move(s: Settings): CommandEnd {
  const set = setOf(s.where), [T] = transforms(s);
  if (!set.size) return nothing();
  const r = transformInPlace(set, T!, { leftHand: leftHand() });
  if (r.refused) return refusedBy(r.refused);
  return { ok: true, data: { nodes: r.movedNodes, joinedToExisting: r.welded, membersThatStretched: r.stretchedMembers, ...(Object.keys(r.warnings).length ? { warnings: r.warnings } : {}) } };
}

function divide({ where, parts }: Settings): CommandEnd {
  const ids = scope(where);
  if (!ids.length) return nothing();
  let divided = 0;
  modelStore.batch(() => { for (const id of ids) if (modelStore.subdivideElement(id, parts as number)) divided++; });
  return divided ? { ok: true, data: { divided, notDivided: ids.length - divided } } : { ok: false, error: tp('edit.variableNotCut', { n: ids.length }) };
}

function connect({ where }: Settings): CommandEnd {
  const ids = scope(where);
  if (!ids.length) return nothing();
  let crossed!: ReturnType<typeof intersectMembers>, onNodes!: ReturnType<typeof splitAtNodes>;
  modelStore.batch(() => {
    crossed = intersectMembers(ids);
    const now = new Map(crossed.cut.map((c) => [c.elementId, c.segments]));
    onNodes = splitAtNodes(ids.flatMap((id) => now.get(id) ?? [id]));
  });
  return { ok: true, data: { membersCut: crossed.cut.length + onNodes.cut.length, newNodes: crossed.nodes.length, notCut: crossed.variableNotCut + onNodes.variableNotCut, lostReinforcement: crossed.reinforcementDropped + onNodes.reinforcementDropped } };
}

function join({ where }: Settings): CommandEnd {
  const ids = scope(where);
  if (!ids.length) return nothing();
  const r = mergeCollinear(ids);
  return { ok: true, data: { membersMade: r.merged.length, absorbed: r.merged.reduce((n, m) => n + m.absorbed, 0), nodesRemoved: r.removedNodes, notJoined: r.refused, lostReinforcement: r.reinforcementDropped } };
}

function renumberAll({ order = 'zyx', start }: Settings): CommandEnd {
  const r = renumber({ nodes: true, members: true, shells: true, order: order as AxisOrder, ...(start ? { start: start as number } : {}) });
  if (!('refused' in r)) return { ok: true, data: { nodes: r.changedNodes, members: r.changedMembers, shells: r.changedShells } };
  if (r.refused === 'selfWeight') return { ok: false, error: r.message };
  return {
    ok: false, error: r.refused === 'hasDesignDocuments' ? tp('edit.renumberRefused', { fields: r.fields.join(', ') })
      : r.refused === 'orphanLoads' ? tp('edit.renumberOrphanLoads', { ids: r.ids.slice(0, 12).join(', ') })
        : tp('edit.renumberCollision', { kind: t(`edit.kind.${r.kind}`), ids: r.ids.slice(0, 12).join(', ') }),
  };
}

function lookOver(): CommandEnd {
  const m = {
    nodes: modelStore.nodes, elements: modelStore.elements, quads: modelStore.quads, plates: modelStore.plates, supports: modelStore.supports,
    connectors: modelStore.model.connectors, constraints: modelStore.model.constraints, materials: modelStore.materials, sections: modelStore.sections,
  };
  const loose = looseParts(m as never), crossings = unconnectedCrossings(modelStore.elements.keys()), edges = freeShellEdges(m as never);
  return {
    ok: true, data: {
      partsWithNoSupport: loose.length, ...(loose.length ? { theirMembers: loose.flatMap((p) => p.elements).slice(0, 40) } : {}),
      membersThatCrossWithoutANode: crossings.slice(0, 20).map((c) => [c.a, c.b]), crossings: crossings.length,
      nodesOnTopOfEachOther: coincidentNodeGroups().length, freeShellEdges: edges.length,
    },
  };
}

/** The operations of the Transform and Edit panels: each one step to undo. */
export const editCommands = (): AppCommand[] => [
  {
    id: 'copy', label: t('transform.mode.repeat'), onModel: true, needs: [], run: copy,
    says: `copy part of the model, with its loads, supports and groups: along by, times over (or at the given spacings along it), turned about an axis (times over, each by angle more), or mirrored. A copy that lands on the model joins it. Without where, the whole model`,
    takes: { where: WHERE, ...HOW, times: { doc: `how many copies, up to ${MAX_COPIES}; 1 if left out`, read: (v, at) => { const n = int('', 1).read(v, at); if (n > MAX_COPIES) throw new AiActionError(`${at}: at most ${MAX_COPIES}`); return n; } }, spacings: list(num('m', { above: 0 }), { min: 1, max: MAX_COPIES }), loads: bool('carry the loads'), supports: bool('carry the supports'), link: text('the name of a section of the model: a member of it joins each copied node to the one before') },
  },
  {
    id: 'move', label: t('transform.mode.move'), onModel: true, run: move, takes: { where: WHERE, ...HOW },
    says: 'move, turn or mirror part of the model where it is; the members that join it to the rest stretch',
  },
  { id: 'divide', label: t('edit.subdivide'), onModel: true, run: divide, says: 'divide each member into equal parts', takes: { where: MEMBERS_OF, parts: num('2 to 20', { min: 2, max: 20 }) }, needs: ['where', 'parts'] },
  { id: 'connect', label: t('edit.intersect'), onModel: true, run: connect, says: 'join members where they cross and at the nodes that lie on them, which are not connected until then', takes: { where: MEMBERS_OF } },
  { id: 'join_members', label: t('edit.merge'), onModel: true, run: join, says: 'make one member of those in line with each other, where nothing else arrives between them', takes: { where: MEMBERS_OF } },
  { id: 'flip_members', label: t('edit.title'), onModel: true, says: 'exchange the ends I and J of members', takes: { where: MEMBERS_OF }, needs: ['where'], run: ({ where }) => { const ids = membersWhere(where); if (!ids.length) return nothing(); const r = flipMembers(ids); return { ok: true, data: { flipped: r.flipped.length, notFlipped: r.skipped.length } }; } },
  { id: 'clean_up', label: t('edit.cleanTitle'), onModel: true, says: 'merge nodes on top of each other and take out repeated and zero-length members and nodes nothing uses', run: () => ({ ok: true, data: { ...cleanUpModel() } }) },
  { id: 'look_over', label: t('edit.cleanTitle'), onModel: true, says: 'find what is wrong with the geometry: parts with no support, members that cross without a node, nodes on top of each other, free edges of shells', run: lookOver },
  { id: 'renumber', label: t('edit.renumberTitle'), onModel: true, run: renumberAll, says: 'number nodes, members and shells by position; order gives the axes from the slowest to the fastest', takes: { order: oneOf(...ORDERS), start: int('the first number', 1) } },
];
