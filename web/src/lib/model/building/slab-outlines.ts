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
    const loose = !surface && !g.physical.meshAtSolve ? shellLoops([...(g.members.quads ?? []), ...(g.members.plates ?? []).map((p) => -p - 1)]) : null;
    const ids = surface ? (g.members.nodes ?? []).slice(0, surface.loops[0] ?? 0) : loose ? loose[0] ?? [] : g.physical.meshAtSolve?.panel ?? [];
    const ns = ids.map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
    if (ns.length < 3) continue;
    const holes: P2[][] = (loose ?? []).slice(1).map((l) => l.map((n) => modelStore.nodes.get(n)!).filter(Boolean).map((n) => ({ x: n.x, y: n.y })));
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

/**
 * The loops of node ids that bound a set of shells (quad ids, and plate ids as `-id - 1`): the
 * sides only one shell has, chained. The loop of largest area in plan first, then the holes.
 */
export function shellLoops(shells: readonly number[]): number[][] {
  const count = new Map<string, [number, number]>();
  for (const k of shells) {
    const nodes = k >= 0 ? modelStore.quads.get(k)?.nodes : modelStore.plates.get(-k - 1)?.nodes;
    if (!nodes) continue;
    nodes.forEach((a, i) => {
      const b = nodes[(i + 1) % nodes.length]!;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (count.has(key)) count.delete(key); else count.set(key, [a, b]);
    });
  }
  const next = new Map<number, number[]>();
  for (const [a, b] of count.values()) { next.set(a, [...(next.get(a) ?? []), b]); next.set(b, [...(next.get(b) ?? []), a]); }
  const seen = new Set<string>();
  const loops: number[][] = [];
  for (const [a0, b0] of count.values()) {
    const k0 = a0 < b0 ? `${a0},${b0}` : `${b0},${a0}`;
    if (seen.has(k0)) continue;
    const loop = [a0];
    let prev = a0, cur = b0;
    seen.add(k0);
    while (cur !== a0 && loop.length <= count.size) {
      loop.push(cur);
      const nx = (next.get(cur) ?? []).find((n) => { const k = n < cur ? `${n},${cur}` : `${cur},${n}`; return n !== prev && !seen.has(k); });
      if (nx === undefined) break;
      seen.add(nx < cur ? `${nx},${cur}` : `${cur},${nx}`);
      prev = cur; cur = nx;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  const area = (l: number[]) => { const p = l.map((n) => modelStore.nodes.get(n)!).filter(Boolean); return Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]!; return s + a.x * b.y - b.x * a.y; }, 0)) / 2; };
  return loops.sort((x, y) => area(y) - area(x));
}
