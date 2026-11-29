/**
 * A boundary (CYPECAD's «zuncho» or limit): a line on a level that closes panels without a beam's
 * stiffness. It has no bars, only its two nodes, so the slab placed in a panel it closes treats that
 * side as free; a width, when it has one, is the band of slab it stands for, kept for its drawing.
 */
import { modelStore } from '../../store/model.svelte';
import { splitAtNodes } from '../edit/cut-members';
import { PHYSICAL_GROUP_KIND, type PhysicalData } from '../physical/types';
import { declare, nextName } from './declare';
import { nodeFinder, type P2 } from './draw-on-plan';
import type { Level } from '../grid';

export interface BoundaryPlaced { groupId?: number; refused?: 'length' }

export function placeBoundaryOnPlan(d: { a: P2; b: P2; level: Level; width: number }): BoundaryPlaced {
  if (Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y) < 0.05) return { refused: 'length' };
  const out: BoundaryPlaced = {};
  modelStore.batch(() => {
    const z = d.level.z, nodeAt = nodeFinder();
    const ends = [nodeAt(d.a.x, d.a.y, z), nodeAt(d.b.x, d.b.y, z)];
    const onLevel = (id: number) => Math.abs((modelStore.nodes.get(id)?.z ?? NaN) - z) < 1e-6;
    const bars = [...modelStore.elements.values()].filter((e) => onLevel(e.nodeI) && onLevel(e.nodeJ)).map((e) => e.id);
    if (bars.length) splitAtNodes(bars, ends);
    out.groupId = declare(nextName('Z')(), { nodes: ends } as never, {
      kind: 'beam', typology: 'boundary', provenance: 'declared', levelFrom: d.level.id, levelTo: d.level.id, flange: false,
      ...(d.width > 0 ? { boundaryWidth: d.width } : {}),
    } as PhysicalData);
  });
  return out;
}

/** The boundaries of level `z`, by their two nodes. */
export function boundariesAt(z: number): Array<{ groupId: number; name: string; nodes: [number, number]; width: number }> {
  const out: Array<{ groupId: number; name: string; nodes: [number, number]; width: number }> = [];
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as (PhysicalData & { boundaryWidth?: number }) | undefined;
    const ns = g.members.nodes ?? [];
    if (g.kind !== PHYSICAL_GROUP_KIND || d?.typology !== 'boundary' || ns.length !== 2) continue;
    if (ns.some((n) => Math.abs((modelStore.nodes.get(n)?.z ?? NaN) - z) > 1e-6)) continue;
    out.push({ groupId: g.id, name: g.name, nodes: [ns[0]!, ns[1]!], width: d.boundaryWidth ?? 0 });
  }
  return out;
}

/** Remove a boundary, and its nodes when nothing else holds them; one undo step. */
export function deleteBoundary(groupId: number): void {
  const g = modelStore.model.groups.get(groupId);
  if (!g) return;
  modelStore.batch(() => {
    modelStore.removeGroup(groupId);
    for (const n of g.members.nodes ?? []) {
      const used = [...modelStore.elements.values()].some((e) => e.nodeI === n || e.nodeJ === n)
        || [...modelStore.quads.values(), ...modelStore.plates.values()].some((q) => q.nodes.includes(n))
        || [...modelStore.supports.values()].some((s) => s.nodeId === n)
        || [...modelStore.model.groups.values()].some((x) => (x.members.nodes ?? []).includes(n));
      if (!used && modelStore.nodes.has(n)) modelStore.removeNode(n);
    }
  });
}
