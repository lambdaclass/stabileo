import type { EngineMessage } from '../../codes/message';
import { isSlabRecord, type FloorFamilyDesignRecord } from './family-record';

export interface PanelPunchingJoint {
  nodeId: number;
  columnElementId: number;
  status: string;
  position: string | null;
  utilization: number;
  Vu: number;
  governingCombination: string | null;
  reinforcement?: { legs: number; legDiameter: number; spacing: number; lines: number; overCeiling: boolean };
  reasons: readonly EngineMessage[];
}

export function punchingByPanel(
  assemblies: ReadonlyArray<{ families?: readonly FloorFamilyDesignRecord[] }>,
): Map<string, PanelPunchingJoint[]> {
  const out = new Map<string, PanelPunchingJoint[]>();
  for (const a of assemblies) {
    for (const r of a.families ?? []) {
      if (!isSlabRecord(r)) continue;
      out.set(r.ownerId, r.punching.map((p) => ({
        nodeId: p.nodeId, columnElementId: p.columnElementId, status: p.status,
        position: p.position, utilization: p.utilization, Vu: p.Vu,
        governingCombination: p.governingCombination,
        ...(p.reinforcement ? { reinforcement: p.reinforcement } : {}),
        reasons: p.status === 'UNSUPPORTED' ? p.unsupported : [],
      })));
    }
  }
  return out;
}
