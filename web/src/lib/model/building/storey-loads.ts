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
  // A level's load on its slabs stated before storeys had their own (Stabileo AI's, until 2026-12-02):
  // the storey's when it is the only one of its kind there, so the table shows it and does not add a second.
  const type = CASE_TYPE[kind];
  const plain = [...modelStore.model.groups.values()].filter((g) => {
    const d = g.data as (StoreyDef & { drawn?: unknown; generatedBy?: unknown }) | undefined;
    return g.kind === 'floorLoad' && d && d.storey === undefined && d.drawn === undefined && d.generatedBy === undefined && d.distribution === 'slab'
      && d.target.by === 'level' && Math.abs(d.target.z - level.z) < 1e-6 && modelStore.model.loadCases.find((c) => c.id === d.caseId)?.type === type;
  });
  return plain.length === 1 ? plain[0] : undefined;
}

/** The load stated for the storey, kN/m², or null with none. */
export function storeyLoad(level: Level, kind: StoreyLoad): number | null {
  const d = groupOf(level, kind)?.data as StoreyDef | undefined;
  return d ? d.q : null;
}

const caseFor = (kind: StoreyLoad) => modelStore.model.loadCases.find((c) => c.type === CASE_TYPE[kind])?.id;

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
  const def: StoreyDef = { caseId, q, target: { by: 'level', z: level.z }, distribution: 'slab', storey: level.id, storeyLoad: kind };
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
