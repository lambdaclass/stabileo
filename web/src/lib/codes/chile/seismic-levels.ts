import type { ClauseRef } from '../regulation';
import { msg, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import { familySeismicMass } from '../../engine/loads/family-seismic-mass';
import { clPartition, findClOccupancy } from './nch1537-loads';

export function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

export interface MassShares { floor: number; roof: number; maintenance: number }
/** Weighs every level above the base with those shares of its live load; null, with its message, when nothing weighs. */
export function weighLevels(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink, shares: MassShares): { elevated: LevelMass[]; base: number; height: number; p: number } | null {
  const base = Math.min(...levels.map((l) => l.elevation));
  const top = Math.max(...levels.map((l) => l.elevation));
  const weigh = familySeismicMass(input, levels, sink, -1);
  // The floor's live load already holds the partitions, at its share.
  const partitions = (1 - shares.floor) * clPartition(findClOccupancy(input.occupancyKey)?.uniformKNm2 ?? 0, input.partitionLive ?? 0).qKNm2;
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, shares.floor, shares.roof, input.roof && l.elevation > top - 1e-6 ? 0 : partitions, 0, shares.maintenance); });
  const elevated = levels.filter((l) => l.elevation > base + 1e-6 && l.weightKN > 0);
  const p = elevated.reduce((s, l) => s + l.weightKN, 0);
  if (!(p > 0)) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return null; }
  return { elevated, base, height: Math.max(...elevated.map((l) => l.elevation)) - base, p };
}
