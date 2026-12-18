import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyRows } from '../../code-profiles/adapters/occupancies';
import { NBR_6120 } from './refs';

export type PsiGroup = 'restricted' | 'public' | 'storage';

const table = deferred(() => {
  const rows = occupancyRows(loadsProfile('nbr-6120'));
  return {
    entries: Object.freeze(rows.map((r) => r.entry)),
    psi: new Map(rows.map((r) => [r.row.key, r.row.tags?.psi as PsiGroup])),
    storage: new Set(rows.filter((r) => r.row.tags?.storage === true).map((r) => r.row.key)),
  };
});

export const nbrOccupancies = (): readonly OccupancyEntry[] => table().entries;
export const nbrStorage = (): ReadonlySet<string> => table().storage;
export const findNbrOccupancy = (key: string) => nbrOccupancies().find((o) => o.key === key);
export const psiGroupOf = (key: string | undefined): PsiGroup | undefined => (key ? table().psi.get(key) : undefined);

/** NBR 8681's grouped factors tell buildings whose live loads exceed 5 kN/m² (type 1) from the rest (type 2). */
export const TYPE_ONE_LIMIT_KNM2 = 5;

/** NBR 6120:2019 Tabela 19: αn by the floors of the same use above a column or footing. */
export function alphaN(floors: number): number {
  return floors <= 3 ? 1 : floors === 4 ? 0.8 : floors === 5 ? 0.6 : 0.4;
}

const COLUMN: ReadonlySet<ElementKind> = new Set(['interiorColumn', 'exteriorColumnNoCantilever', 'edgeColumnWithCantilever', 'cornerColumnWithCantilever']);
const REDUCTION = NBR_6120('6.12', 'redução de cargas variáveis');
const T19 = NBR_6120('Tabela 19', 'multiplicador αn');

export function reduceNbr(o: { loKNm2: number; elementKind: ElementKind; floorsSupported: number; noReduction: boolean }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  if (o.noReduction) return { lKNm2: o.loKNm2, refs: [REDUCTION], reason: msg('loads.nbr.reduction.notPermitted') };
  if (!COLUMN.has(o.elementKind)) return { lKNm2: o.loKNm2, refs: [REDUCTION], reason: msg('loads.nbr.reduction.columnsOnly') };
  const a = alphaN(o.floorsSupported);
  return { lKNm2: o.loKNm2 * a, refs: [REDUCTION, T19], reason: msg('loads.nbr.reduction.alphaN', { n: o.floorsSupported, alpha: a, l: round(o.loKNm2 * a, 3) }) };
}

export const ROOF_BASE_KNM2 = 0.5;

/** §6.4: q = 0.50·f(i) for roofs reached only for maintenance, with f = 1 below 2 %, 2 − 0.5·i up to 3 %, 0.5 from 3 %. */
export function roofFactor(slopePercent: number): number {
  const i = Math.max(0, slopePercent);
  return i < 2 ? 1 : i < 3 ? 2 - 0.5 * i : 0.5;
}

export function nbrRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const f = roofFactor(i.slopePercent);
  const lr = ROOF_BASE_KNM2 * f;
  return {
    lr, r1: 1, r2: f, refs: [NBR_6120('6.4', 'cargas variáveis em coberturas')],
    reason: msg('loads.nbr.roofLive', { i: round(Math.max(0, i.slopePercent), 2), f: round(f, 3), lr: round(lr, 3) }),
  };
}

/** Tabela 11: an added load for partitions placed anywhere, by the finished wall's weight up to 3 kN/m; not needed where q ≥ 4 kN/m². A heavier wall is a line load where it stands. */
export const NBR_PARTITIONS = { values: [0.5, 0.75, 1.0], walls: [1.0, 2.0, 3.0] } as const;
export const PARTITION_EXEMPT_KNM2 = 4;

export function nbrPartition(lo: number, requested: number): PartitionLiveAllowance {
  const refs = [NBR_6120('Tabela 11', 'paredes divisórias sem posição definida')];
  if (lo >= PARTITION_EXEMPT_KNM2 - 1e-9) return { qKNm2: 0, exempt: true, refs, message: msg('loads.nbr.partition.exempt', { lo: round(lo, 2), limit: PARTITION_EXEMPT_KNM2 }) };
  const q = requested > 0 ? requested : 0;
  if (q === 0) return { qKNm2: 0, exempt: false, refs, message: msg('loads.nbr.partition.off') };
  const k = NBR_PARTITIONS.values.findIndex((v) => Math.abs(v - q) < 1e-9);
  return {
    qKNm2: q, exempt: false, refs,
    message: k >= 0 ? msg('loads.nbr.partition.applied', { q: round(q, 3), wall: NBR_PARTITIONS.walls[k]! }) : msg('loads.nbr.partition.typed', { q: round(q, 3) }),
  };
}
