import { caseNameOf } from '../axes/case-names';
import type { LoadModelData } from '../engine/loads/load-plan';
import { isConvex } from '../engine/loads/floor-tributary';
import type { FloorLoadDef } from '../model/loads/floor-definitions';
import { PHYSICAL_GROUP_KIND } from '../model/physical/types';
import { plateGeometry, plateLoops, plateProblem, plateSurfaceOf } from '../model/physical/plate';
import type { ShellOffset } from '../model/element-3d-metadata';
import { hasShellOffset } from '../engine/shell-offsets';
import { modelStore } from './model.svelte';
import type { PhysicalLoadProvider } from './physical-load-provider';

function projectGeometry(analytical: LoadModelData): LoadModelData {
  const model = modelStore.model;
  const shells = new Map<number, { id: number; nodes: number[]; thickness: number; materialId: number; offset?: ShellOffset }>();
  const sources = [];
  for (const group of model.groups.values()) {
    const surface = group.kind === PHYSICAL_GROUP_KIND && plateSurfaceOf(group);
    if (!surface || group.members.quads?.length || group.members.plates?.length) continue;
    const { outer, holes } = plateLoops(group);
    if (holes.length || surface.arcMids?.length || surface.curved
      || plateProblem(model, outer, [])) return { ...analytical, plateRequiringMesh: group.id };
    const geo = plateGeometry(model, group)!;
    const { u, v, o } = geo.frame;
    const points = geo.outer.map(([x, y, z]): [number, number] => [
      (x - o[0]) * u[0] + (y - o[1]) * u[1] + (z - o[2]) * u[2],
      (x - o[0]) * v[0] + (y - o[1]) * v[1] + (z - o[2]) * v[2],
    ]);
    if (!isConvex(points) && !isConvex(points.reverse())) return { ...analytical, plateRequiringMesh: group.id };
    const shell = { id: -group.id, nodes: outer, thickness: surface.thickness, materialId: surface.materialId,
      ...(surface.offset && hasShellOffset(surface) ? { offset: { ...surface.offset } } : {}) };
    shells.set(shell.id, shell);
    sources.push([shell, geo.outer, model.materials.get(shell.materialId)?.rho]);
  }
  return shells.size ? { ...analytical, quads: new Map([...model.quads, ...shells]), physicalPlateSource: JSON.stringify(sources) } : analytical;
}

function project(analytical: LoadModelData): LoadModelData {
  const geometry = projectGeometry(analytical);
  const commonStairQuads: number[] = [];
  const occupancyGroups: number[] = [];
  let unclassifiedStair: number | undefined;
  for (const group of modelStore.model.groups.values()) {
    if (group.kind !== PHYSICAL_GROUP_KIND || !group.data) continue;
    if (group.data.liveOccupancy === 'escalera_otros') {
      occupancyGroups.push(group.id);
      const quads = group.members.quads ?? [];
      if (quads.length || group.members.plates?.length) commonStairQuads.push(...quads);
      else commonStairQuads.push(-group.id);
    } else if (group.data.stair || group.data.liveOccupancy !== undefined) unclassifiedStair = group.id;
  }
  if (!occupancyGroups.length && unclassifiedStair === undefined) return geometry;
  return { ...geometry, commonStairQuads, unclassifiedStair,
    physicalPlateSource: JSON.stringify([geometry.physicalPlateSource, occupancyGroups, commonStairQuads, unclassifiedStair]) };
}

export const physicalLoadProvider: PhysicalLoadProvider = {
  project,
  pressures(generatedBy) {
    const onPlates = new Map<string, { groupId: number; caseId: number; q: number; dir?: [number, number, number] }>();
    return {
      collect(load, caseId) {
        if (load.quadId >= 0) return false;
        const groupId = -load.quadId;
        const dir = load.frame === 'global' ? load.dir : undefined;
        const key = `${groupId}:${caseId}:${dir ?? ''}`;
        const q = (onPlates.get(key)?.q ?? 0) + load.q;
        onPlates.set(key, { groupId, caseId, q, ...(dir ? { dir } : {}) });
        return true;
      },
      write() {
        for (const d of onPlates.values()) {
          const def: FloorLoadDef & { generatedBy: string } = { caseId: d.caseId, q: d.q, target: { by: 'group', groupId: d.groupId }, distribution: 'slab', ...(d.dir ? { dir: d.dir } : {}), generatedBy };
          const name = `${modelStore.model.groups.get(d.groupId)?.name ?? `#${d.groupId}`} · ${caseNameOf(d.caseId) ?? d.caseId}`;
          modelStore.addGroup(name, 'floorLoad', {}, { data: def as unknown as Record<string, unknown> });
        }
      },
    };
  },
};
