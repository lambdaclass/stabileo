import type { BuildingSpec } from '../../pro/ai-building/spec';
import { rcBeam, rcColumn, rcSlab } from './predimension';
import { param, RULES } from './rules';

/** Moderate seismicity and up (INPRES-CIRSOC 103 zones 2 to 4): where the books' seismic minimums apply. */
export const isSeismic = (zone: number | undefined) => (zone ?? 0) >= param(RULES.rcBeamSeismic, 'seismicZoneFrom');

export interface BuildingSizes {
  column: { b: number; h: number };
  beam: { b: number; h: number };
  slabThickness: number;
  rules: string[];
  outside: string[];
}

const gaps = (axes: readonly number[]) => axes.slice(1).map((a, i) => a - axes[i]!);

/**
 * Sizes for a building on a grid from its own geometry: beams from the longest span between axes,
 * slabs from the largest panel, columns from the largest tributary area and the storeys above the
 * foundation, and at least the side a corner column needs at the tallest storey not to be slender.
 * One size per kind, as the grid spec holds them.
 */
export function predimensionBuilding(s: Pick<BuildingSpec, 'axesX' | 'axesY' | 'levels' | 'seismicZone'>): BuildingSizes {
  const gx = gaps(s.axesX), gy = gaps(s.axesY);
  const longest = Math.max(...gx, ...gy, 1);
  const continuous = gx.length > 1 || gy.length > 1;
  const seismic = isSeismic(s.seismicZone);
  const beam = rcBeam({ spanM: longest, continuous, seismic });
  let slab = rcSlab(1, 1);
  for (const x of gx) for (const y of gy) {
    const t = rcSlab(Math.min(x, y), Math.max(x, y), continuous);
    if (t.value > slab.value) slab = t;
  }
  const trib = (g: number[], i: number) => ((g[i - 1] ?? 0) + (g[i] ?? 0)) / 2;
  let area = 0;
  for (let i = 0; i < s.axesX.length; i++) for (let j = 0; j < s.axesY.length; j++) area = Math.max(area, trib(gx, i) * trib(gy, j));
  const storeys = Math.max(1, s.levels.length - 1);
  const tallest = Math.max(...s.levels.slice(1).map((l, k) => l.z - s.levels[k]!.z), 0);
  const column = rcColumn(area, storeys, { clearHeightM: Math.max(0, tallest - beam.value.h), position: s.axesX.length > 1 && s.axesY.length > 1 ? 'corner' : 'edge', seismic });
  return {
    column: { b: column.value, h: column.value }, beam: beam.value, slabThickness: slab.value,
    rules: [...new Set([...beam.rules, ...slab.rules, ...column.rules])],
    outside: [...new Set([...beam.outside, ...slab.outside, ...column.outside])],
  };
}
