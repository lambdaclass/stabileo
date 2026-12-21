import { edgeColumns, spaceGrid, triangleEdgeColumns } from './space-grids';
import { barrelVault, sphericalGrid } from './vaults';
import { latticeSurface } from './lattice-surfaces';
import { geodesicDome } from './geodesic';

/** A spherical cap of span `d` and rise `f` springing at `base`, from a crown ring of radius `crown` down to the base. */
function dome(d: number, f: number, base: number, crown: number) {
  const R = (d * d / 4 + f * f) / (2 * f), zc = base + f - R;
  return (i: number, j: number): [number, number, number] => {
    const t = (2 * Math.PI * i) / 24, r = crown + ((d / 2 - crown) * j) / 8;
    return [r * Math.cos(t), r * Math.sin(t), zc + Math.sqrt(R * R - r * r)];
  };
}
import type { RecipeModel, RecipeOptions } from './recipes';

const TUBES = { top: 'CHS 101.6x4', bottom: 'CHS 88.9x4', diagonal: 'CHS 76.2x3.2', column: 'HEB 300' };

export const ROOF_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-space-grid-square': spaceGrid({ pattern: 'square', nx: 12, ny: 12, module: 3, depth: 2.2, height: 9, columns: edgeColumns(12, 12, 2, ['x0', 'x1', 'y0', 'y1']), enclosed: true, profiles: TUBES }),
  'pro-space-grid-four-columns': spaceGrid({ pattern: 'square', nx: 12, ny: 12, module: 3, depth: 2.2, height: 8, columns: [[9, 9], [27, 9], [9, 27], [27, 27]], enclosed: false, profiles: { ...TUBES, column: 'CHS 406.4x12.7' } }),
  'pro-space-grid-cantilever': spaceGrid({
    pattern: 'square', nx: 12, ny: 10, module: 3, depth: 2.2, height: 7, enclosed: false, profiles: { ...TUBES, column: 'CHS 323.8x11.1' },
    columns: [...edgeColumns(12, 10, 2, ['y1']), ...[0, 3, 6, 9, 12].map((i): [number, number] => [i * 3, 9])],
  }),
  'pro-space-grid-hangar': spaceGrid({ pattern: 'square', nx: 16, ny: 12, module: 3, depth: 3, height: 14, columns: edgeColumns(16, 12, 2, ['x0', 'x1', 'y1']), enclosed: true, door: true, profiles: { top: 'CHS 127x6.35', bottom: 'CHS 127x4.75', diagonal: 'CHS 101.6x4', column: 'HEB 400' } }),
  'pro-space-grid-triangle': spaceGrid({ pattern: 'triangle', nx: 12, ny: 12, module: 3, depth: 2.2, height: 9, columns: triangleEdgeColumns(12, 12), enclosed: true, profiles: TUBES }),
  'pro-arena-space-grid': spaceGrid({
    pattern: 'square', nx: 24, ny: 16, module: 4, depth: 4, height: 16, columns: edgeColumns(24, 16, 2, ['x0', 'x1', 'y0', 'y1'], 4), enclosed: true,
    bracedBays: [[[0, 0], [8, 0]], [[88, 0], [96, 0]], [[0, 64], [8, 64]], [[88, 64], [96, 64]], [[0, 0], [0, 8]], [[0, 56], [0, 64]], [[96, 0], [96, 8]], [[96, 56], [96, 64]]],
    profiles: { top: 'CHS 168.3x7.1', bottom: 'CHS 168.3x6.35', diagonal: 'CHS 127x4.75', column: 'CHS 406.4x12.7', bracing: 'CHS 219.1x7.95' },
  }),
  'pro-space-grid-hexagon': spaceGrid({ pattern: 'hexagon', nx: 7, ny: 9, module: 2.5, depth: 2, height: 7, columns: [], enclosed: false, profiles: { ...TUBES, column: 'CHS 219.1x7.95' } }),
  'pro-barrel-vault-double': barrelVault({ span: 30, rise: 7.5, length: 42, springing: 4, nx: 14, ny: 14, layers: 2, depth: 1.5, profiles: { chord: 'CHS 101.6x4', post: 'CHS 88.9x4', diagonal: 'CHS 76.2x3.2' } }),
  'pro-barrel-vault-tied': barrelVault({ span: 24, rise: 4.8, length: 30, springing: 3.5, nx: 16, ny: 10, layers: 1, depth: 0, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 101.6x4', bracing: 'CHS 76.2x3.2', post: 'CHS 76.2x4.76' } }),
  'pro-lattice-hypar': latticeSurface({
    nu: 12, nv: 12, at: (i, j) => { const x = i * 2.5, y = j * 2.5; return [x, y, 8 + 4 * (((x - 15) / 15) ** 2 - ((y - 15) / 15) ** 2)]; },
    held: (i, j) => i === 0 || j === 0 || i === 12 || j === 12, dead: 0.3, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 76.2x3.2' },
  }),
  'pro-lattice-wave': latticeSurface({
    nu: 16, nv: 10, at: (i, j) => { const x = i * 2.5, y = j * 2.4; return [x, y, 7 + 1.5 * Math.sin((2 * Math.PI * x) / 20) * (0.5 + 0.5 * Math.sin((Math.PI * y) / 24))]; },
    held: (_, j) => j === 0 || j === 10, dead: 0.3, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 76.2x3.2' },
  }),
  'pro-lattice-conoid': latticeSurface({
    nu: 12, nv: 10, at: (i, j) => { const x = i * 2, y = j * 2; return [x, y, 5 + (y / 20) * 4 * (1 - (x / 12 - 1) ** 2)]; },
    held: (i, j) => i === 0 || i === 12 || j === 0, dead: 0.3, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 76.2x3.2' },
  }),
  'pro-lattice-torus': latticeSurface({
    nu: 32, nv: 6, closed: true, at: (i, j) => { const t = (2 * Math.PI * i) / 32, r = 4 + (10 * j) / 6; return [r * Math.cos(t), r * Math.sin(t), 5 + 2 * Math.sin((Math.PI * (r - 4)) / 10)]; },
    held: (_, j) => j === 0 || j === 6, dead: 0.3, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 76.2x3.2' },
  }),
  'pro-lattice-groin': latticeSurface({
    nu: 12, nv: 12, at: (i, j) => { const x = i * 1.5, y = j * 1.5, R = 9.75, zc = 0.25; return [x, y, Math.max(zc + Math.sqrt(R * R - (y - 9) ** 2), zc + Math.sqrt(R * R - (x - 9) ** 2))]; },
    held: (i, j) => (i === 0 || i === 12) && (j === 0 || j === 12), dead: 0.3, profiles: { chord: 'CHS 219.1x7.95', purlin: 'CHS 219.1x7.95', bracing: 'CHS 88.9x4' },
  }),
  'pro-hyperboloid-pavilion': latticeSurface({
    nu: 24, nv: 7, closed: true, surfaceLoads: false, ringLoad: { j: 7, area: Math.PI * 6.1 ** 2, dead: 0.3 }, dead: 0,
    at: (i, j) => { const z = (14 * j) / 7, r = 5 * Math.sqrt(1 + ((z - 9) / 7.2) ** 2), t = (2 * Math.PI * i) / 24 + (j * Math.PI) / 24; return [r * Math.cos(t), r * Math.sin(t), z]; },
    held: (_, j) => j === 0, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 88.9x4' },
  }),
  'pro-gridshell-ties': latticeSurface({
    nu: 15, nv: 10, diagonals: 'crossed', dead: 0.3,
    at: (i, j) => { const x = i * 2, y = j * 2; return [x, y, 5 + 5 * (1 - (x / 15 - 1) ** 2) * (1 - (y / 10 - 1) ** 2)]; },
    held: (i, j) => i === 0 || j === 0 || i === 15 || j === 10, profiles: { chord: 'CHS 127x6.35', purlin: 'CHS 127x6.35', bracing: 'CHS 63.5x2.5' },
  }),
  'pro-gridshell-courtyard': latticeSurface({
    nu: 12, nv: 12, diagonals: 'same', dead: 0.6,
    at: (i, j) => { const x = i * 2, y = j * 2; return [x, y, 12 + 3 * (1 - (x / 12 - 1) ** 2) * (1 - (y / 12 - 1) ** 2)]; },
    held: (i, j) => i === 0 || j === 0 || i === 12 || j === 12, profiles: { chord: 'CHS 127x4.75', purlin: 'CHS 127x4.75', bracing: 'CHS 88.9x4' },
  }),
  'pro-gridshell-wave': latticeSurface({
    nu: 15, nv: 10, dead: 0.3,
    at: (i, j) => { const x = i * 2, y = j * 2; return [x, y, 4 + 6 * Math.sin((Math.PI * x) / 60) * (1 - 0.3 * Math.cos((2 * Math.PI * y) / 20))]; },
    held: (i, j) => i === 0 || j === 0 || j === 10, profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 76.2x3.2' },
  }),
  'pro-dome-schwedler': latticeSurface({
    nu: 24, nv: 8, closed: true, dead: 0.3, at: dome(40, 8, 6, 2), held: (_, j) => j === 8,
    profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 88.9x4' },
  }),
  'pro-dome-lamella': latticeSurface({
    nu: 24, nv: 8, closed: true, dead: 0.3, meridians: false, diagonals: 'crossed', at: dome(40, 8, 6, 2), held: (_, j) => j === 8,
    profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 168.3x6.35', bracing: 'CHS 127x6.35' },
  }),
  'pro-dome-ribbed': latticeSurface({
    nu: 24, nv: 8, closed: true, dead: 0.3, diagonals: 'none', at: dome(40, 8, 6, 3), held: (_, j) => j === 8,
    profiles: { chord: 'CHS 168.3x6.35', purlin: 'CHS 273x11.1', bracing: 'CHS 88.9x4' },
  }),
  'pro-umbrellas-steel': latticeSurface({
    nu: 16, nv: 8, dead: 0.3, diagonals: 'crossed', columns: [[4, 4], [12, 4]], held: () => false,
    at: (i, j) => { const x = i * 1.5, y = j * 1.5, u = Math.abs(x - (x <= 12 ? 6 : 18)), v = Math.abs(y - 6); return [x, y, 5 + 0.25 * Math.max(u, v)]; },
    profiles: { chord: 'CHS 127x6.35', purlin: 'CHS 127x6.35', bracing: 'CHS 76.2x3.2', column: 'CHS 406.4x12.7' },
  }),
  'pro-dome-geodesic': geodesicDome(15, 6, 0, 0.3, 'CHS 101.6x4'),
  'pro-dome-double-layer': sphericalGrid(36, 12, 6, 8, 1.8, { chord: 'CHS 101.6x4', post: 'CHS 88.9x4', diagonal: 'CHS 76.2x3.2' }),
};
