/** What plate results are read over, and the shells that belong to no plate. */
import { modelStore } from '../store/model.svelte';
import { physicalPlates, plateShellKeys } from '../store/physical-plates';
import { facingUp, plateGeometry, type PlateFrame } from '../model/physical/plate';

type Vec = [number, number, number];

export interface PlateRegion { id: number; name: string; thickness: number; mesh_m: number; keys: Set<string>; frame: PlateFrame }

export function plateRegions(): PlateRegion[] {
  return physicalPlates().flatMap((p) => {
    const g = plateGeometry(modelStore.model as never, p.group);
    return g ? [{ id: p.id, name: p.name, thickness: p.surface.thickness, mesh_m: p.surface.mesh.size, keys: new Set(plateShellKeys(p.id)), frame: facingUp(g.frame) }] : [];
  });
}

/** Elements the app makes no plate of, a warped one for instance: solved as they are, weighed, and not read by plate. */
export function looseShells(): Array<{ area: number; materialId: number; thickness: number }> {
  const all = [...[...modelStore.quads.values()].map((s) => ({ key: `q${s.id}`, s })), ...[...modelStore.plates.values()].map((s) => ({ key: `p${s.id}`, s }))];
  if (!all.length) return [];
  const owned = new Set(physicalPlates().flatMap((p) => plateShellKeys(p.id)));
  return all.filter(({ key }) => !owned.has(key)).map(({ s }) => {
    const at = s.nodes.map((id): Vec => { const n = modelStore.nodes.get(id)!; return [n.x, n.y, n.z ?? 0]; });
    const twice = at.reduce<Vec>((t, p, k) => {
      const q = at[(k + 1) % at.length]!;
      return [t[0] + p[1] * q[2] - p[2] * q[1], t[1] + p[2] * q[0] - p[0] * q[2], t[2] + p[0] * q[1] - p[1] * q[0]];
    }, [0, 0, 0]);
    return { area: Math.hypot(...twice) / 2, materialId: s.materialId, thickness: s.thickness };
  });
}
