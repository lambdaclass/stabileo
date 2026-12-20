import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import { computeWindPressures, flatRoofCp, freeRoofCnByDistance, G_RIGID, velocityPressure } from '../../codes/cirsoc102/wind';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];

export interface SpaceGrid {
  nx: number;
  ny: number;
  module: number;
  depth: number;
  height: number;
  columns: Array<[number, number]>;
  enclosed: boolean;
  door?: boolean;
  profiles: { top: string; bottom: string; diagonal: string; column: string };
}

/** Columns every `step` modules along the edges `sides` of an nx × ny top grid. */
export function edgeColumns(nx: number, ny: number, step: number, sides: Array<'x0' | 'x1' | 'y0' | 'y1'>): Array<[number, number]> {
  const out = new Map<string, [number, number]>();
  const add = (i: number, j: number) => out.set(`${i},${j}`, [i, j]);
  for (let i = 0; i <= nx; i += step) { if (sides.includes('y0')) add(i, 0); if (sides.includes('y1')) add(i, ny); }
  for (let j = 0; j <= ny; j += step) { if (sides.includes('x0')) add(0, j); if (sides.includes('x1')) add(nx, j); }
  return [...out.values()];
}

/**
 * A square-on-square offset space grid: the top grid at `height`, the bottom one `depth` below under
 * the centres of its squares, each bottom node tied to the four top nodes around it, all pin-ended,
 * on fixed columns under the top nodes given. Deck and roof live load on the top nodes; wind on a
 * closed building's flat roof, or the net pressures of an open flat canopy.
 */
export function spaceGrid(g: SpaceGrid) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const a = g.module, z = g.height, zb = g.height - g.depth, W = g.nx * a, Lw = g.ny * a;
    const top = (i: number, j: number): P => [i * a, j * a, z];
    const bot = (i: number, j: number): P => [(i + 0.5) * a, (j + 0.5) * a, zb];
    for (let i = 0; i <= g.nx; i++) for (let j = 0; j <= g.ny; j++) {
      if (i) b.member(top(i - 1, j), top(i, j), 'chord', true);
      if (j) b.member(top(i, j - 1), top(i, j), 'chord', true);
    }
    for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.ny; j++) {
      if (i) b.member(bot(i - 1, j), bot(i, j), 'post', true);
      if (j) b.member(bot(i, j - 1), bot(i, j), 'post', true);
      for (const [p, q] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const) b.member(bot(i, j), top(p, q), 'diagonal', true);
    }
    const columns = new Map(g.columns.map(([i, j]) => { const t = top(i, j); b.support([t[0], t[1], 0], 'fixed'); return [`${i},${j}`, b.member([t[0], t[1], 0], t, 'column')]; }));

    const area = (i: number, j: number) => a * a * (i === 0 || i === g.nx ? 0.5 : 1) * (j === 0 || j === g.ny ? 0.5 : 1);
    const lr = roofLiveLoad({ weight: 'light', atM2: a * a, slopePercent: 0 }).lr;
    const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', meanRoofHeight: z, rigid: true, roofSlopeDeg: 0 } as const;
    const winds: Array<{ id: number; up: (i: number, j: number) => number }> = [];
    const name = (s: string) => `${o.names.wind ?? 'W'} ${s}`;
    if (g.enclosed) {
      for (const [axis, sign] of [['x', 1], ['x', -1], ['y', 1]] as const) {
        const res = computeWindPressures({ ...site, enclosure: 'enclosed', L: axis === 'x' ? W : Lw, B: axis === 'x' ? Lw : W });
        const plan = axis === 'x' ? W : Lw, q = res.qhNm2 / 1000, gcpi = res.factors.gcpi.value * q;
        const id = b.loadCase('W', name(`${axis}${sign < 0 ? ' (−GCpi)' : ''}`));
        const wall = (surface: string) => { const rows = res.pressures.filter((x) => x.surface === surface && x.gcpiSign === sign); const at = rows.find((x) => x.zM >= z / 2) ?? rows[rows.length - 1]!; return at.pNm2 / 1000; };
        const along = axis === 'x' ? 1 : 0;
        for (const [key, el] of columns) {
          const [i, j] = key.split(',').map(Number) as [number, number];
          const k = along ? i : j, n = along ? g.nx : g.ny;
          if (k !== 0 && k !== n) continue;
          const mates = g.columns.filter(([p, q]) => (along ? p : q) === k).map(([p, q]) => (along ? q : p)).sort((u, v) => u - v);
          const m = mates.indexOf(along ? j : i);
          const trib = (((mates[m + 1] ?? mates[m]!) - (mates[m - 1] ?? mates[m]!)) / 2) * a;
          const q = (k === 0 ? wall('windwardWall') : -wall('leewardWall')) * trib;
          b.line(el, id, along ? { x: q } : { y: q });
        }
        if (g.door) {
          const pull = axis === 'y' ? wall('windwardWall') : -Math.abs(wall('sideWall'));
          for (let i = 0; i <= g.nx; i++) b.nodal(top(i, 0), id, { y: pull * (z / 2) * a * (i === 0 || i === g.nx ? 0.5 : 1) });
        }
        winds.push({ id, up: (i, j) => -(q * res.factors.G.value * flatRoofCp(z / plan, (axis === 'x' ? i : j) * a, z).cp[0] - sign * gcpi) });
      }
    } else {
      const qh = velocityPressure(z, { ...site, enclosure: 'open', L: W, B: Lw }) / 1000;
      for (const axis of ['x', 'y'] as const) for (const c of ['A', 'B'] as const) {
        winds.push({ id: b.loadCase('W', name(`${axis} ${c}`)), up: (i, j) => -qh * G_RIGID * freeRoofCnByDistance((axis === 'x' ? i : j) * a, z, c, false).cn });
      }
    }
    for (let i = 0; i <= g.nx; i++) for (let j = 0; j <= g.ny; j++) {
      const t = top(i, j), A = area(i, j);
      b.nodal(t, D, { z: -0.3 * A });
      b.nodal(t, Lr, { z: -lr * A });
      for (const w of winds) b.nodal(t, w.id, { z: w.up(i, j) * A });
    }
    return [{ fragment: b.fragment({ chord: g.profiles.top, post: g.profiles.bottom, diagonal: g.profiles.diagonal, column: g.profiles.column }), at: [translation([0, 0, 0])] }];
  };
}
