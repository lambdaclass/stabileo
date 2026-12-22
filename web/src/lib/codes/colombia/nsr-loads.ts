import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { NSR_B } from './refs';

const T1 = NSR_B('Tabla B.4.2.1-1', 'cargas vivas mínimas');
const T2 = NSR_B('Tabla B.4.2.1-2', 'cargas vivas mínimas en cubiertas');
const REDUCTION = NSR_B('B.4.5.1', 'reducción de la carga viva por área aferente');

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('nsr-10'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const nsrOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const nsrStorage = (): ReadonlySet<string> => table().storage;
export const findNsrOccupancy = (key: string) => nsrOccupancies().find((o) => o.key === key);
export const LIGHT_ROOFS: readonly string[] = ['nsr_roofLightFlat', 'nsr_roofLightSteep'];

export const AREA_MIN_M2 = 35;
export const LO_ABOVE_KNM2 = 1.8;
export const LO_BELOW_KNM2 = 3.0;
export const HEAVY_LIMIT_KNM2 = 4.8;

/** B.4.5.1.2: the influence area is four panels about a column and two about a beam, which is K·At with K = 4 and 2. */
export function influenceFactor(kind: ElementKind): number | undefined {
  if (kind === 'other') return undefined;
  return kind.includes('Column') ? 4 : 2;
}

/** B.4.5.1: L = Lo (0.25 + 4.6/√Ai) where Ai ≥ 35 m² and 1.80 < Lo < 3.00 kN/m², not below 0.5 Lo (one floor) or 0.4 Lo (two or more). */
export function reduceNsr(i: { loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number; noReduction: boolean }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const lo = i.loKNm2;
  const none = (key: string, refs: ClauseRef[], params?: Record<string, number>) => ({ lKNm2: lo, refs, reason: msg(key, params) });
  if (i.noReduction) return none('loads.nsr.reduction.notPermitted', [T1]);
  const k = influenceFactor(i.elementKind);
  if (k === undefined) return none('loads.nsr.reduction.slab', [REDUCTION]);
  if (!(lo > LO_ABOVE_KNM2 + 1e-9 && lo < LO_BELOW_KNM2 - 1e-9)) return none('loads.nsr.reduction.outOfRange', [REDUCTION], { lo: round(lo, 2), above: LO_ABOVE_KNM2, below: LO_BELOW_KNM2 });
  const ai = k * Math.max(0, i.tributaryAreaM2);
  if (!(ai >= AREA_MIN_M2)) return none('loads.nsr.reduction.below', [REDUCTION], { k, at: round(i.tributaryAreaM2, 1), ai: round(ai, 1), threshold: AREA_MIN_M2 });
  const multi = i.floorsSupported >= 2;
  const raw = lo * (0.25 + 4.6 / Math.sqrt(ai)), floor = (multi ? 0.4 : 0.5) * lo;
  const l = Math.min(lo, Math.max(raw, floor));
  return {
    lKNm2: l, refs: [REDUCTION],
    reason: msg(raw < floor ? 'loads.nsr.reduction.appliedFloor' : 'loads.nsr.reduction.applied', {
      k, at: round(i.tributaryAreaM2, 1), ai: round(ai, 1), lo: round(lo, 3), l: round(l, 3), floorFactor: multi ? 0.4 : 0.5,
    }),
  };
}

/** Tabla B.4.2.1-2: light metal or timber roofs, 0.50 kN/m² up to 15° and 0.35 kN/m² steeper; any other roof takes an occupancy. */
export const ROOF_FLAT_KNM2 = 0.5;
export const ROOF_STEEP_KNM2 = 0.35;
export const ROOF_SLOPE_DEG = 15;

export function nsrRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const deg = (Math.atan(Math.max(0, i.slopePercent) / 100) * 180) / Math.PI;
  const lr = deg > ROOF_SLOPE_DEG + 1e-9 ? ROOF_STEEP_KNM2 : ROOF_FLAT_KNM2;
  return { lr, r1: 1, r2: lr / ROOF_FLAT_KNM2, refs: [T2], reason: msg('loads.nsr.roofLive', { a: round(deg, 1), limit: ROOF_SLOPE_DEG, lr }) };
}

/** NSR-10 weighs partitions as dead load (B.3.4.2): an allowance on the live load is the project's own value. */
export function nsrPartition(_lo: number, requested: number): PartitionLiveAllowance {
  const q = requested > 0 ? requested : 0;
  return { qKNm2: q, exempt: false, refs: [NSR_B('B.3.4.2', 'elementos no estructurales')], message: q === 0 ? msg('loads.nsr.partitionOff') : msg('loads.nsr.partitionApplied', { q: round(q, 3) }) };
}
