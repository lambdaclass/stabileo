import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import { K_LL } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import type { SlabReductionBasis } from '../families/load-codes';
import type { LoadPlanInput } from '../../engine/loads/load-plan';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { EC_ADAPTER, codeInput, type NecHailInput } from './inputs';
import { NEC_CG } from './refs';

const T9 = NEC_CG('Tabla 9', 'sobrecargas mínimas');
const T2 = NEC_CG('Tabla 2', 'factor de sobrecarga KLL');

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('nec-15'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const necOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const necStorage = (): ReadonlySet<string> => table().storage;
export const findNecOccupancy = (key: string) => necOccupancies().find((o) => o.key === key);

export const HEAVY_LIMIT_KNM2 = 4.8;
export const THRESHOLD_M2 = 35;
/** §3.2.3: in the Andes and their foothills, from 1000 m above sea level, roof live loads are not reduced. */
export const ANDEAN_ALTITUDE_M = 1000;
export const ROOF_LO_KNM2 = 0.7;
const ROOF_MIN_KNM2 = 0.6;

export interface NecReductionInputs {
  slab?: SlabReductionBasis;
  loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number;
  passengerGarage: boolean; publicAssembly: boolean; noReduction: boolean;
}

/** §3.2.2: L = Lo (0.25 + 4.57/√(KLL·AT)) where KLL·AT ≥ 35 m², not below 0.5 Lo (one floor) or 0.4 Lo (two or more). */
export function reduceNec(i: NecReductionInputs): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const lo = i.loKNm2, multi = i.floorsSupported >= 2;
  const reduction = NEC_CG('3.2.2', 'reducción de las cargas vivas');
  const none = (key: string, refs: ClauseRef[], params?: Record<string, number>) => ({ lKNm2: lo, refs, reason: msg(key, params) });
  const slab = i.slab?.kind === 'oneWay' ? i.slab : undefined;
  const span = slab?.spanM;
  const spanKnown = span !== undefined && Number.isFinite(span) && span > 0;
  const area = slab && spanKnown ? Math.min(i.tributaryAreaM2, 1.5 * span ** 2) : i.tributaryAreaM2;
  const kll = K_LL[slab ? 'other' : i.elementKind], kllAt = kll * area;
  const general = () => {
    if (!(kllAt >= THRESHOLD_M2)) return { l: lo, reaches: false, raw: lo, floor: lo };
    const raw = lo * (0.25 + 4.57 / Math.sqrt(kllAt)), floor = (multi ? 0.4 : 0.5) * lo;
    return { l: Math.min(lo, Math.max(raw, floor)), reaches: true, raw, floor };
  };
  const byTwenty = (key: string, params: Record<string, number> = {}) => {
    const l = Math.max(0.8 * lo, general().l);
    return { lKNm2: l, refs: [reduction], reason: msg(key, { ...params, l: round(l, 3) }) };
  };
  if (i.noReduction) return none('loads.nec.reduction.notPermitted', [T9]);
  if ((i.elementKind === 'other' && !i.slab) || (slab && !spanKnown)) return none('loads.nec.reduction.slabSpan', [reduction]);
  if (i.publicAssembly) return none('loads.nec.reduction.assembly', [reduction]);
  if (i.passengerGarage) return multi ? byTwenty('loads.nec.reduction.garageMulti') : none('loads.nec.reduction.garage', [reduction]);
  if (lo > HEAVY_LIMIT_KNM2 + 1e-9) {
    const params = { lo: round(lo, 2), limit: HEAVY_LIMIT_KNM2 };
    return multi ? byTwenty('loads.nec.reduction.heavyMulti', params) : none('loads.nec.reduction.heavy', [reduction], params);
  }
  const refs = [reduction, T2];
  const g = general();
  if (!g.reaches) return none('loads.nec.reduction.below', refs, { kll, at: round(area, 1), kllAt: round(kllAt, 1), threshold: THRESHOLD_M2 });
  return {
    lKNm2: g.l, refs,
    reason: msg(g.raw < g.floor ? 'loads.nec.reduction.appliedFloor' : 'loads.nec.reduction.applied', {
      kll, at: round(area, 1), kllAt: round(kllAt, 1), lo: round(lo, 3), l: round(g.l, 3), floorFactor: multi ? 0.4 : 0.5,
    }),
  };
}

/** §3.2.3: Lr = Lo R1 R2, 0.60 ≤ Lr, with F the slope in percent; not reduced at or above 1000 m, nor where the altitude is not stated. */
export function necRoofLive(i: RoofLiveInputs, input?: Pick<LoadPlanInput, 'codeInputs'>): RoofLiveResult {
  const refs = [NEC_CG('3.2.3', 'reducción de sobrecarga en cubiertas'), T9];
  const altitude = input ? codeInput<NecHailInput>(input, EC_ADAPTER.snow).altitudeM : undefined;
  if (altitude === undefined || !(altitude >= 0)) return { lr: ROOF_LO_KNM2, r1: 1, r2: 1, refs, reason: msg('loads.nec.roofLive.noAltitude', { lo: ROOF_LO_KNM2 }) };
  if (altitude >= ANDEAN_ALTITUDE_M) return { lr: ROOF_LO_KNM2, r1: 1, r2: 1, refs, reason: msg('loads.nec.roofLive.andean', { altitude: round(altitude, 0), limit: ANDEAN_ALTITUDE_M, lo: ROOF_LO_KNM2 }) };
  const at = Math.max(0, i.atM2), f = Math.max(0, i.slopePercent);
  const r1 = at <= 18 ? 1 : at < 56 ? 1.2 - 0.011 * at : 0.6;
  const r2 = f <= 33.33 ? 1 : f < 100 ? 1.2 - 0.006 * f : 0.6;
  const lr = Math.min(ROOF_LO_KNM2, Math.max(ROOF_MIN_KNM2, ROOF_LO_KNM2 * r1 * r2));
  return { lr, r1, r2, refs, reason: msg('loads.nec.roofLive.reduced', { at: round(at, 1), r1: round(r1, 3), f: round(f, 1), r2: round(r2, 3), lr: round(lr, 3) }) };
}

/** NEC-SE-CG has no partition allowance of its own: a value of the project's, added as a live load. */
export function necPartition(_lo: number, requested: number): PartitionLiveAllowance {
  const q = requested > 0 ? requested : 0;
  return { qKNm2: q, exempt: false, refs: [NEC_CG('3.2.1', 'carga viva')], message: q === 0 ? msg('loads.nec.partitionOff') : msg('loads.nec.partitionApplied', { q: round(q, 3) }) };
}
