import { deferred } from '../../utils/deferred';
import type { OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round } from '../message';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { reduceByKll, type KllReductionInputs, type KllReductionRule } from '../families/kll-reduction';
import { N1537 } from './refs';

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('nch-1537'));
  const tagged = (tag: string) => new Set(rows.filter((r) => r.row.tags?.[tag] === true).map((r) => r.row.key));
  return { entries: Object.freeze(rows.map((r) => r.entry)), crowd: tagged('crowd'), storage: tagged('storage') };
});

export const clOccupancies = (): readonly OccupancyEntry[] => table().entries;
/** The uses NCh 433 5.5.1 weighs with half their live load: people or goods usually crowd them. */
export const clCrowded = (): ReadonlySet<string> => table().crowd;
export const clStorage = (): ReadonlySet<string> => table().storage;
export const findClOccupancy = (key: string) => clOccupancies().find((o) => o.key === key);

export const THRESHOLD_M2 = 36;
export const HEAVY_KNM2 = 5;

export const CL_REDUCTION: KllReductionRule = {
  prefix: 'loads.cl.reduction', thresholdM2: THRESHOLD_M2, heavyKNm2: HEAVY_KNM2, assembly: 'upToHeavy',
  refs: {
    table: [N1537('Tabla 4', 'cargas de uso mínimas')], general: N1537('8.1', 'reducción de cargas de uso de piso'),
    kll: N1537('Tabla 1', 'factor KLL'), heavy: N1537('8.1', 'cargas de uso mayores que 5 kPa'),
    garage: N1537('8.1', 'estacionamientos de vehículos de pasajeros'), assembly: N1537('8.1', 'lugares de uso público'), slab: N1537('8.1', 'losas en una dirección'),
  },
};
export const reduceCl = (i: KllReductionInputs) => reduceByKll(i, CL_REDUCTION);

export const ROOF_LO_KNM2 = 1;
export const ROOF_MIN_KNM2 = 0.3;
/** 8.2: Lr = Lo RA RF on a roof only maintenance reaches, between 0,3 Lo and Lo and never under 0,30 kPa. */
export function clRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const at = Math.max(0, i.atM2), f = Math.max(0, i.slopePercent);
  const r1 = at < 50 ? 1 - 0.008 * at : 0.6;
  const r2 = f < 30 ? 1 - 0.0233 * f : 0.3;
  const product = r1 * r2;
  const lr = Math.max(ROOF_LO_KNM2 * (product >= 0.84 ? 1 : Math.max(0.3, product)), ROOF_MIN_KNM2);
  return {
    lr, r1, r2, refs: [N1537('8.2', 'reducción de cargas de uso de techo')],
    reason: msg('loads.cl.roofLive', { at: round(at, 1), r1: round(r1, 3), f: round(f, 1), r2: round(r2, 3), lr: round(lr, 3) }),
  };
}

export const PARTITION_MIN_KNM2 = 0.7;
export const PARTITION_EXEMPT_KNM2 = 4;
/** 5.2.1 b): at least 0,70 kPa where partitions may be moved, none where the live load is 4,0 kPa or more. */
export function clPartition(lo: number, requested: number): PartitionLiveAllowance {
  const refs = [N1537('5.2.1', 'tabiques')];
  if (lo >= PARTITION_EXEMPT_KNM2 - 1e-9) return { qKNm2: 0, exempt: true, refs, message: msg('loads.cl.partition.exempt', { lo: round(lo, 2), limit: PARTITION_EXEMPT_KNM2 }) };
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg('loads.cl.partition.off', { min: PARTITION_MIN_KNM2 })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg('loads.cl.partition.belowMinimum', { q: round(asked, 3), min: PARTITION_MIN_KNM2 })
        : msg('loads.cl.partition.applied', { q: round(q, 3) }),
  };
}
