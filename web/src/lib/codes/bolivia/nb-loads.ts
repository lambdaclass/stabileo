import { deferred } from '../../utils/deferred';
import type { OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round } from '../message';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { reduceByKll, type KllReductionInputs, type KllReductionRule } from '../families/kll-reduction';
import { NB2 } from './refs';

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('nb-1225002'));
  const tagged = (tag: string) => new Set(rows.filter((r) => r.row.tags?.[tag] === true).map((r) => r.row.key));
  return { entries: Object.freeze(rows.map((r) => r.entry)), crowd: tagged('crowd'), storage: tagged('storage') };
});

export const boOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const boCrowded = (): ReadonlySet<string> => table().crowd;
export const boStorage = (): ReadonlySet<string> => table().storage;
export const findBoOccupancy = (key: string) => boOccupancies().find((o) => o.key === key);

export const THRESHOLD_M2 = 37;
export const HEAVY_KNM2 = 5;

/** 4.8. The count of storeys of 4.8.3 is an alternative the text permits and this does not take. */
export const BO_REDUCTION: KllReductionRule = {
  prefix: 'loads.bo.reduction', thresholdM2: THRESHOLD_M2, heavyKNm2: HEAVY_KNM2, assembly: 'upToHeavy',
  refs: {
    table: [NB2('Tabla 4.1', 'sobrecargas de servicio')], general: NB2('4.8.1', 'reducción de la sobrecarga'),
    kll: NB2('Tabla 4.2', 'factor KLL'), heavy: NB2('4.8.2', 'sobrecargas pesadas'),
    garage: NB2('4.8.4', 'garajes para automóviles'), assembly: NB2('4.8.5', 'reuniones públicas'), slab: NB2('4.8.6', 'losas en una dirección'),
  },
};
/** 4.8.6 keeps a one-way slab's load whole; 4.8.2 is for loads over 5 kPa on two floors, which a slab does not carry. */
export const reduceBo = (i: KllReductionInputs) => (i.slab?.kind === 'oneWay'
  ? { lKNm2: i.loKNm2, refs: [BO_REDUCTION.refs.slab], reason: msg('loads.bo.reduction.slabSpan') }
  : reduceByKll(i, BO_REDUCTION));

export const ROOF_LO_KNM2 = 0.96;
export const ROOF_MIN_KNM2 = 0.58;
/** Eq. (4-2). */
export function boRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const at = Math.max(0, i.atM2);
  const r1 = at <= 19 ? 1 : at < 56 ? 1.2 - 0.01076 * at : 0.6;
  const f = 0.12 * Math.max(0, i.slopePercent);
  const r2 = f <= 4 ? 1 : f < 12 ? 1.2 - 0.05 * f : 0.6;
  const lr = Math.min(ROOF_LO_KNM2, Math.max(ROOF_MIN_KNM2, ROOF_LO_KNM2 * r1 * r2));
  return {
    lr, r1, r2, refs: [NB2('4.9.1', 'cargas vivas de cubierta')],
    reason: msg('loads.bo.roofLive', { at: round(at, 1), r1: round(r1, 3), f: round(f, 2), r2: round(r2, 3), lr: round(lr, 3) }),
  };
}

export const PARTITION_MIN_KNM2 = 1.2;
export const PARTITION_EXEMPT_KNM2 = 4;
/** 4.2.2. */
export function boPartition(lo: number, requested: number): PartitionLiveAllowance {
  const refs = [NB2('4.2.2', 'tabiquería móvil')];
  if (lo >= PARTITION_EXEMPT_KNM2 - 1e-9) return { qKNm2: 0, exempt: true, refs, message: msg('loads.bo.partition.exempt', { lo: round(lo, 2), limit: PARTITION_EXEMPT_KNM2 }) };
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg('loads.bo.partition.off', { min: PARTITION_MIN_KNM2 })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg('loads.bo.partition.belowMinimum', { q: round(asked, 3), min: PARTITION_MIN_KNM2 })
        : msg('loads.bo.partition.applied', { q: round(q, 3) }),
  };
}
