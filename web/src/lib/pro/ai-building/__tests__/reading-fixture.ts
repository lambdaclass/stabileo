import type { ConfirmedReading, ReadStair, TopStair, UnlaidStair } from '../../../plan-reading/stair-study';
import type { Pt } from '../../../plan-reading/types';

/** The U stairwell of the house the tests build in: 2.46 × 3.51 m, its walking line up the left flight and down the right. */
export const WELL: Pt[] = [[0, 1.33], [2.46, 1.33], [2.46, 4.84], [0, 4.84]];
export const PATH: Array<[number, number]> = [[0.57, 1.36], [0.57, 4.18], [1.89, 4.18], [1.89, 1.36]];
/** The ring of columns and beams around it, at the walls' axes. */
export const RING: Array<[number, number]> = [[-0.12, -0.12], [2.58, -0.12], [2.58, 4.96], [-0.12, 4.96]];

export function flight(storey: string, elevationM: number, toStorey: string | null, extra: Partial<ReadStair> = {}): ReadStair {
  const well = extra.wellShape ?? [WELL];
  const xs = well.flat().map((p) => p[0]), ys = well.flat().map((p) => p[1]);
  return {
    key: 's:st', regionId: 'st', sheetId: 's', storey, elevationM, toStorey, topElevationM: elevationM + 3, ...(toStorey === null ? { toRoof: true } : {}),
    shape: 'U', by: 'drawing', width: 1.14, risers: [9, null, 9], landingRun: 1.32, path: PATH.map((p) => [p[0], p[1]] as Pt), landings: [],
    well: { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] }, wellShape: well,
    rise: { heightM: 3, risers: 18, riser: 3 / 18, tread: 0.27, blondel: 0.6, ok: true }, ...extra,
  };
}

export function held(storey: string, roof: TopStair['roof'], why: TopStair['why'] = 'edit', well: Pt[][] = [WELL]): TopStair {
  return { key: 's:st', regionId: 'st', sheetId: 's', storey, roof, why, well };
}

export function reading(storeys: Array<[string, number]>, flights: ReadStair[], top: TopStair[] = [], unlaid: UnlaidStair[] = [], height = 3): ConfirmedReading {
  const last = storeys[storeys.length - 1];
  return {
    id: 'test', flights, top, unlaid,
    storeys: storeys.map(([name, elevationM]) => ({ name, elevationM, heightM: height })),
    roofM: last ? last[1] + height : null,
  };
}

/** A building of columns at the ring's corners and beams round it on every level but the first, as the AI writes it. */
export function ringBuilding(o: { levels: Array<[string, number]>; slabs?: unknown[]; stairs?: Array<{ bottom: string; top: string; path?: number[][]; plates?: boolean }>; beams?: unknown[]; columns?: unknown[]; dead?: number; live?: number }) {
  const levels = o.levels.map(([name, elevation]) => ({ name, elevation }));
  const upper = levels.slice(1).map((l) => l.name);
  return {
    levels,
    columns: o.columns ?? RING.map((at) => ({ at, b: 0.24, h: 0.24, from: levels[0]!.name, to: levels.at(-1)!.name })),
    beams: [...upper.flatMap((level) => RING.map((from, k) => ({ level, from, to: RING[(k + 1) % 4]!, b: 0.2, h: 0.4 }))), ...(o.beams ?? [])],
    slabs: o.slabs ?? [],
    stairs: (o.stairs ?? []).map((s) => ({ path: s.path ?? [[0.57, 1.4], [0.57, 4.1], [1.89, 4.1], [1.89, 1.4]], width: 1, bottom: s.bottom, top: s.top, ...(s.plates === false ? { plates: false } : {}) })),
    ...(o.dead !== undefined ? { dead_load: o.dead } : {}),
    ...(o.live !== undefined ? { live_load: o.live } : {}),
  };
}
