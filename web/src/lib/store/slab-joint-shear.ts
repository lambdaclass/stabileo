/** The governing punching shear at each slab-column joint: the floor design's where it ran and is current, else the concrete sheets' while they are. */
import { detailingStore } from './detailing.svelte';
import { sheetsRun, sheetsStale } from './rc-sheets-view.svelte';

/** `established` is false where the check it comes from refused the joint: its `Vu` is then no demand to verify against, zero or not. */
export interface SlabJointShear { Vu: number; position: string | null; comboName: string | null; columnElementId: number; established: boolean; /** Openings near the column take part of its perimeter. */ openings?: boolean }

export function slabJointShears(): Map<number, SlabJointShear> {
  const joints = new Map<number, SlabJointShear>();
  const take = (nodeId: number, j: SlabJointShear) => {
    const prev = joints.get(nodeId);
    const worst = !prev || (prev.established === j.established ? j.Vu > prev.Vu : !j.established) ? j : prev;
    joints.set(nodeId, prev?.openings || j.openings ? { ...worst, openings: true } : worst);
  };
  if (!detailingStore.modelStale) for (const a of detailingStore.assemblies) for (const r of a.families ?? []) {
    if (r.family === 'slab') for (const p of r.punching) take(p.nodeId, { Vu: p.Vu, position: p.position, comboName: p.governingCombination, columnElementId: p.columnElementId, established: p.status !== 'UNSUPPORTED', ...(p.openingLoss ? { openings: true } : {}) });
  }
  if (joints.size || !sheetsRun.rows || sheetsStale()) return joints;
  for (const r of sheetsRun.rows.punching) take(r.demand.joint.nodeId, { Vu: r.vu, position: r.position, comboName: null, columnElementId: r.demand.joint.columnElementId, established: r.status !== 'none', ...(r.figure?.opening ? { openings: true } : {}) });
  return joints;
}
