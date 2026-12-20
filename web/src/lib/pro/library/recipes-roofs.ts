import { edgeColumns, spaceGrid } from './space-grids';
import type { RecipeModel, RecipeOptions } from './recipes';

const TUBES = { top: 'CHS 101.6x4', bottom: 'CHS 88.9x4', diagonal: 'CHS 76.2x3.2', column: 'HEB 300' };

export const ROOF_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-space-grid-square': spaceGrid({ nx: 12, ny: 12, module: 3, depth: 2.2, height: 9, columns: edgeColumns(12, 12, 2, ['x0', 'x1', 'y0', 'y1']), enclosed: true, profiles: TUBES }),
  'pro-space-grid-four-columns': spaceGrid({ nx: 12, ny: 12, module: 3, depth: 2.2, height: 8, columns: [[3, 3], [9, 3], [3, 9], [9, 9]], enclosed: false, profiles: { ...TUBES, column: 'CHS 406.4x12.7' } }),
  'pro-space-grid-cantilever': spaceGrid({
    nx: 12, ny: 10, module: 3, depth: 2.2, height: 7, enclosed: false, profiles: { ...TUBES, column: 'CHS 323.8x11.1' },
    columns: [...edgeColumns(12, 10, 2, ['y1']), [0, 3], [3, 3], [6, 3], [9, 3], [12, 3]],
  }),
  'pro-space-grid-hangar': spaceGrid({ nx: 16, ny: 12, module: 3, depth: 3, height: 14, columns: edgeColumns(16, 12, 2, ['x0', 'x1', 'y1']), enclosed: true, door: true, profiles: { top: 'CHS 127x6.35', bottom: 'CHS 127x4.75', diagonal: 'CHS 101.6x4', column: 'HEB 400' } }),
};
