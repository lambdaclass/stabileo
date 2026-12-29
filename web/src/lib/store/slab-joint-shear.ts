/** The governing punching shear at each slab-column joint: the floor design's where it ran, else the concrete sheets' while they are current. */
import { detailingStore } from './detailing.svelte';
import { sheetsRun, sheetsStale } from './rc-sheets-view.svelte';

export interface SlabJointShear { Vu: number; position: string | null; comboName: string | null; columnElementId: number }

export function slabJointShears(): Map<number, SlabJointShear> {
  const joints = new Map<number, SlabJointShear>();
  const take = (nodeId: number, j: SlabJointShear) => { const prev = joints.get(nodeId); if (!prev || j.Vu > prev.Vu) joints.set(nodeId, j); };
  for (const a of detailingStore.assemblies) for (const r of a.families ?? []) {
    if (r.family === 'slab') for (const p of r.punching) take(p.nodeId, { Vu: p.Vu, position: p.position, comboName: p.governingCombination, columnElementId: p.columnElementId });
  }
  if (joints.size || !sheetsRun.rows || sheetsStale()) return joints;
  for (const r of sheetsRun.rows.punching) take(r.demand.joint.nodeId, { Vu: r.vu, position: r.position, comboName: null, columnElementId: r.demand.joint.columnElementId });
  return joints;
}
