import { faceLayout, groupsArea } from './bars';
import type { BarGroup } from './types';

export interface FaceReading { centroid: number; area: number }
export type ReadFace = (groups: readonly BarGroup[], stirrupDia: number) => FaceReading;

const layOut = (groups: readonly BarGroup[], b: number, cover: number, stirrupDia: number): FaceReading =>
  ({ centroid: faceLayout(groups, b, cover, stirrupDia).centroidFromFace, area: groupsArea(groups) });

/** Lays out each set of bars of a web once, m and cm². It answers by the bars and not by the array that carries them, and is meant to live as long as the row being built. */
export function faceReader(b: number, cover: number): ReadFace {
  const known = new Map<string, FaceReading>();
  return (groups, stirrupDia) => {
    let key = `${stirrupDia}`;
    for (const g of groups) key += `|${g.count}x${g.dia}`;
    let reading = known.get(key);
    if (!reading) { reading = layOut(groups, b, cover, stirrupDia); known.set(key, reading); }
    return reading;
  };
}

/** `find` with the answer for each position kept: combinations share their positions. */
export function keptByPosition<T>(find: (x: number) => T): (x: number) => T {
  const known = new Map<number, T>();
  return (x) => {
    if (!known.has(x)) known.set(x, find(x));
    return known.get(x)!;
  };
}
