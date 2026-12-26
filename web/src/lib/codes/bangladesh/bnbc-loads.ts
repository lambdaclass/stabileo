import { deferred } from '../../utils/deferred';
import type { OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { reduceByKll, type KllReductionInputs, type KllReductionRule } from '../families/kll-reduction';
import { msg, round } from '../message';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { BNBC } from './refs';

const T623 = BNBC('Table 6.2.3', 'minimum live loads');
const T627 = BNBC('Table 6.2.7', 'live load element factor KLL');
const GENERAL = BNBC('2.3.13.1', 'reduction of live loads');

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('bnbc-2020'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const bdOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const bdStorage = (): ReadonlySet<string> => table().storage;
export const findBdOccupancy = (key: string) => bdOccupancies().find((o) => o.key === key);

export const THRESHOLD_M2 = 37.16;
export const HEAVY_LIMIT_KNM2 = 4.8;

export const BD_REDUCTION: KllReductionRule = {
  prefix: 'loads.bd.reduction', thresholdM2: THRESHOLD_M2, heavyKNm2: HEAVY_LIMIT_KNM2, assembly: 'upToHeavy',
  refs: {
    table: [T623, BNBC('2.3.13.4', 'special occupancies')], general: GENERAL, kll: T627, heavy: BNBC('2.3.13.2', 'heavy live loads'),
    garage: BNBC('2.3.13.3', 'passenger car garages'), assembly: BNBC('2.3.13.4', 'special occupancies'), slab: BNBC('2.3.13.5', 'limitations on one-way slabs'),
  },
};

/** Sec 2.3.13, with Sec 2.3.13.4 (a) keeping public assembly whole up to 4.80 kN/m² and cyclone shelters whole. */
export const reduceBd = (i: KllReductionInputs) => reduceByKll(i, BD_REDUCTION);

/** Table 6.2.4, by the slope as rise over run: flat roofs take Table 6.2.3's 1.00 kN/m². */
export function roofTableLoad(slopePercent: number): number {
  const s = Math.max(0, slopePercent) / 100;
  return s < 1 / 3 ? 1 : s < 1 ? 0.8 : 0.6;
}

/** Sec 2.3.14.1, Eq. 6.2.2: Lr = Lo R1 R2 with Lo = 1.00 kN/m², 0.60 ≤ Lr ≤ 1.00. */
export function roofReduced(atM2: number, slopePercent: number): { lr: number; r1: number; r2: number; f: number } {
  const at = Math.max(0, atM2);
  const r1 = at <= 18.58 ? 1 : at < 55.74 ? 1.2 - 0.011 * at : 0.6;
  const f = 0.12 * Math.max(0, slopePercent);
  const r2 = f <= 4 ? 1 : f < 12 ? 1.2 - 0.05 * f : 0.6;
  return { lr: Math.min(1, Math.max(0.6, r1 * r2)), r1, r2, f };
}

/** The roof's live load: Table 6.2.4's value, lowered to Eq. 6.2.2's where that gives less. */
export function bdRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const tableLr = roofTableLoad(i.slopePercent);
  const red = roofReduced(i.atM2, i.slopePercent);
  const lr = Math.min(tableLr, red.lr);
  return {
    lr, r1: red.r1, r2: red.r2,
    refs: [BNBC('Table 6.2.4', 'minimum roof live loads'), BNBC('2.3.14.1', 'flat, pitched, and curved roofs')],
    reason: msg('loads.bd.roofLive', { slope: round(i.slopePercent, 1), table: tableLr, at: round(i.atM2, 1), r1: round(red.r1, 3), f: round(red.f, 2), r2: round(red.r2, 3), lr: round(lr, 3) }),
  };
}

/** Sec 2.3.6: light partitions as a uniform live load of at least 1.2 kN/m² (33 % of their weight per metre run). */
export const PARTITION_MIN_KNM2 = 1.2;

export function bdPartition(_lo: number, requested: number): PartitionLiveAllowance {
  const refs = [BNBC('2.3.6', 'provision for partition walls')];
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg('loads.bd.partition.off', { min: PARTITION_MIN_KNM2 })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg('loads.bd.partition.belowMinimum', { q: round(asked, 3), min: PARTITION_MIN_KNM2 })
        : msg('loads.bd.partition.applied', { q: round(q, 3) }),
  };
}
