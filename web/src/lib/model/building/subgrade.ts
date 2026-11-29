/**
 * A slab on grade: its mesh rests on the ground as on Winkler springs, one vertical spring at each
 * node of k_s times the area that node carries (a quarter of each quad around it, a third of each
 * triangle). The springs follow the mesh, so they are written each time the slab is meshed for an
 * analysis, and the ones written before are taken away first; a node that already has a support of
 * the engineer's keeps it.
 *
 * Subgrade moduli to suggest, kN/m³, are the middle of Bowles' ranges (Foundation Analysis and
 * Design, Table 9-1, as Strand7, Bentley RAM and others reproduce it): the value is the engineer's,
 * from a plate test or the soil report, and these are only where to start.
 */
import { modelStore } from '../../store/model.svelte';
import { physicalPlates } from '../../store/physical-plates';

export const SUBGRADE_PRESETS: ReadonlyArray<{ key: string; k: number; range: [number, number] }> = [
  { key: 'looseSand', k: 10_000, range: [4_800, 16_000] },
  { key: 'mediumSand', k: 40_000, range: [9_600, 80_000] },
  { key: 'denseSand', k: 96_000, range: [64_000, 128_000] },
  { key: 'clayeySand', k: 56_000, range: [32_000, 80_000] },
  { key: 'siltySand', k: 36_000, range: [24_000, 48_000] },
  { key: 'softClay', k: 18_000, range: [12_000, 24_000] },
  { key: 'mediumClay', k: 36_000, range: [24_000, 48_000] },
  { key: 'stiffClay', k: 60_000, range: [48_000, 96_000] },
];

/** Area of a planar polygon of nodes. */
function area(ids: readonly number[]): number {
  const p = ids.map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
  let ax = 0, ay = 0, az = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!;
    ax += a.y * (b.z ?? 0) - (a.z ?? 0) * b.y; ay += (a.z ?? 0) * b.x - a.x * (b.z ?? 0); az += a.x * b.y - a.y * b.x;
  }
  return Math.hypot(ax, ay, az) / 2;
}

/** The springs of every slab on grade written again for its current mesh; returns how many. One undo step. */
export function syncSubgradeSprings(): number {
  let n = 0;
  modelStore.batch(() => {
    for (const e of physicalPlates()) {
      const d = (e.group.data ?? {}) as { kind?: string; typology?: string; subgrade?: number; subgradeSprings?: number[] };
      for (const id of d.subgradeSprings ?? []) if (modelStore.supports.has(id)) modelStore.removeSupport(id);
      const k = d.kind === 'slab' && d.typology === 'onGrade' ? d.subgrade ?? 0 : 0;
      const written: number[] = [];
      if (k > 0) {
        const tributary = new Map<number, number>();
        for (const q of e.group.members.quads ?? []) { const s = modelStore.quads.get(q); if (s) { const a = area(s.nodes) / s.nodes.length; for (const id of s.nodes) tributary.set(id, (tributary.get(id) ?? 0) + a); } }
        for (const q of e.group.members.plates ?? []) { const s = modelStore.plates.get(q); if (s) { const a = area(s.nodes) / s.nodes.length; for (const id of s.nodes) tributary.set(id, (tributary.get(id) ?? 0) + a); } }
        const held = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
        for (const [node, a] of tributary) {
          if (held.has(node) || a <= 0) continue;
          written.push(modelStore.addSupport(node, 'spring3d', { kx: 0, ky: 0, kz: k * a } as never));
        }
      }
      if (written.length || d.subgradeSprings?.length) {
        const now = (modelStore.model.groups.get(e.id)?.data ?? {}) as Record<string, unknown>;
        modelStore.setGroupData(e.id, { ...now, subgradeSprings: written });
      }
      n += written.length;
    }
  });
  return n;
}
