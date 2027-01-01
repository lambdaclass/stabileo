import type { BuildingSpec } from '../../pro/ai-building/spec';
import { bayWeight, columnFloorLoad, rcBeam, rcColumn, rcSlab, rcSlabPanel, type StatedLoads } from './predimension';
import { DEFAULT_CODE, framedPanel } from './rc-sizing';
import { param, RULES, type KnowledgeCode } from './rules';

/** Moderate seismicity and up, by the place's own code or INPRES-CIRSOC 103's zones 2 to 4: where the books' seismic minimums apply. */
export const isSeismic = (s: Pick<BuildingSpec, 'seismicZone' | 'seismicDesign'>, code: KnowledgeCode = DEFAULT_CODE) => !!s.seismicDesign || (s.seismicZone ?? 0) >= param(RULES.rcBeamSeismic, 'seismicZoneFrom', code);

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
 * One size per kind, as the grid spec holds them. `ownLoads`: the columns for the loads the building states
 * where they are past the rule's average floor; without it they are sized for that average whatever it states.
 */
export function predimensionBuilding(s: Pick<BuildingSpec, 'axesX' | 'axesY' | 'levels' | 'seismicZone' | 'seismicDesign'> & StatedLoads, code: KnowledgeCode = DEFAULT_CODE, o: { ownLoads?: boolean } = {}): BuildingSizes {
  const gx = gaps(s.axesX), gy = gaps(s.axesY);
  const longest = Math.max(...gx, ...gy, 1);
  const continuous = gx.length > 1 || gy.length > 1;
  const seismic = isSeismic(s, code);
  const beam = rcBeam({ spanM: longest, continuous, seismic, code });
  // Every bay rests on its four beams (the grid spec refuses a slab edge without one); each side is continuous where a bay lies past it.
  let slab = rcSlab(1, 1, true, false, code);
  gx.forEach((x, i) => gy.forEach((y, j) => {
    const continuous = { x0: i > 0, x1: i < gx.length - 1, y0: j > 0, y1: j < gy.length - 1 };
    const t = rcSlabPanel({ ...framedPanel(x, y, false), continuous }, code);
    if (t.value > slab.value) slab = t;
  }));
  const trib = (g: number[], i: number) => ((g[i - 1] ?? 0) + (g[i] ?? 0)) / 2;
  let area = 0, bay: [number, number] = [0, 0];
  for (let i = 0; i < s.axesX.length; i++) for (let j = 0; j < s.axesY.length; j++) {
    const x = trib(gx, i), y = trib(gy, j);
    if (x * y > area) { area = x * y; bay = [x, y]; }
  }
  const storeys = Math.max(1, s.levels.length - 1);
  const tallest = Math.max(...s.levels.slice(1).map((l, k) => l.z - s.levels[k]!.z), 0);
  const own = o.ownLoads ? { floorLoadKnM2: columnFloorLoad(param(RULES.rcColumnArea, 'floorLoadKnM2', code), s, bayWeight(bay, slab.value, beam.value, code), code) } : {};
  const column = rcColumn(area, storeys, { ...own, clearHeightM: Math.max(0, tallest - beam.value.h), position: s.axesX.length > 1 && s.axesY.length > 1 ? 'corner' : 'edge', seismic, code });
  return {
    column: { b: column.value, h: column.value }, beam: beam.value, slabThickness: slab.value,
    rules: [...new Set([...beam.rules, ...slab.rules, ...column.rules])],
    outside: [...new Set([...beam.outside, ...slab.outside, ...column.outside])],
  };
}
