import { cutoffStations } from '../../rc-sheets/cutoff';
import type { MomentStation } from './generate-beam';

export interface CutoffAction {
  comboId: number;
  mPos: number;
  mNeg: number;
  v: number;
  axialCompression: number;
  minorMoment: number;
  torsion: number;
}

export function cutoffActionReader(stations: readonly MomentStation[]) {
  const byCombo = new Map<number, Map<number, CutoffAction[]>>();
  for (const station of stations) {
    const actions = station.actions ?? [{
      comboId: 0, mPos: station.mPos, mNeg: station.mNeg, v: station.v,
      axialCompression: station.axialCompression ?? NaN, minorMoment: 0, torsion: 0,
    }];
    for (const action of actions) {
      let samples = byCombo.get(action.comboId);
      if (!samples) { samples = new Map(); byCombo.set(action.comboId, samples); }
      const existing = samples.get(station.x);
      if (existing) existing.push(action);
      else samples.set(station.x, [action]);
    }
  }
  const grids = [...byCombo.values()].map(samples => [...samples].map(([x, actions]) => ({ x, actions })).sort((a, b) => a.x - b.x));
  return (x: number): CutoffAction[][] => grids.map(grid =>
    x < grid[0]!.x || x > grid.at(-1)!.x ? [] : cutoffStations(grid, x).flatMap(s => s.actions));
}
