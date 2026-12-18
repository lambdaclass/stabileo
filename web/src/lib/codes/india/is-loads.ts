import { deferred } from '../../utils/deferred';
import type { ElementKind, OccupancyEntry, PartitionLiveAllowance } from '../cirsoc101/live-loads';
import type { RoofLiveInputs, RoofLiveResult } from '../cirsoc101/roof-live';
import { msg, round, type EngineMessage } from '../message';
import type { ClauseRef } from '../regulation';
import { loadsProfile } from '../../code-profiles/registry';
import { occupancyEntries } from '../../code-profiles/adapters/occupancies';
import { IS_875_2 } from './refs';

const table = deferred(() => Object.freeze(occupancyEntries(loadsProfile('is-875-2'))));

export const isOccupancies = (): readonly OccupancyEntry[] => table();
export const findIsOccupancy = (key: string) => isOccupancies().find((o) => o.key === key);

/** 3.2.1: the reduction, in percent, of the total imposed load on the floors (the roof counted) a member carries. */
export function reductionPercent(floors: number): number {
  return floors <= 1 ? 0 : floors === 2 ? 10 : floors === 3 ? 20 : floors === 4 ? 30 : floors <= 10 ? 40 : 50;
}

/**
 * 3.2.1 and its note, Appendix A: the imposed load a column carries below each floor, from the
 * top, given each floor's load; never less than the column above it carries.
 */
export function columnLoads(floorLoadsKN: readonly number[]): number[] {
  const out: number[] = [];
  let sum = 0;
  floorLoadsKN.forEach((w, i) => {
    sum += w;
    out.push(Math.max(sum * (1 - reductionPercent(i + 1) / 100), out[i - 1] ?? 0));
  });
  return out;
}

/** The share of its floors' load a column keeps below the n-th, the floors loaded alike. */
export function columnShare(floors: number): number {
  const n = Math.max(1, Math.round(floors));
  return columnLoads(Array.from({ length: n }, () => 1))[n - 1]! / n;
}

/** 3.2.1.1: floors designed for 5.0 kN/m² or more are reduced to no less than 5.0. */
export const HEAVY_FLOOR_KNM2 = 5;
/** 3.2.2: beams carrying 50 m² or more, 5 % less for each 50 m², at most 25 %. */
export const BEAM_AREA_STEP_M2 = 50;
export const BEAM_MAX_PERCENT = 25;

const COLUMN: ReadonlySet<ElementKind> = new Set(['interiorColumn', 'exteriorColumnNoCantilever', 'edgeColumnWithCantilever', 'cornerColumnWithCantilever']);
const BEAM: ReadonlySet<ElementKind> = new Set(['interiorBeam', 'edgeBeamNoCantilever']);
const R_COLUMNS = IS_875_2('3.2.1', 'reduction for floor supporting members');
const R_EXEMPT = IS_875_2('3.2.1.1', 'no reduction for plant, storage and garages');
const R_BEAMS = IS_875_2('3.2.2', 'reduction for beams in each floor level');

export function beamPercent(areaM2: number): number {
  return areaM2 > 0 ? Math.min(BEAM_MAX_PERCENT, 5 * Math.floor(areaM2 / BEAM_AREA_STEP_M2 + 1e-9)) : 0;
}

export function reduceIs(o: { loKNm2: number; tributaryAreaM2: number; elementKind: ElementKind; floorsSupported: number; noReduction: boolean }): { lKNm2: number; refs: ClauseRef[]; reason: EngineMessage } {
  if (o.noReduction) return { lKNm2: o.loKNm2, refs: [R_EXEMPT], reason: msg('loads.is.reduction.notPermitted') };
  if (COLUMN.has(o.elementKind)) {
    const share = columnShare(o.floorsSupported);
    const reduced = o.loKNm2 * share;
    const floor = o.loKNm2 >= HEAVY_FLOOR_KNM2 - 1e-9 ? HEAVY_FLOOR_KNM2 : 0;
    const l = Math.max(reduced, floor);
    return {
      lKNm2: l, refs: l > reduced + 1e-9 ? [R_COLUMNS, R_EXEMPT] : [R_COLUMNS],
      reason: msg(l > reduced + 1e-9 ? 'loads.is.reduction.heavyFloor' : 'loads.is.reduction.column', { n: Math.max(1, Math.round(o.floorsSupported)), r: round((1 - share) * 100, 1), l: round(l, 3), min: HEAVY_FLOOR_KNM2 }),
    };
  }
  if (BEAM.has(o.elementKind)) {
    const pct = beamPercent(o.tributaryAreaM2);
    const l = o.loKNm2 * (1 - pct / 100);
    return pct > 0
      ? { lKNm2: l, refs: [R_BEAMS], reason: msg('loads.is.reduction.beam', { a: round(o.tributaryAreaM2, 1), r: pct, l: round(l, 3) }) }
      : { lKNm2: o.loKNm2, refs: [R_BEAMS], reason: msg('loads.is.reduction.beamBelow', { a: round(o.tributaryAreaM2, 1), limit: BEAM_AREA_STEP_M2 }) };
  }
  return { lKNm2: o.loKNm2, refs: [R_COLUMNS], reason: msg('loads.is.reduction.none') };
}

/** Table 2: roofs up to 10° reached only for maintenance take 0.75 kN/m²; steeper ones 0.02 less a degree, at least 0.4. */
export const ROOF_MAINTENANCE_KNM2 = 0.75;
export const ROOF_MIN_KNM2 = 0.4;

export function roofLoad(slopeDeg: number): number {
  const a = Math.max(0, slopeDeg);
  return a <= 10 ? ROOF_MAINTENANCE_KNM2 : Math.max(ROOF_MIN_KNM2, ROOF_MAINTENANCE_KNM2 - 0.02 * (a - 10));
}

export function isRoofLive(i: RoofLiveInputs): RoofLiveResult {
  const deg = (Math.atan(Math.max(0, i.slopePercent) / 100) * 180) / Math.PI;
  const lr = roofLoad(deg);
  return {
    lr, r1: 1, r2: lr / ROOF_MAINTENANCE_KNM2, refs: [IS_875_2('Table 2', 'imposed loads on roofs')],
    reason: msg('loads.is.roofLive', { a: round(deg, 1), lr: round(lr, 3) }),
  };
}

/** 3.1.2: light partitions of unknown place, a third of their weight per metre run, at least 1 kN/m². */
export const PARTITION_MIN_KNM2 = 1;

export function isPartition(_lo: number, requested: number): PartitionLiveAllowance {
  const refs = [IS_875_2('3.1.2', 'loads due to light partitions')];
  const asked = requested > 0 ? requested : 0;
  const q = asked > 0 ? Math.max(asked, PARTITION_MIN_KNM2) : 0;
  return {
    qKNm2: q, exempt: false, refs,
    message: q === 0
      ? msg('loads.is.partition.off', { min: PARTITION_MIN_KNM2 })
      : asked < PARTITION_MIN_KNM2 - 1e-9
        ? msg('loads.is.partition.belowMinimum', { q: round(asked, 3), min: PARTITION_MIN_KNM2 })
        : msg('loads.is.partition.applied', { q: round(q, 3) }),
  };
}
