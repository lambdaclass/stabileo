import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import { K_LL } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import type { SlabReductionBasis } from '../families/load-codes';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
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
export const ONE_FLOOR_SHARE = 0.5;
export const FLOORS_SHARE = 0.4;

export interface BdReductionInputs {
  loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number;
  slab?: SlabReductionBasis;
  passengerGarage: boolean; publicAssembly: boolean; noReduction: boolean;
}

/**
 * Sec 2.3.13: L = Lo (0.25 + 4.57/√(KLL AT)) where KLL AT reaches 37.16 m², not below 0.5 Lo for one floor and 0.4 Lo
 * for more; above 4.80 kN/m² and in passenger car garages only by 20 % for two floors or more; none in assembly of
 * 4.80 kN/m² or less, in cyclone shelters and in the rows the table marks; a one-way slab's AT at most 1.5 span².
 */
export function reduceBd(i: BdReductionInputs): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const lo = i.loKNm2, multi = i.floorsSupported >= 2;
  const none = (key: string, refs: ClauseRef[], params?: Record<string, number>) => ({ lKNm2: lo, refs, reason: msg(key, params) });
  const slab = i.slab?.kind === 'oneWay' ? i.slab : undefined;
  const span = slab?.spanM;
  const spanKnown = span !== undefined && Number.isFinite(span) && span > 0;
  const area = slab && spanKnown ? Math.min(i.tributaryAreaM2, 1.5 * span ** 2) : i.tributaryAreaM2;
  const kll = K_LL[slab ? 'other' : i.elementKind], kllAt = kll * Math.max(0, area);
  const spanRefs = slab ? [BNBC('2.3.13.5', 'limitations on one-way slabs')] : [];
  const general = () => {
    if (!(kllAt >= THRESHOLD_M2)) return { l: lo, reaches: false, raw: lo, floor: lo };
    const raw = lo * (0.25 + 4.57 / Math.sqrt(kllAt)), floor = (multi ? FLOORS_SHARE : ONE_FLOOR_SHARE) * lo;
    return { l: Math.min(lo, Math.max(raw, floor)), reaches: true, raw, floor };
  };
  const byTwenty = (ref: ClauseRef, key: string, params: Record<string, number> = {}) => {
    const l = Math.max(0.8 * lo, general().l);
    return { lKNm2: l, refs: [ref, GENERAL, ...spanRefs], reason: msg(key, { ...params, l: round(l, 3) }) };
  };
  if (i.noReduction) return none('loads.bd.reduction.notPermitted', [T623, BNBC('2.3.13.4', 'special occupancies')]);
  if ((i.elementKind === 'other' && !i.slab) || (slab && !spanKnown)) return none('loads.bd.reduction.slabSpan', [BNBC('2.3.13.5', 'limitations on one-way slabs')]);
  if (i.publicAssembly && lo <= HEAVY_LIMIT_KNM2 + 1e-9) return none('loads.bd.reduction.assembly', [BNBC('2.3.13.4', 'special occupancies')], { limit: HEAVY_LIMIT_KNM2 });
  if (i.passengerGarage) {
    const ref = BNBC('2.3.13.3', 'passenger car garages');
    return multi ? byTwenty(ref, 'loads.bd.reduction.garageMulti') : none('loads.bd.reduction.garage', [ref]);
  }
  if (lo > HEAVY_LIMIT_KNM2 + 1e-9) {
    const ref = BNBC('2.3.13.2', 'heavy live loads');
    const params = { lo: round(lo, 2), limit: HEAVY_LIMIT_KNM2 };
    return multi ? byTwenty(ref, 'loads.bd.reduction.heavyMulti', params) : none('loads.bd.reduction.heavy', [ref], params);
  }
  const refs = [GENERAL, T627, ...spanRefs];
  const g = general();
  if (!g.reaches) return none('loads.bd.reduction.below', refs, { kll, at: round(area, 1), kllAt: round(kllAt, 1), threshold: THRESHOLD_M2 });
  return {
    lKNm2: g.l, refs,
    reason: msg(g.raw < g.floor ? 'loads.bd.reduction.appliedFloor' : 'loads.bd.reduction.applied', {
      kll, at: round(area, 1), kllAt: round(kllAt, 1), lo: round(lo, 3), l: round(g.l, 3), floorFactor: multi ? FLOORS_SHARE : ONE_FLOOR_SHARE,
    }),
  };
}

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
