/**
 * Copy a level's elements to other levels: the beams and slabs at the level and the columns and
 * walls of the storey below it, filtered by kind, each copy a declared element of the level it
 * lands on. One undo step. Bars and shells that are already where a copy would land are not
 * doubled, and a copied element left with nothing of its own is not kept. A slab not meshed yet and
 * a wall are placed again on the target as they would be drawn there, with their type, holes and
 * openings: the first has no bars or shells to copy, and the second's may be a masonry infill's
 * struts, which stand for the wall and are made by it.
 */
import { modelStore } from '../../store/model.svelte';
import { copyTransformed } from '../edit/transformed-copy';
import { translation } from '../edit/affine';
import type { StructuralGrid } from '../grid';
import { PHYSICAL_GROUP_KIND, type PhysicalData, type PhysicalKind } from '../physical/types';
import { levelAt } from '../physical/recognize';
import { nextName, patchGroupData, PREFIX } from './declare';
import { slabOutlines } from './slab-outlines';
import { placeSlabOnPlan } from './slab-on-plan';
import { seatSlabSystem } from './slab-systems';
import { spanAngleOf } from './slab-span';
import { placeWallOnPlan } from './wall-on-plan';
import { wallLine } from './wall-systems';
import { setPlateHoles } from '../../store/physical-plates';
import type { WallOpening } from './build-on-grid';
import type { WallMasonry } from './masonry-units';
import type { Ribs } from './slab-systems';
import { slabDataCopied } from './slab-data-copy';

export interface CopyLevelsResult { copied: number; levels: number; refused?: 'nothing' | 'levels' }

export function copyToLevels(g: StructuralGrid, o: { from: string; to: string[]; kinds: PhysicalKind[] }): CopyLevelsResult {
  const from = g.levels.find((l) => l.id === o.from);
  const targets = o.to.map((id) => g.levels.find((l) => l.id === id)).filter((l) => l && l.id !== o.from) as typeof g.levels;
  if (!from || targets.length === 0) return { copied: 0, levels: 0, refused: 'levels' };
  const picked = [...modelStore.model.groups.values()].filter((grp) => {
    if (grp.kind !== PHYSICAL_GROUP_KIND) return false;
    const d = grp.data as unknown as PhysicalData;
    if (!o.kinds.includes(d.kind)) return false;
    return d.kind === 'column' || d.kind === 'wall' ? d.levelTo === from.id : d.levelFrom === from.id;
  });
  if (picked.length === 0) return { copied: 0, levels: 0, refused: 'nothing' };
  const unmeshed = (grp: typeof picked[number]) => !(grp.members.quads ?? []).length && !(grp.members.plates ?? []).length;
  const placed = picked.filter((grp) => {
    const kind = (grp.data as unknown as PhysicalData).kind;
    return kind === 'wall' || (kind === 'slab' && unmeshed(grp));
  });
  const copiedAsIs = picked.filter((grp) => !placed.includes(grp));
  const set = {
    nodes: [] as number[],
    elements: copiedAsIs.flatMap((p) => p.members.elements ?? []),
    quads: copiedAsIs.flatMap((p) => p.members.quads ?? []),
    plates: copiedAsIs.flatMap((p) => p.members.plates ?? []),
  };
  // Only the physical groups go with the copy; every other group the set happens to fill stays.
  const others = [...modelStore.model.groups.values()].filter((grp) => !picked.includes(grp)).map((grp) => grp.id);
  let copied = 0;
  const fromZ = from.z;
  modelStore.batch(() => {
    // The frame first: a wall placed on a target finds there the beams that carry it.
    if (set.elements.length || set.quads.length || set.plates.length) copied += copyFrame();
    for (const grp of placed) copied += placeAgain(grp.id, fromZ, targets);
  });
  return { copied, levels: targets.length };

  function copyFrame(): number {
    let n = 0;
    const r = copyTransformed(set, targets.map((l) => translation([0, 0, l.z - fromZ])), { withGroups: true, withLoads: false, withSupports: false });
    const levels = modelStore.grid?.levels ?? g.levels;
    const names = Object.fromEntries((Object.keys(PREFIX) as PhysicalKind[]).map((k) => [k, nextName(PREFIX[k])])) as Record<PhysicalKind, () => string>;
    for (const id of r.groups) {
      const grp = modelStore.model.groups.get(id);
      if (!grp) continue;
      if (grp.kind !== PHYSICAL_GROUP_KIND || others.includes(id)) { modelStore.removeGroup(id); continue; }
      const m = {
        // A plate's outline is its nodes.
        ...(grp.members.nodes?.length ? { nodes: grp.members.nodes.filter((x) => modelStore.nodes.has(x)) } : {}),
        elements: (grp.members.elements ?? []).filter((x) => modelStore.elements.has(x)),
        quads: (grp.members.quads ?? []).filter((x) => modelStore.quads.has(x)),
        plates: (grp.members.plates ?? []).filter((x) => modelStore.plates.has(x)),
      };
      if (m.elements.length + m.quads.length + m.plates.length === 0) { modelStore.removeGroup(id); continue; }
      const zs = [
        ...m.elements.flatMap((e) => { const el = modelStore.elements.get(e)!; return [el.nodeI, el.nodeJ]; }),
        ...m.quads.flatMap((q) => modelStore.quads.get(q)!.nodes), ...m.plates.flatMap((q) => modelStore.plates.get(q)!.nodes),
      ].map((n) => modelStore.nodes.get(n)?.z ?? 0);
      const d = grp.data as unknown as PhysicalData;
      modelStore.setGroupMembers(id, m);
      // The copy's area loads were left out with the rest of the loads: the slab's next analysis makes its weight up again.
      modelStore.setGroupData(id, { ...slabDataCopied(grp.data ?? {}, () => undefined), levelFrom: levelAt(Math.min(...zs), levels), levelTo: levelAt(Math.max(...zs), levels) } as unknown as Record<string, unknown>);
      modelStore.renameGroup(id, names[d.kind]());
      n++;
    }
    return n;
  }
}

type SlabData = { kind?: string; typology?: string; ribs?: Ribs & { loadId?: number }; precast?: Record<string, unknown>; subgrade?: unknown; spanDirection?: 'x' | 'y'; spanAngle?: number };
type WallData = { kind?: string; typology?: string; masonry?: Partial<WallMasonry>; openings?: WallOpening[]; concreteMaterial?: number };

/** A slab not meshed yet or a wall placed on each target as it would be drawn there; how many were made. */
function placeAgain(id: number, fromZ: number, targets: readonly { id: string; z: number }[]): number {
  const g = modelStore.model.groups.get(id);
  const levels = modelStore.grid?.levels ?? [];
  if (!g) return 0;
  const d = g.data as SlabData & WallData;
  let made = 0;
  if (d.kind === 'slab') {
    const o = slabOutlines().find((x) => x.id === id);
    if (!o) return 0;
    for (const t of targets) {
      const level = levels.find((l) => l.id === t.id);
      if (!level) continue;
      const r = placeSlabOnPlan({ corners: o.pts, level, thickness: o.thickness, materialId: plateMaterial(g) ?? 1, typology: o.typology, ...(o.rise ? { rise: o.rise } : {}) });
      if (r.groupId === undefined) continue;
      const own: Record<string, unknown> = {};
      if (d.precast) own.precast = d.precast;
      if (d.subgrade !== undefined) own.subgrade = d.subgrade;
      if (d.spanDirection) own.spanDirection = d.spanDirection;
      if (typeof d.spanAngle === 'number') own.spanAngle = d.spanAngle;
      if (Object.keys(own).length) patchGroupData(r.groupId, own);
      if (d.ribs || d.precast) {
        const { loadId: _, ...ribs } = d.ribs ?? ({} as Ribs & { loadId?: number });
        seatSlabSystem(r.groupId, d.typology, ribs as Ribs, spanAngleOf(d) ?? 0);
      }
      if (o.holes.length) setPlateHoles(r.groupId, o.holes.map((h) => h.map((p) => modelStore.addNode(p.x, p.y, level.z))));
      made++;
    }
    return made;
  }
  const line = wallLine(id);
  if (!line) return 0;
  for (const t of targets) {
    const dz = t.z - fromZ;
    const lf = levelAt(line.z0 + dz, levels), lt = levelAt(line.z1 + dz, levels);
    if (lf.startsWith('z:') || lt.startsWith('z:') || lf === lt) continue;
    const r = placeWallOnPlan({
      a: line.a, b: line.b, thickness: line.thickness, levels, levelFrom: lf, levelTo: lt,
      materialId: d.concreteMaterial ?? line.materialId, meshSize: line.mesh, typology: d.typology,
      ...(d.masonry ? { masonry: d.masonry } : {}), ...(d.openings?.length ? { openings: d.openings } : {}),
    });
    made += r.groups.length ? 1 : 0;
  }
  return made;
}

function plateMaterial(g: { data?: unknown }): number | null {
  return (g.data as { surface?: { materialId?: number } } | undefined)?.surface?.materialId ?? null;
}
