/** The building's storeys: their elevations and names, from the grid's levels or, without them, the members'. */
import { modelStore } from './model.svelte';
import { physicalGroups } from './physical';
import { defaultLevelName } from '../model/grid';

/** Never from mesh nodes: a mesh's rows of nodes are not storeys. */
export function memberElevations(): number[] {
  return [...new Set(physicalGroups().flatMap((g) => [g.physical.levelFrom, g.physical.levelTo])
    .filter((id): id is string => !!id?.startsWith('z:')).map((id) => Math.round(Number(id.slice(2)) * 1000) / 1000))].sort((p, q) => p - q);
}

export function storeyElevations(): number[] {
  const grid = modelStore.grid?.levels ?? [];
  return grid.length ? grid.map((l) => l.z) : memberElevations();
}

export function storeyNamer(): (z: number) => string {
  const grid = modelStore.grid?.levels ?? [];
  if (grid.length) return (z) => grid.find((l) => Math.abs(l.z - z) < 0.05)?.name ?? `+${z.toFixed(2)}`;
  const zs = memberElevations();
  return (z) => { const i = zs.findIndex((v) => Math.abs(v - z) < 0.05); return i >= 0 ? defaultLevelName(i) : `+${z.toFixed(2)}`; };
}
