/**
 * Every slab of the building with its outline in plan, however it was placed: a plate drawn on the
 * plan (its outline loop), or a slab placed one shell per panel to be meshed at the solve (its
 * panel's corners, `deferred-slabs.ts`). What reads where the slabs are (the review, the loads
 * drawn on the plan, the plan of formwork, the selection's supports) reads it from here.
 */
import { modelStore } from '../../store/model.svelte';
import { physicalGroups } from '../../store/physical';
import { plateSurfaceOf } from '../physical/plate';
import type { P2 } from './draw-on-plan';

export interface SlabOutline {
  id: number; name: string;
  pts: P2[];
  /** Its holes, each a loop in plan. */
  holes: P2[][];
  /** The level its nodes are on, m. */
  z: number;
  rise: number;
  thickness: number;
  /** From its top to its lowest face, m: a ribbed slab's ribs, a precast floor's whole depth, else its thickness. */
  depth: number;
  edges: string[];
  typology?: string;
}

export function slabOutlines(): SlabOutline[] {
  const out: SlabOutline[] = [];
  for (const g of physicalGroups()) {
    if (g.physical.kind !== 'slab') continue;
    const surface = plateSurfaceOf(g);
    const ids = surface ? (g.members.nodes ?? []).slice(0, surface.loops[0] ?? 0) : g.physical.meshAtSolve?.panel ?? [];
    const ns = ids.map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (ns.length < 3) continue;
    const holes: P2[][] = [];
    if (surface) {
      let at = surface.loops[0] ?? 0;
      for (const k of surface.loops.slice(1)) {
        holes.push((g.members.nodes ?? []).slice(at, at + k).map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n).map((n) => ({ x: n.x, y: n.y })));
        at += k;
      }
    }
    const first = (g.members.quads ?? [])[0];
    const thickness = surface?.thickness ?? (first !== undefined ? modelStore.quads.get(first)?.thickness : undefined) ?? 0;
    const d = g.data as { ribs?: { h: number }; precast?: { depth: number } } | undefined;
    const ribbed = g.physical.typology === 'joist' || g.physical.typology === 'waffle';
    const depth = Math.max(thickness, (ribbed ? d?.ribs?.h : undefined) ?? d?.precast?.depth ?? thickness);
    out.push({
      id: g.id, name: g.name, pts: ns.map((n) => ({ x: n.x, y: n.y })), holes, z: ns[0]!.z ?? 0, rise: surface?.rise ?? 0, thickness, depth,
      edges: g.physical.edges ?? [], ...(g.physical.typology ? { typology: g.physical.typology } : {}),
    });
  }
  return out;
}
