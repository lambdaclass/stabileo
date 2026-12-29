import { deferred } from '../../utils/deferred';
import type { OccupancyEntry } from '../cirsoc101/live-loads';
import type { RoofLiveInputs } from '../cirsoc101/roof-live';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { reduceByKll, type KllReductionInputs, type KllReductionRule } from '../families/kll-reduction';
import { HEAVY_LIMIT_KNM2, THRESHOLD_M2, partition716, roofLive716 } from '../asce7-16/imposed';
import { BCP } from './refs';

export { PARTITION_MIN_KNM2 } from '../asce7-16/imposed';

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

/** Section 1607.14.2.1, Eq. 16-10. */
export const pkRoofLive = (i: RoofLiveInputs) => roofLive716(i, 'loads.pk', BCP('1607.14.2.1', 'ordinary roofs, awnings and canopies'));
/** Section 1607.5. */
export const pkPartition = (lo: number, requested: number) => partition716(lo, requested, 'loads.pk', BCP('1607.5', 'partition loads'));
