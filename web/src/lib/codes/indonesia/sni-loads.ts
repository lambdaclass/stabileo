import { deferred } from '../../utils/deferred';
import type { OccupancyEntry } from '../cirsoc101/live-loads';
import type { RoofLiveInputs } from '../cirsoc101/roof-live';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { reduceByKll, type KllReductionInputs, type KllReductionRule } from '../families/kll-reduction';
import { HEAVY_LIMIT_KNM2, THRESHOLD_M2, partition716, roofLive716 } from '../asce7-16/imposed';
import { SNI1727 } from './refs';

export { PARTITION_MIN_KNM2 } from '../asce7-16/imposed';

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('sni-1727'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const idOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const idStorage = (): ReadonlySet<string> => table().storage;
export const findIdOccupancy = (key: string) => idOccupancies().find((o) => o.key === key);

export const ID_REDUCTION: KllReductionRule = {
  prefix: 'loads.id.reduction', thresholdM2: THRESHOLD_M2, heavyKNm2: HEAVY_LIMIT_KNM2, assembly: 'always',
  refs: {
    table: [SNI1727('Table 4.3-1', 'minimum live loads')], general: SNI1727('4.7.2', 'reduction in uniform live loads'),
    kll: SNI1727('Table 4.7-1', 'live load element factor KLL'), heavy: SNI1727('4.7.3', 'heavy live loads'),
    garage: SNI1727('4.7.4', 'passenger vehicle garages'), assembly: SNI1727('4.7.5', 'assembly uses'), slab: SNI1727('4.7.6', 'one-way slabs'),
  },
};
export const reduceId = (i: KllReductionInputs) => reduceByKll(i, ID_REDUCTION);

export const idRoofLive = (i: RoofLiveInputs) => roofLive716(i, 'loads.id', SNI1727('4.8.2', 'ordinary roofs, awnings and canopies'));
export const idPartition = (lo: number, requested: number) => partition716(lo, requested, 'loads.id', SNI1727('4.3.2', 'provision for partitions'));
