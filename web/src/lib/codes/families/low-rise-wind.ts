import type { ClauseRef } from '../regulation';
import type { EngineMessage } from '../message';

/** A rectangular building under one wind direction, heights above the ground, m. */
export interface LowRiseBuilding {
  /** Across the ridge, or along it. */
  wind: 'across' | 'along';
  eaveM: number;
  ridgeM: number;
  meanRoofM: number;
  /** Plan dimensions parallel and normal to the wind. */
  alongM: number;
  acrossM: number;
  roof: 'duo' | 'mono';
  slopeDeg: number;
  /** A single slope with the wind on its high wall. */
  ontoHighWall: boolean;
  /** The width of one span, for a code whose zones are read span by span. */
  spanM: number;
  enclosure: 'enclosed' | 'partiallyEnclosed';
}

/** A point of the roof, distances in plan, m. */
export interface RoofPlace {
  /** The slope facing the wind, the one behind the ridge, or a roof the wind runs along. */
  slope: 'windward' | 'leeward' | 'along';
  /** From the windward edge of the building, along the wind. */
  fromEdge: number;
  /** From the windward edge of its own span, along the wind. */
  fromSpanEdge: number;
  /** Behind the ridge of its own span; 0 on a windward slope. */
  behindRidge: number;
  /** To the nearest edge parallel to the wind. */
  fromSide: number;
}

/** Pressures in kN/m², positive toward the surface, the internal pressure included. */
export interface LowRiseWindCase {
  /** What the case takes on the roof and inside, for its name. */
  nameKey: string;
  nameParams?: Record<string, string | number>;
  windward(z: number): number;
  leeward(z: number): number;
  /** A wall parallel to the wind, by the distance from its windward edge. */
  side(fromEdge: number): number;
  roof(p: RoofPlace): number;
}

/** Where the pressures change, so each stretch is loaded with its own. */
export interface LowRiseCuts { side?: readonly number[]; fromEdge?: readonly number[]; fromSpanEdge?: readonly number[]; behindRidge?: readonly number[]; fromSide?: readonly number[] }

export interface LowRiseWind {
  cases: LowRiseWindCase[];
  cuts: LowRiseCuts;
  /** The code's least pressures on the walls and on the roof's silhouette, normal to the wind. */
  minimum?: { wall: number; roof: number };
  /** Velocity pressure at the reference height, kN/m². */
  q: number;
  heightM: number;
  derivation: EngineMessage[];
  assumptions: EngineMessage[];
  notCovered: EngineMessage[];
  refs: ClauseRef[];
}

export type LowRiseWindResult = LowRiseWind | { blocked: EngineMessage[] };

export const lerp = (x: number, x0: number, x1: number, y0: number, y1: number): number => (x1 === x0 ? y0 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0));

/** A column of a table at `x`, linear between rows and constant beyond them. */
export function tableAt(rows: ReadonlyArray<readonly [number, ...number[]]>, x: number): number[] {
  const first = rows[0]!, last = rows.at(-1)!;
  if (x <= first[0]) return first.slice(1);
  if (x >= last[0]) return last.slice(1);
  const k = rows.findIndex((r) => x <= r[0]);
  const a = rows[k - 1]!, b = rows[k]!;
  return a.slice(1).map((v, i) => lerp(x, a[0], b[0], v, b[i + 1]!));
}

/** A steeper roof than the code's tables print. */
export const slopeBeyond = (slopeDeg: number, limit: number): boolean => slopeDeg > limit + 1e-6;
