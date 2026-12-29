import { deferred } from '../../utils/deferred';
import type { OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { NTC_CRITERIOS } from './refs';

type Reduction = 'dwelling' | 'office';
interface Intensities { wm: number; w: number; wa: number; reduction?: Reduction }

const parse = (v: unknown, wm: number): number => {
  const s = String(v);
  return s.endsWith('Wm') ? Number(s.slice(0, -2)) * wm : Number(s);
};

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('ntc-2023'));
  const intensities = new Map<string, Intensities>(rows.map(({ row }) => {
    const wm = row.q ?? 0;
    return [row.key, { wm, w: parse(row.tags?.w, wm), wa: parse(row.tags?.wa, wm), ...(row.tags?.reduction ? { reduction: row.tags.reduction as Reduction } : {}) }];
  }));
  return { entries: Object.freeze(rows.map((r) => r.entry)), intensities };
});

export const ntcOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const findNtcOccupancy = (key: string) => ntcOccupancies().find((o) => o.key === key);
export const intensitiesOf = (key: string | undefined): Intensities | undefined => (key ? table().intensities.get(key) : undefined);

/** Wa/Wm and W/Wm of a row: the live load case carries Wm, and the accidental and long-term combinations scale it. */
export function ratiosOf(key: string | undefined): { wa: number; w: number } | undefined {
  const i = intensitiesOf(key);
  return i && i.wm > 0 ? { wa: i.wa / i.wm, w: i.w / i.wm } : undefined;
}

const T6 = NTC_CRITERIOS('Tabla 6.1.2.2', 'cargas vivas unitarias');
export const REDUCTION_AREA_M2 = 36;

/** Tabla 6.1.2.2 notes [1] and [2]: above 36 m², Wm = 0.6 + 7.8/√A for dwellings and 1.1 + 8.5/√A for offices. Reported, never applied: the one live case also carries Wa and W, which are not reduced. */
export function reducedWm(kind: Reduction, areaM2: number): number {
  return kind === 'dwelling' ? 0.6 + 7.8 / Math.sqrt(areaM2) : 1.1 + 8.5 / Math.sqrt(areaM2);
}

export function reduceNtc(o: { loKNm2: number; tributaryAreaM2: number; noReduction: boolean; occupancyKey?: string }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const kind = intensitiesOf(o.occupancyKey)?.reduction;
  if (o.noReduction || !kind) return { lKNm2: o.loKNm2, refs: [T6], reason: msg('loads.ntc.reduction.none') };
  const a = o.tributaryAreaM2;
  if (!(a > REDUCTION_AREA_M2)) return { lKNm2: o.loKNm2, refs: [T6], reason: msg('loads.ntc.reduction.below', { a: round(a, 1), limit: REDUCTION_AREA_M2 }) };
  const l = Math.min(o.loKNm2, reducedWm(kind, a));
  return { lKNm2: o.loKNm2, refs: [T6], reason: msg('loads.ntc.reduction.kept', { a: round(a, 1), l: round(l, 3), note: kind === 'dwelling' ? '[1]' : '[2]' }) };
}

/** Row h by slope: Wm 1.0 up to 5 %, 0.6 up to 10 %, 0.4 up to 20 %, 0.3 beyond; Wa 0.7, 0.3, 0.2, 0.2. */
export function roofRow(slopePercent: number): string {
  const i = Math.max(0, slopePercent);
  return i <= 5 ? 'ntc_roofFlat' : i <= 10 ? 'ntc_roof6to10' : i <= 20 ? 'ntc_roof11to20' : 'ntc_roofSteep';
}

export function ntcRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const key = roofRow(i.slopePercent);
  const wm = intensitiesOf(key)!.wm;
  return { lr: wm, r1: 1, r2: 1, refs: [T6], reason: msg('loads.ntc.roofLive', { i: round(Math.max(0, i.slopePercent), 2), wm }) };
}

/** §6.1.1.2: the table excludes partitions, which are weighed apart: a value of the project's, as a live load. */
export function ntcPartition(_lo: number, requested: number): PartitionLiveAllowance {
  const q = requested > 0 ? requested : 0;
  return { qKNm2: q, exempt: false, refs: [NTC_CRITERIOS('6.1.1.2', 'muros divisorios')], message: q === 0 ? msg('loads.ntc.partitionOff') : msg('loads.ntc.partitionApplied', { q: round(q, 3) }) };
}
