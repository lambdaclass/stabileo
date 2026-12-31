import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import { computeWindPressures, flatRoofCp, freeRoofCnByDistance, G_RIGID, velocityPressure } from '../../codes/cirsoc102/wind';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];

export interface TreeRoof {
  width: number;
  depth: number;
  height: number;
  /** Beam grid spacing in x and y. */
  grid: [number, number];
  /** Trunk feet, the height where each trunk branches, and the branches' reach in x and y at the roof. */
  trees: Array<[number, number]>;
  fork: number;
  reach: [number, number];
  /** A closed building, whose glazed facades hand half their wind to the roof edge, or an open roof. */
  enclosed: boolean;
  dead: number;
  profiles: { column: string; bracing: string; beam: string; purlin: string };
}

const range = (to: number, step: number) => Array.from({ length: Math.round(to / step) + 1 }, (_, k) => +(k * step).toFixed(6));

/**
 * A flat roof of steel beams on tree columns: each trunk fixed at its foot and splitting at `fork`
 * into four branches that reach the beam grid. Roof dead load, the CIRSOC 101-2025 light-roof live
 * load, and CIRSOC 102-2025 wind: on a closed building the flat-roof coefficients with both internal
 * pressures and half the facade's wind at the roof edge; on an open roof the net coefficients of
 * Figura 2.4-7, cases A and B, both directions.
 */
export function treeRoof(t: TreeRoof) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const xs = range(t.width, t.grid[0]), ys = range(t.depth, t.grid[1]), z = t.height;
    for (const y of ys) b.run(xs.map((x): P => [x, y, z]), 'beam');
    for (const x of xs) b.run(ys.map((y): P => [x, y, z]), 'purlin');
    for (const [x, y] of t.trees) {
      b.support([x, y, 0], 'fixed');
      b.member([x, y, 0], [x, y, t.fork], 'column');
      for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.member([x, y, t.fork], [x + sx! * t.reach[0], y + sy! * t.reach[1], z], 'bracing');
    }
    const cell = t.grid[0] * t.grid[1];
    const lr = roofLiveLoad({ weight: 'light', atM2: cell, slopePercent: 0 }).lr;
    const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', meanRoofHeight: z, rigid: true, roofSlopeDeg: 0 } as const;
    const area = (x: number, y: number) => cell * (x === 0 || x === t.width ? 0.5 : 1) * (y === 0 || y === t.depth ? 0.5 : 1);
    const winds: Array<{ id: number; up: (x: number, y: number) => number; side?: (x: number, y: number) => [number, number] }> = [];
    const label = (s: string) => `${o.names.wind ?? 'W'} ${s}`;
    if (t.enclosed) {
      for (const [axis, sign] of [['x', 1], ['x', -1], ['y', 1]] as const) {
        const res = computeWindPressures({ ...site, enclosure: 'enclosed', L: axis === 'x' ? t.width : t.depth, B: axis === 'x' ? t.depth : t.width });
        const q = res.qhNm2 / 1000, gcpi = res.factors.gcpi.value * q, plan = axis === 'x' ? t.width : t.depth;
        const wall = (s: string) => { const rows = res.pressures.filter((r) => r.surface === s && r.gcpiSign === sign); return (rows.find((r) => r.zM >= z / 2) ?? rows[rows.length - 1]!).pNm2 / 1000; };
        const far = axis === 'x' ? t.width : t.depth;
        winds.push({
          id: b.loadCase('W', label(`${axis.toUpperCase()}${sign < 0 ? ' (−GCpi)' : ''}`)),
          up: (x, y) => -(q * res.factors.G.value * flatRoofCp(z / plan, axis === 'x' ? x : y, z).cp[0] - sign * gcpi),
          side: (x, y) => {
            const at = axis === 'x' ? x : y, push = at === 0 ? wall('windwardWall') : at === far ? -wall('leewardWall') : 0;
            const trib = ((axis === 'x' ? t.grid[1] : t.grid[0]) * ((axis === 'x' ? (y === 0 || y === t.depth) : (x === 0 || x === t.width)) ? 0.5 : 1)) * (z / 2);
            return axis === 'x' ? [push * trib, 0] : [0, push * trib];
          },
        });
      }
    } else {
      const qh = velocityPressure(z, { ...site, enclosure: 'open', L: t.width, B: t.depth }) / 1000;
      for (const axis of ['x', 'y'] as const) for (const c of ['A', 'B'] as const) {
        winds.push({ id: b.loadCase('W', label(`${axis.toUpperCase()} ${c}`)), up: (x, y) => -qh * G_RIGID * freeRoofCnByDistance(axis === 'x' ? x : y, z, c, false).cn });
      }
    }
    for (const x of xs) for (const y of ys) {
      const A = area(x, y), p: P = [x, y, z];
      b.nodal(p, D, { z: -t.dead * A });
      b.nodal(p, Lr, { z: -lr * A });
      for (const w of winds) {
        const [fx, fy] = w.side?.(x, y) ?? [0, 0];
        b.nodal(p, w.id, { x: fx, y: fy, z: w.up(x, y) * A });
      }
    }
    return [{ fragment: b.fragment(t.profiles), at: [translation([0, 0, 0])] }];
  };
}

export const TREE_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-tree-market': treeRoof({
    width: 36, depth: 24, height: 8, grid: [1.5, 1.5], fork: 5, reach: [4.5, 3], trees: [[9, 6], [27, 6], [9, 18], [27, 18]], enclosed: false, dead: 0.4,
    profiles: { column: 'CHS 406.4x12.7', bracing: 'CHS 219.1x7.95', beam: 'IPE 300', purlin: 'IPE 200' },
  }),
  'pro-tree-terminal': treeRoof({
    width: 72, depth: 48, height: 16, grid: [3, 3], fork: 10, reach: [6, 6], trees: [[12, 12], [36, 12], [60, 12], [12, 36], [36, 36], [60, 36]], enclosed: true, dead: 0.6,
    profiles: { column: 'CHS 914.4x19.05', bracing: 'CHS 508x15.87', beam: 'HEB 600', purlin: 'IPE 450' },
  }),
};
