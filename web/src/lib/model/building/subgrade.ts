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
import { physicalGroups } from '../../store/physical';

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

/**
 * The springs of every slab on grade, as its current mesh asks: the ones already right are kept and
 * only the difference is written, so an analysis run again on the same model changes nothing (live
 * calc runs on every change, and a model that changed itself would run it again). Returns how many
 * springs the slabs have. One undo step when anything changes.
 */
export function syncSubgradeSprings(): number {
  let n = 0;
  const plan: Array<{ id: number; keep: number[]; drop: number[]; add: Array<[number, number]>; had: number[] }> = [];
  const held = new Set<number>();
  const ours = new Set<number>();
  const slabs = physicalGroups().filter((g) => g.physical.kind === 'slab');
  for (const g of slabs) for (const id of ((g.data ?? {}) as { subgradeSprings?: number[] }).subgradeSprings ?? []) ours.add(id);
  for (const s of modelStore.supports.values()) if (!ours.has(s.id)) held.add(s.nodeId);
  for (const g of slabs) {
    const e = { id: g.id, group: g };
    const d = (g.data ?? {}) as { kind?: string; typology?: string; subgrade?: number; subgradeSprings?: number[] };
    const k = d.kind === 'slab' && d.typology === 'onGrade' ? d.subgrade ?? 0 : 0;
    const want = new Map<number, number>();
    if (k > 0) {
      for (const q of e.group.members.quads ?? []) { const sh = modelStore.quads.get(q); if (sh) { const a = area(sh.nodes) / sh.nodes.length; for (const id of sh.nodes) want.set(id, (want.get(id) ?? 0) + a * k); } }
      for (const q of e.group.members.plates ?? []) { const sh = modelStore.plates.get(q); if (sh) { const a = area(sh.nodes) / sh.nodes.length; for (const id of sh.nodes) want.set(id, (want.get(id) ?? 0) + a * k); } }
      for (const node of [...want.keys()]) if (held.has(node) || !(want.get(node)! > 0)) want.delete(node);
    }
    const had = d.subgradeSprings ?? [];
    const keep: number[] = [], drop: number[] = [];
    for (const id of had) {
      const sp = modelStore.supports.get(id);
      const w = sp ? want.get(sp.nodeId) : undefined;
      if (sp && sp.type === 'spring3d' && w !== undefined && Math.abs((sp.kz ?? 0) - w) <= 1e-9 * Math.max(1, w)) { keep.push(id); want.delete(sp.nodeId); }
      else drop.push(id);
    }
    plan.push({ id: e.id, keep, drop, add: [...want.entries()], had });
    n += keep.length + want.size;
  }
  if (!plan.some((p) => p.drop.length || p.add.length)) return n;
  modelStore.batch(() => {
    for (const p of plan) {
      if (!p.drop.length && !p.add.length) continue;
      for (const id of p.drop) if (modelStore.supports.has(id)) modelStore.removeSupport(id);
      const added = p.add.map(([node, kz]) => modelStore.addSupport(node, 'spring3d', { kx: 0, ky: 0, kz } as never));
      const now = (modelStore.model.groups.get(p.id)?.data ?? {}) as Record<string, unknown>;
      modelStore.setGroupData(p.id, { ...now, subgradeSprings: [...p.keep, ...added] });
    }
  });
  return n;
}
