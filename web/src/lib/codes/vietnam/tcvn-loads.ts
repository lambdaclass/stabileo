import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveResult } from '../cirsoc101/roof-live';
import type { ClauseRef } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { TCVN2737 } from './refs';

/** The letter of the areas of Tables 2, 4 and 5. */
export type Area = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'L';

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('tcvn-2737'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    area: new Map(rows.map((r) => [r.row.key, r.row.group as Area])),
    noLongTerm: new Set(rows.filter((r) => r.row.tags?.noLongTerm === true).map((r) => r.row.key)),
  };
});

export const vnOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const findVnOccupancy = (key: string) => vnOccupancies().find((o) => o.key === key);
export const areaOf = (key: string | undefined): Area | undefined => (key ? table().area.get(key) : undefined);

/** Tables 3, 4 and 5: γf of the live load; vehicles, stores and equipment 1.2. */
export const liveFactor = (area: Area | undefined): number => (area === 'E' || area === 'F' || area === 'G' ? 1.2 : 1.3);
export const isLongTerm = (area: Area | undefined): boolean => area === 'E';
/** 8.3.3 and 8.5.4: the reduced, long-term value of a live load; stores are long-term whole. */
export function longTermShare(key: string | undefined): number {
  const area = areaOf(key);
  if (!key || area === undefined || area === 'H' || table().noLongTerm.has(key)) return 0;
  return area === 'E' ? 1 : area === 'F' ? 0.6 : 0.35;
}

const COLUMN: ReadonlySet<ElementKind> = new Set(['interiorColumn', 'exteriorColumnNoCantilever', 'edgeColumnWithCantilever', 'cornerColumnWithCantilever']);
const RULES: Partial<Record<Area, { a1: number; base: number; floorsLeast: number; ref: string; floorsRef: string }>> = {
  A: { a1: 9, base: 0.4, floorsLeast: 0.5, ref: '(3)', floorsRef: '(5)' }, B: { a1: 9, base: 0.4, floorsLeast: 0.5, ref: '(3)', floorsRef: '(5)' },
  C: { a1: 36, base: 0.5, floorsLeast: 0.5, ref: '(4)', floorsRef: '(6)' }, D: { a1: 36, base: 0.5, floorsLeast: 0.5, ref: '(4)', floorsRef: '(6)' },
};
const LEAST_BY_AREA = 0.6;
const REF_AREA = TCVN2737('6.7', 'hệ số giảm theo diện chịu tải'), REF_FLOORS = TCVN2737('6.8', 'hệ số giảm theo số sàn');

/** ψ1 and ψ2, eqs. (3) and (4). */
export function areaReduction(area: Area, tributaryM2: number): number {
  const r = RULES[area];
  return !r || tributaryM2 <= r.a1 ? 1 : Math.max(LEAST_BY_AREA, r.base + (1 - r.base) / Math.sqrt(tributaryM2 / r.a1));
}
/** ψ3 and ψ4, eqs. (5) and (6), for a column, wall or footing under n floors. */
export function floorsReduction(area: Area, tributaryM2: number, n: number): number {
  const r = RULES[area];
  if (!r || n < 2) return areaReduction(area, tributaryM2);
  return Math.max(r.floorsLeast, r.base + (areaReduction(area, tributaryM2) - r.base) / Math.sqrt(n));
}

export function reduceVn(o: { loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number; occupancyKey?: string; slab?: unknown }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  const area = areaOf(o.occupancyKey), rule = area && RULES[area];
  if (!area || !rule) return { lKNm2: o.loKNm2, refs: [REF_AREA], reason: msg('loads.vn.reduction.notReduced', { area: area ?? '—' }) };
  if (o.slab !== undefined) return { lKNm2: o.loKNm2, refs: [REF_AREA], reason: msg('loads.vn.reduction.slab') };
  const n = COLUMN.has(o.elementKind) ? Math.max(1, Math.floor(o.floorsSupported)) : 1;
  const psi = n >= 2 ? floorsReduction(area, o.tributaryAreaM2, n) : areaReduction(area, o.tributaryAreaM2);
  const l = o.loKNm2 * psi;
  if (psi === 1) return { lKNm2: o.loKNm2, refs: [REF_AREA], reason: msg('loads.vn.reduction.below', { at: round(o.tributaryAreaM2, 1), limit: rule.a1, area }) };
  return {
    lKNm2: l, refs: n >= 2 ? [REF_AREA, REF_FLOORS] : [REF_AREA],
    reason: n >= 2
      ? msg('loads.vn.reduction.floors', { area, at: round(o.tributaryAreaM2, 1), n, psi: round(psi, 3), eq: rule.floorsRef, lo: o.loKNm2, l: round(l, 3) })
      : msg('loads.vn.reduction.applied', { area, at: round(o.tributaryAreaM2, 1), psi: round(psi, 3), eq: rule.ref, lo: o.loKNm2, l: round(l, 3) }),
  };
}

export const ROOF_KNM2 = 0.3;
export const vnRoofLive = (): RoofLiveResult => ({
  lr: ROOF_KNM2, r1: 1, r2: 1, refs: [TCVN2737('Bảng 4', 'khu vực H, mái không sử dụng')], reason: msg('loads.vn.roofLive', { q: ROOF_KNM2 }),
});

export const PARTITION_MIN_KNM2 = 1;
export function vnPartition(_lo: number, requested: number): PartitionLiveAllowance {
  const refs = [TCVN2737('8.3.2', 'tường ngăn tạm thời')];
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0 ? msg('loads.vn.partition.off', { min: PARTITION_MIN_KNM2 })
      : asked < PARTITION_MIN_KNM2 - 1e-9 ? msg('loads.vn.partition.belowMinimum', { q: round(asked, 3), min: PARTITION_MIN_KNM2 })
        : msg('loads.vn.partition.applied', { q: round(q, 3) }),
  };
}
