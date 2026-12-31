/** A reinforced masonry wall by TMS 402: the bars the person adopted and, for the rest, the lightest that verify. */
import { barArea } from '../engine/design/masonry/wall-section';
import { tms402Wall, type TmsWall } from '../engine/design/masonry/tms402';
import type { MasonryDesign, WallLoads } from './design';
import { first, passes, verdict } from './propose';
import type { MasonryAdopted, MasonrySheetData } from './types';
import type { MasonryWall } from './walls';

/** f'm the project starts from, MPa: 2000 psi of concrete masonry, 2500 psi of clay. */
export const TMS_FM = { concrete: 13.8, clay: 17.2 } as const;
/** US bars, No. 4 to No. 8. */
const DIAS = [12.7, 15.9, 19.1, 22.2, 25.4] as const;
const MODULE = 0.2, STEPS = [1.2, 1, 0.8, 0.6, 0.4, 0.2] as const;
const ENDS = DIAS.flatMap((d) => [1, 2, 3, 4].map((n) => [n, d] as const)).sort((a, b) => a[0] * a[1] ** 2 - b[0] * b[1] ** 2);
const VERTICALS = DIAS.flatMap((d) => STEPS.map((s) => [d, s] as const)).sort((a, b) => a[0] ** 2 / a[1] - b[0] ** 2 / b[1]);
const HORIZONTALS = ([1, 2] as const).flatMap((n) => DIAS.slice(0, 3).flatMap((d) => STEPS.map((s) => [n, d, s] as const))).sort((a, b) => (a[0] * a[1] ** 2) / a[2] - (b[0] * b[1] ** 2) / b[2]);

export function designTms402(w: MasonryWall, loads: WallLoads, o: MasonrySheetData): MasonryDesign {
  const a: MasonryAdopted = o.walls[w.key] ?? {};
  type Bars = Pick<TmsWall, 'vertical' | 'horizontal'>;
  const wall = (x: Bars): TmsWall => ({
    unit: o.usUnit, fm: o.fm ?? TMS_FM[o.usUnit], fy: o.fy, grout: o.grout, wallClass: o.wallClass, L: w.L, t: w.t, h: w.h, loads: loads.combos, service: Math.max(0, loads.dead.n + 0.75 * loads.live.n), ...x,
  });
  const rows = (x: Bars) => tms402Wall(wall(x)).rows;
  const trial = { bars: 2, barDia: 15.9, s: MODULE };
  let vertical = a.vertical;
  if (!vertical) {
    const [dia, s] = first(VERTICALS, ([d, sp]) => passes(rows({ vertical: { endBars: 1, endDia: d, dia: d, s: sp }, horizontal: trial }), /spacingV|minBar|rhoV|outOfPlane/)).value;
    const [endBars, endDia] = first(ENDS.filter(([n, d]) => n * barArea(d) >= barArea(dia) - 1), ([n, d]) => passes(rows({ vertical: { endBars: n, endDia: d, dia, s }, horizontal: trial }), /flexure|tension/)).value;
    vertical = { endBars, endDia, dia, s };
  }
  const at = (l: readonly [number, number, number]) => ({ bars: l[0], barDia: l[1], s: l[2] });
  const horizontal = a.horizontal ?? at(first(HORIZONTALS, (l) => passes(rows({ vertical: vertical!, horizontal: at(l) }), /\.shear$|shearCapacity|spacingH|minBar|rhoH|rhoTotal/)).value);
  const result = tms402Wall(wall({ vertical, horizontal })), v = Math.max(0, ...loads.combos.map((c) => Math.abs(c.v)));
  return {
    wall: w, ...verdict(result.rows), own: { column: false, beam: false, horizontal: !!a.horizontal, vertical: !!a.vertical }, horizontal, vertical, ends: true,
    shear: { demand: v, strength: result.shear }, axial: result.axial / (w.L * w.t) / 1000,
  };
}
