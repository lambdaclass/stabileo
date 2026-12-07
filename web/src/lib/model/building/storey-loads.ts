/**
 * A storey's floor loads, stated in the storeys' table: its dead load and its live load, each a
 * floor-load definition on the storey's level (`model/loads/floor-definitions.ts`), so they are
 * written onto its slabs, or its beams, whenever the model under them changes.
 */
import { modelStore } from '../../store/model.svelte';
import { addFloorLoadDef, removeFloorLoadDef, syncDefinedLoads } from '../../store/defined-loads';
import type { FloorLoadDef } from '../loads/floor-definitions';
import type { Level } from '../grid';
import { constraintIndexesAt, addLevelDiaphragms } from './diaphragms';

export type StoreyLoad = 'dead' | 'live';
const CASE_TYPE: Record<StoreyLoad, string> = { dead: 'D', live: 'L' };

type StoreyDef = FloorLoadDef & { storey?: string; storeyLoad?: StoreyLoad };

function groupOf(level: Level, kind: StoreyLoad) {
  for (const g of modelStore.model.groups.values()) {
    const d = g.data as StoreyDef | undefined;
    if (g.kind === 'floorLoad' && d?.storey === level.id && d.storeyLoad === kind) return g;
  }
  return undefined;
}

/** The load stated for the storey, kN/m², or null with none. */
export function storeyLoad(level: Level, kind: StoreyLoad): number | null {
  const d = groupOf(level, kind)?.data as StoreyDef | undefined;
  return d ? d.q : null;
}

const caseFor = (kind: StoreyLoad) => modelStore.model.loadCases.find((c) => c.type === CASE_TYPE[kind])?.id;
const hasSlabs = (z: number) => [...modelStore.model.groups.values()].some((g) => g.kind === 'physicalMember'
  && (g.data as { kind?: string; levelFrom?: string } | undefined)?.kind === 'slab'
  && [...(g.members.quads ?? []), ...(g.members.plates ?? [])].length > 0
  && Math.abs((modelStore.nodes.get((g.members.nodes ?? [])[0] ?? -1)?.z ?? z) - z) < 0.05);

/**
 * States the storey's load, replacing the one it had; null or 0 removes it. False when the model
 * has no case of that kind to put it in.
 */
export function setStoreyLoad(level: Level, kind: StoreyLoad, q: number | null): boolean {
  const old = groupOf(level, kind);
  if (q === null || !Number.isFinite(q) || q === 0) {
    if (old) removeFloorLoadDef(old.id);
    return true;
  }
  const caseId = caseFor(kind);
  if (caseId === undefined) return false;
  const def: StoreyDef = { caseId, q, target: { by: 'level', z: level.z }, distribution: hasSlabs(level.z) ? 'slab' : 'twoWay', storey: level.id, storeyLoad: kind };
  if (old) {
    modelStore.batch(() => {
      modelStore.setGroupData(old.id, { ...(old.data ?? {}), ...def } as unknown as Record<string, unknown>);
      syncDefinedLoads();
    });
    return true;
  }
  addFloorLoadDef(`${level.name} · ${kind === 'dead' ? 'CM' : 'Q'}`, def);
  return true;
}

/** Whether the level's nodes are tied by a rigid diaphragm. */
export const hasDiaphragm = (level: Level): boolean => constraintIndexesAt(level.z).length > 0;

/**
 * Ties the level's nodes by a rigid diaphragm, made again from the nodes there now, or unties them.
 * One undo step.
 */
export function setDiaphragm(level: Level, on: boolean): void {
  modelStore.batch(() => {
    for (const i of constraintIndexesAt(level.z).sort((a, b) => b - a)) modelStore.removeConstraint(i);
    if (on) addLevelDiaphragms([level.z]);
  });
}
