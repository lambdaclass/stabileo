import { modelStore } from './model.svelte';
import { at, levelSlabs, slabOver, type P3 } from './level-slabs';
import { sheetPlacement } from './sheet-placement';
import { nearOffsets, syncMemberSeats } from './member-seats';
import { depthOf, faceShifts } from '../model/member-seat';
import type { Element } from './model.svelte';
import type { BeamLevel, MemberOffset, MemberPlace } from '../model/element-3d-metadata';

const settled = (v: number) => Math.round(v * 1e9) / 1e9 + 0;
const zero: P3 = { x: 0, y: 0, z: 0 };

/** Whether a member is a horizontal bar, the ones a slab's height and a column's face can place. */
export function horizontal(e: Pick<Element, 'type' | 'nodeI' | 'nodeJ'>): boolean {
  const a = at(e.nodeI), b = at(e.nodeJ);
  return e.type === 'frame' && !!a && !!b && Math.abs(a.z - b.z) < 1e-6 && Math.hypot(b.x - a.x, b.y - a.y) > 1e-6;
}

/** How far a member's axis stands off its nodes at a level of the slab over it, m; `slab`: its top and its soffit from them. */
export function levelRise(level: BeamLevel, depth: { above: number; below: number }, slab: { top: number; soffit: number }): number {
  if (level === 'flush') return slab.top - depth.above;
  if (level === 'under') return slab.soffit - depth.above;
  if (level === 'upturned') return slab.soffit + depth.below;
  return (slab.top + slab.soffit) / 2;
}

/** The offset of every member placed by its slab and its columns, from where those are now. */
function placedOffsets(): Map<number, MemberOffset | undefined> {
  const placed = [...modelStore.elements.values()].filter((e) => e.place && !e.seat && horizontal(e)), out = new Map<number, MemberOffset | undefined>();
  if (!placed.length) return out;
  const slabs = levelSlabs(), faces = placed.some((e) => e.place!.face) ? faceShifts(modelStore.model) : undefined;
  for (const e of placed) {
    const { level, face } = e.place!, project = sheetPlacement?.projectStand(e, slabs);
    const slab = slabOver(slabs, at(e.nodeI)!, at(e.nodeJ)!), mid = slab?.offset?.z ?? 0, half = (slab?.t ?? 0) / 2;
    const rise = (node: number): number => { const depth = level && depthOf(e, node, modelStore.model); return level && depth ? settled(levelRise(level, depth, { top: mid + half, soffit: mid - half })) : project?.z?.[node === e.nodeI ? 'i' : 'j'] ?? 0; };
    const own = (end: 'i' | 'j') => (e.offset?.frame === 'global' ? e.offset[end] : undefined) ?? zero;
    const shift = face ? faces!.get(e.id) : undefined;
    const end = (k: 'i' | 'j'): P3 => {
      const across = face ? shift?.[k] ?? [0, 0] : project?.d?.[k] ?? [own(k).x, own(k).y];
      return { x: settled(across[0]!), y: settled(across[1]!), z: rise(k === 'i' ? e.nodeI : e.nodeJ) };
    };
    const i = end('i'), j = end('j'), moves = (v: P3) => !!(v.x || v.y || v.z);
    out.set(e.id, moves(i) || moves(j) ? { frame: 'global', i, j } : undefined);
  }
  return out;
}

/** The offsets of the members placed by a slab or a column's face, written again from where those are. Returns how many moved. */
function syncMemberPlaces(): number {
  const { elements } = modelStore, moved = [...placedOffsets()].filter(([id, o]) => !nearOffsets(elements.get(id)?.offset, o));
  if (!moved.length) return 0;
  modelStore.amendLastStep(() => modelStore.bulkMutate(() => { for (const [id, offset] of moved) modelStore.updateElement(id, { offset }); }));
  return moved.length;
}

/** Every member that stands by something else, moved to where that puts it: first the ones placed by a slab or a column, then the ones resting on them. */
export function syncMemberPositions(): number {
  return syncMemberPlaces() + syncMemberSeats();
}

/** Change what places these members: a level or a face given is set, null taken away, and what is not named stays. One undo step. */
export function placeMembers(ids: Iterable<number>, change: { level?: BeamLevel | null; face?: readonly [number, number, number] | null }): void {
  modelStore.batch(() => {
    modelStore.bulkMutate(() => {
      for (const id of ids) {
        const e = modelStore.elements.get(id);
        if (!e || !horizontal(e)) continue;
        const level = change.level === undefined ? e.place?.level : change.level ?? undefined, face = change.face === undefined ? e.place?.face : change.face ?? undefined;
        const place: MemberPlace = { ...(level ? { level } : {}), ...(face ? { face: [...face] } : {}) };
        const set = level || face ? place : undefined, stand = set ? undefined : sheetPlacement?.projectStand(e, levelSlabs());
        const o = e.offset?.frame === 'global' && !e.seat ? e.offset : undefined, axis = change.face === null ? [0, 0] : undefined;
        const flat = (k: 'i' | 'j') => { const across = stand?.d?.[k] ?? axis; return { x: across?.[0] ?? o?.[k]?.x ?? 0, y: across?.[1] ?? o?.[k]?.y ?? 0, z: stand?.z?.[k] ?? 0 }; };
        const i = flat('i'), j = flat('j');
        modelStore.updateElement(id, { seat: undefined, place: set, offset: i.x || i.y || i.z || j.x || j.y || j.z ? { frame: 'global', i, j } : undefined });
      }
    });
    syncMemberPositions();
  });
}
