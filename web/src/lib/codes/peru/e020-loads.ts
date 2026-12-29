import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { E020 } from './refs';

const T1 = E020('Tabla 1', 'cargas vivas mínimas repartidas');
const REDUCTION = E020('Artículo 10', 'reducción de carga viva');

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('e-020'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const peOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const peStorage = (): ReadonlySet<string> => table().storage;
export const findPeOccupancy = (key: string) => peOccupancies().find((o) => o.key === key);

export const AREA_MIN_M2 = 40;
export const HEAVY_KNM2 = 5;
export const FLOOR_SHARE = 0.5;
export const RESTRICTED_SHARE = 0.8;

/** Table 3: k = 2 for columns, walls, interior and edge beams; 1 for slabs and everything else. */
export function influenceFactor(kind: ElementKind): number {
  return kind === 'other' ? 1 : 2;
}

/**
 * Article 10: L = Lo (0.25 + 4.6/√Ai) with Ai = k At (the floors a column carries add up), only where Ai
 * exceeds 40 m², and not below 0.5 Lo. Passenger parking, assembly, storage and loads of 5 kPa or more
 * are not reduced, except columns and walls carrying two floors or more, by 20 % at most (e, f).
 */
export function reducePe(i: { loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number; noReduction: boolean }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const lo = i.loKNm2;
  const vertical = i.elementKind.includes('Column');
  const floors = vertical ? Math.max(1, Math.round(i.floorsSupported)) : 1;
  const restricted = i.noReduction || lo >= HEAVY_KNM2 - 1e-9;
  if (restricted && !(vertical && floors >= 2)) return { lKNm2: lo, refs: [T1, REDUCTION], reason: msg('loads.pe.reduction.notPermitted') };
  const k = influenceFactor(i.elementKind);
  const ai = k * Math.max(0, i.tributaryAreaM2) * floors;
  if (!(ai > AREA_MIN_M2)) return { lKNm2: lo, refs: [REDUCTION], reason: msg('loads.pe.reduction.below', { k, at: round(i.tributaryAreaM2, 1), floors, ai: round(ai, 1), threshold: AREA_MIN_M2 }) };
  const raw = lo * (0.25 + 4.6 / Math.sqrt(ai));
  const floor = (restricted ? RESTRICTED_SHARE : FLOOR_SHARE) * lo;
  const l = Math.min(lo, Math.max(raw, floor));
  return {
    lKNm2: l, refs: [REDUCTION],
    reason: msg(raw < floor - 1e-12 ? (restricted ? 'loads.pe.reduction.restricted' : 'loads.pe.reduction.floor') : 'loads.pe.reduction.applied', {
      k, at: round(i.tributaryAreaM2, 1), floors, ai: round(ai, 1), lo: round(lo, 3), l: round(l, 3), share: floor / lo,
    }),
  };
}

/** 7.1: 1.0 kPa up to 3°, 0.05 kPa less a degree beyond, at least 0.5; light corrugated or folded covers 0.3 kPa whatever their slope. */
export const ROOF_KNM2 = 1;
export const ROOF_MIN_KNM2 = 0.5;
export const LIGHT_COVER_KNM2 = 0.3;

export function roofLoad(slopeDeg: number): number {
  const a = Math.max(0, slopeDeg);
  return a <= 3 ? ROOF_KNM2 : Math.max(ROOF_MIN_KNM2, ROOF_KNM2 - 0.05 * (a - 3));
}

export function peRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const deg = (Math.atan(Math.max(0, i.slopePercent) / 100) * 180) / Math.PI;
  const light = i.weight === 'light';
  const lr = light ? LIGHT_COVER_KNM2 : roofLoad(deg);
  return {
    lr, r1: 1, r2: lr / ROOF_KNM2, refs: [E020('7.1', 'carga viva del techo')],
    reason: msg(light ? 'loads.pe.roofLight' : 'loads.pe.roofLive', { a: round(deg, 1), lr: round(lr, 3) }),
  };
}

/** 6.3: movable partitions as an equivalent live load, 0.50 kPa half height and 1.0 kPa full height; fixed ones weigh as dead load (Article 5). */
export const PARTITION_MIN_KNM2 = 0.5;

export function pePartition(_lo: number, requested: number): PartitionLiveAllowance {
  const refs = [E020('6.3', 'tabiquería móvil')];
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg('loads.pe.partition.off', { min: PARTITION_MIN_KNM2 })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg('loads.pe.partition.belowMinimum', { q: round(asked, 3), min: PARTITION_MIN_KNM2 })
        : msg('loads.pe.partition.applied', { q: round(q, 3) }),
  };
}
