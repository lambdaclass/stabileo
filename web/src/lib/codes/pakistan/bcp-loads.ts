import { deferred } from '../../utils/deferred';
import type { OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round } from '../message';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { reduceByKll, type KllReductionInputs, type KllReductionRule } from '../families/kll-reduction';
import { PSF } from '../asce7/refs';
import { BCP } from './refs';

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('bcp-2021'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const pkOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const pkStorage = (): ReadonlySet<string> => table().storage;
export const findPkOccupancy = (key: string) => pkOccupancies().find((o) => o.key === key);

export const THRESHOLD_M2 = 37.16;
export const HEAVY_LIMIT_KNM2 = 100 * PSF;

export const PK_REDUCTION: KllReductionRule = {
  prefix: 'loads.pk.reduction', thresholdM2: THRESHOLD_M2, heavyKNm2: HEAVY_LIMIT_KNM2, assembly: 'always',
  refs: {
    table: [BCP('Table 1607.1', 'minimum live loads')], general: BCP('1607.12.1', 'basic uniform live load reduction'),
    kll: BCP('Table 1607.12.1', 'live load element factor KLL'), heavy: BCP('1607.12.1.2', 'heavy live loads'),
    garage: BCP('1607.12.1.3', 'passenger vehicle garages'), assembly: BCP('Table 1607.1', 'note a'), slab: BCP('1607.12.1.1', 'one-way slabs'),
  },
};

/** Section 1607.12.1, with Table 1607.1's note a keeping assembly and the uses it marks whole. */
export const reducePk = (i: KllReductionInputs) => reduceByKll(i, PK_REDUCTION);

/** Section 1607.14.2.1, Eq. 16-10: Lr = 20 R1 R2 psf, 12 ≤ Lr ≤ 20. */
export function pkRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const at = Math.max(0, i.atM2);
  const r1 = at <= 18.58 ? 1 : at < 55.74 ? 1.2 - 0.011 * at : 0.6;
  const f = 0.12 * Math.max(0, i.slopePercent);
  const r2 = f <= 4 ? 1 : f < 12 ? 1.2 - 0.05 * f : 0.6;
  const lr = Math.min(20, Math.max(12, 20 * r1 * r2)) * PSF;
  return {
    lr, r1, r2, refs: [BCP('1607.14.2.1', 'ordinary roofs, awnings and canopies')],
    reason: msg('loads.pk.roofLive', { at: round(i.atM2, 1), r1: round(r1, 3), f: round(f, 2), r2: round(r2, 3), lr: round(lr, 3) }),
  };
}

/** Section 1607.5: at least 15 psf where partitions may move, none where the live load is 80 psf or more. */
export const PARTITION_MIN_KNM2 = 15 * PSF;
export const PARTITION_EXEMPT_KNM2 = 80 * PSF;

export function pkPartition(lo: number, requested: number): PartitionLiveAllowance {
  const refs = [BCP('1607.5', 'partition loads')];
  if (lo >= PARTITION_EXEMPT_KNM2 - 1e-9) return { qKNm2: 0, exempt: true, refs, message: msg('loads.pk.partition.exempt', { lo: round(lo, 2), limit: round(PARTITION_EXEMPT_KNM2, 2) }) };
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg('loads.pk.partition.off', { min: round(PARTITION_MIN_KNM2, 2) })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg('loads.pk.partition.belowMinimum', { q: round(asked, 3), min: round(PARTITION_MIN_KNM2, 2) })
        : msg('loads.pk.partition.applied', { q: round(q, 3) }),
  };
}
