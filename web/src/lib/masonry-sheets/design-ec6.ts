/** A masonry wall by EN 1996-1-1 and EN 1998-1: the ties and bars the person adopted and, for the rest, the lightest that verify. */
import { ec6Strengths, ec6Wall, type Ec6Tie, type Ec6Wall } from '../engine/design/masonry/ec6';
import type { MasonryDesign, WallLoads } from './design';
import { BARS, DEPTHS, first, passes, verdict } from './propose';
import { kindUnder, type MasonryAdopted, type MasonrySheetData } from './types';
import { longestPanel, type MasonryWall } from './walls';

const LAYERS = [[1, 6, 0.4], [1, 6, 0.2], [2, 6, 0.4], [2, 6, 0.2], [2, 8, 0.4], [2, 8, 0.2], [2, 10, 0.2], [2, 12, 0.2]] as const;
const ENDS = [[2, 12], [2, 14], [2, 16], [4, 12], [2, 20], [4, 16], [4, 20], [6, 20], [8, 20], [8, 25]] as const;
const MIDDLE = [[8, 0.6], [10, 0.6], [8, 0.4], [12, 0.6], [10, 0.4], [12, 0.4], [16, 0.6], [16, 0.4]] as const;

export function designEc6(w: MasonryWall, loads: WallLoads, o: MasonrySheetData): MasonryDesign {
  const a: MasonryAdopted = o.walls[w.key] ?? {}, kind = kindUnder('ec6', o.kind) === 'reinforced' ? 'reinforced' : 'confined', table = ec6Strengths(o.euUnit, o.group, o.fb, o.fj);
  const seismic = loads.quakes.length > 0 || loads.combos.some((c) => c.seismic), step = seismic ? 0.15 : 0.3, end = (w.L - w.axis) / 2;
  const wall = (x: { column?: Ec6Tie; beam?: Ec6Tie; vertical?: Ec6Wall['vertical']; horizontal?: Ec6Wall['horizontal'] }): Ec6Wall => ({
    kind, unit: o.euUnit, group: o.group, fb: o.fb, mortar: o.fj, fk: o.fm ?? table.fk, fvk0: o.vm ?? table.fvk0, fxk1: table.fxk1, gammaM: o.gammaM, fck: o.fc, fyk: o.fy,
    L: w.L, t: w.t, h: w.h, loads: loads.combos, seismic,
    ...(x.column && w.columns.length >= 2 ? { columns: { at: w.columns.map((c) => c.s + end), lm: longestPanel(w), tie: x.column } } : {}),
    ...(x.beam ? { beam: x.beam } : {}), ...(x.vertical ? { vertical: x.vertical } : {}), ...(x.horizontal ? { horizontal: x.horizontal } : {}),
  });
  const rows = (x: Parameters<typeof wall>[0]) => ec6Wall(wall(x)).rows;
  const own = { column: !!a.column, beam: !!a.beam, horizontal: !!a.horizontal, vertical: !!a.vertical }, demand = Math.max(0, ...loads.combos.map((c) => Math.abs(c.v)));
  const done = (x: Parameters<typeof wall>[0], parts: Partial<MasonryDesign>): MasonryDesign => {
    const r = ec6Wall(wall(x));
    return { wall: w, ...verdict(r.rows), own, ...parts, shear: { demand, strength: r.shear }, axial: r.axial / (w.L * w.t) / 1000 };
  };
  if (kind === 'reinforced') {
    const trial = { bars: 2, barDia: 12, s: 0.2 }, at = (l: readonly [number, number, number]) => ({ bars: l[0], barDia: l[1], s: l[2] });
    let vertical = a.vertical;
    if (!vertical) {
      const [endBars, endDia] = first(ENDS, ([n, d]) => passes(rows({ vertical: { endBars: n, endDia: d, dia: 10, s: 0.6 }, horizontal: trial }), /flexure|tension|endBars/)).value;
      const [dia, s] = first(MIDDLE, ([d, sp]) => passes(rows({ vertical: { endBars, endDia, dia: d, s: sp }, horizontal: trial }), /rhoV|spacingV/)).value;
      vertical = { endBars, endDia, dia, s };
    }
    const horizontal = a.horizontal ?? at(first(LAYERS, (l) => passes(rows({ vertical, horizontal: at(l) }), /\.shear$|rhoH|spacingH/)).value);
    return done({ vertical, horizontal }, { vertical, horizontal, ends: true });
  }
  const modelled = w.columns.length >= 2 ? { b: Math.max(w.t, Math.min(...w.columns.map((c) => c.b))), h: Math.min(...w.columns.map((c) => c.h)) } : null;
  const tie = (b: number, h: number, [bars, barDia]: readonly [number, number], set: MasonryAdopted['column'] | MasonryAdopted['beam']): Ec6Tie => ({ b, h, bars, barDia, tieDia: 6, s: step, ...(set as Partial<Ec6Tie> | undefined) });
  let column: Ec6Tie | undefined, deeper = false;
  if (modelled) {
    const depths = [modelled.h, ...DEPTHS.filter((d) => d > modelled.h + 1e-6)];
    const h = first(depths, (d) => passes(rows({ column: tie(modelled.b, d, BARS[BARS.length - 1]!, a.column) }), /columnSection|flexure|\.shear$/));
    const depth = h.found ? h.value : modelled.h;
    deeper = !a.column?.h && depth > modelled.h + 1e-6;
    column = tie(modelled.b, depth, first(BARS, (b) => passes(rows({ column: tie(modelled.b, depth, b, a.column) }), /columnSteel|flexure|tension/)).value, a.column);
  }
  const bb = Math.max(w.beam?.b ?? 0, w.t), bh = Math.max(w.beam?.h ?? 0.2, 0.15);
  const beam = tie(bb, bh, first(BARS, (b) => passes(rows({ beam: tie(bb, bh, b, a.beam) }), /beamSteel/)).value, a.beam);
  return done({ ...(column ? { column } : {}), beam }, {
    ...(deeper ? { deeper } : {}), beam: { b: beam.b, d: beam.h, bars: beam.bars, barDia: beam.barDia, tieDia: beam.tieDia, s: beam.s },
    ...(column ? { column: { b: column.b, d: column.h, bars: column.bars, barDia: column.barDia, tieDia: column.tieDia, s: column.s, sNormal: column.s } } : {}),
  });
}
