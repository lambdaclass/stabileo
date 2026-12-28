/** A masonry wall designed: its rows, with the ties and bars the person adopted and, for the rest, the lightest that verify. */
import type { CheckRow, DesignStatus } from '../design-contract';
import { worstStatus } from '../design-contract';
import { e070Wall, e070StoreyRows, E070_UNITS, type E070Result, type E070Tie, type E070Wall } from '../engine/design/masonry/e070';
import { confinedWallRows, masonryStrengths, reinforcedWallMn, type ConfinedWallInput, type ConfiningElement } from '../engine/design/masonry/confined-masonry';
import { longestPanel, type BaseForces, type MasonryWall } from './walls';
import type { MasonryAdopted, MasonrySheetData } from './types';

/** Forces the design reads: under gravity in service, in each earthquake case, and in each design combination. */
export interface WallLoads { dead: BaseForces; live: BaseForces; quakes: readonly BaseForces[]; combos: readonly (BaseForces & { name: string })[] }

export interface MasonryDesign {
  wall: MasonryWall;
  rows: CheckRow[]; status: DesignStatus; ratio: number | null; governing: CheckRow | null;
  /** The bars and ties it was checked with, and which the person set. */
  column?: { b: number; d: number; bars: number; barDia: number; tieDia: number; s: number; sNormal?: number };
  beam?: { b: number; d: number; bars: number; barDia: number; tieDia?: number; s?: number };
  horizontal?: { bars: number; barDia: number; s: number };
  vertical?: { endBars: number; endDia: number; dia: number; s: number };
  own: { column: boolean; beam: boolean; horizontal: boolean; vertical: boolean };
  /** The wall's modelled tie column is too small, and a deeper one is proposed. */
  deeper?: boolean;
  shear: { demand: number; strength: number }; axial: number;
  e070?: E070Result;
}

const BARS: readonly (readonly [number, number])[] = [[4, 8], [4, 10], [4, 12], [6, 12], [4, 16], [6, 16], [8, 16], [6, 20], [8, 20]];
const DEPTHS = [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6] as const;
const TIES: readonly (readonly [number, number])[] = [[6, 0.1], [6, 0.075], [6, 0.05], [8, 0.1], [8, 0.075], [8, 0.05], [10, 0.075], [10, 0.05]];
const LAYERS: readonly (readonly [number, number, number])[] = [[1, 6, 0.2], [2, 6, 0.2], [2, 6, 0.15], [2, 8, 0.2], [2, 8, 0.15], [2, 10, 0.2], [2, 10, 0.15], [2, 12, 0.2], [2, 12, 0.15], [2, 12, 0.1]];
const ENDS: readonly (readonly [number, number])[] = [[2, 10], [2, 12], [2, 16], [4, 12], [4, 16], [4, 20], [6, 20], [8, 20], [8, 25]];

const passes = (rows: readonly CheckRow[], keys: RegExp) => rows.filter((r) => keys.test(r.titleKey ?? '')).every((r) => r.ratio !== null && r.ratio <= 1 + 1e-9);
/** The first candidate that passes, or the last with none that does. */
function first<T>(candidates: readonly T[], ok: (c: T) => boolean): { value: T; found: boolean } {
  const hit = candidates.find(ok);
  return hit === undefined ? { value: candidates[candidates.length - 1]!, found: false } : { value: hit, found: true };
}

export function governingRow(rows: readonly CheckRow[]): CheckRow | null {
  return rows.reduce<CheckRow | null>((a, r) => (r.ratio !== null && (a === null || r.ratio > (a.ratio ?? -1)) ? r : a), null);
}
function verdict(rows: CheckRow[]): Pick<MasonryDesign, 'rows' | 'status' | 'ratio' | 'governing'> {
  const governing = governingRow(rows);
  return { rows, status: rows.length ? worstStatus(rows.map((r) => r.status)) : 'notVerified', governing, ratio: governing?.ratio ?? null };
}

const panels = (w: MasonryWall) => w.columns.map((c, i, all) => ((all[i + 1]?.s ?? c.s) - (all[i - 1]?.s ?? c.s)) / 2 / w.axis);
/** The least and the largest gravity on the end tie columns and on the inner ones: their own, and their share of the wall's (8.6.3). */
function columnLoads(w: MasonryWall, n: number, own: readonly number[]): { pcEnd: number; pcEndMax: number; pcInner: number; pcInnerMax: number } {
  const wall = Math.max(0, n - own.reduce((a, b) => a + b, 0)), share = panels(w), at = own.map((c, i) => Math.max(0, c + wall * share[i]!));
  const ends = at.filter((_, i) => i === 0 || i === at.length - 1), inner = at.slice(1, -1);
  const least = (v: number[]) => (v.length ? Math.min(...v) : 0), most = (v: number[]) => (v.length ? Math.max(...v) : 0);
  return { pcEnd: least(ends), pcEndMax: most(ends), pcInner: least(inner), pcInnerMax: most(inner) };
}

const sum = (a: BaseForces, b: BaseForces, k: number) => ({ n: a.n + k * b.n, columns: a.columns.map((c, i) => c + k * (b.columns[i] ?? 0)) });

export function designE070(w: MasonryWall, loads: WallLoads, o: MasonrySheetData, storeys: number, base: MasonryDesign | undefined): MasonryDesign {
  const a: MasonryAdopted = o.walls[w.key] ?? {}, unit = E070_UNITS[o.peUnit], confined = o.kind !== 'reinforced';
  const service = sum(loads.dead, loads.live, 1), quake = sum(loads.dead, loads.live, o.liveShare);
  const moderate = o.r / 6, ve = Math.max(0, ...loads.quakes.map((q) => Math.abs(q.v))) * moderate, me = Math.max(0, ...loads.quakes.map((q) => Math.abs(q.m))) * moderate;
  const z = [0.1, 0.25, 0.35, 0.45][o.zone - 1]!;
  const modelled = w.columns.length ? { b: Math.max(w.t, Math.min(...w.columns.map((c) => c.b))), d: Math.min(...w.columns.map((c) => c.h)) } : null;
  const input = (x: { column?: E070Tie; beam?: E070Wall['beam']; horizontal?: E070Wall['horizontal']; vertical?: E070Wall['vertical'] }): E070Wall => ({
    kind: confined ? 'confined' : 'reinforced', material: unit.material, fm: o.fm ?? unit.fm, vm: o.vm ?? unit.vm, zone: o.zone, storey: w.storey, storeys, L: w.L, t: w.t, h: w.h,
    pm: Math.max(0, service.n), pg: Math.max(0, quake.n), ve, me, fc: o.fc, fy: o.fy,
    ...(w.storey > 1 && base?.e070 ? { crack1: base.e070.crack, ...(base.e070.flexure !== undefined ? { flexure1: base.e070.flexure } : {}) } : {}),
    ...(x.column && w.columns.length >= 2 ? { columns: { n: w.columns.length, lm: longestPanel(w), ...columnLoads(w, quake.n, quake.columns), crossWalls: false, end: x.column } } : {}),
    ...(x.beam ? { beam: x.beam } : {}), ...(x.horizontal ? { horizontal: x.horizontal } : {}), ...(x.vertical ? { vertical: x.vertical } : {}),
    freeEnds: true, out: { zuc1: z * o.u * o.c1, e: w.t + 0.02, gamma: 18, edges: confined && w.columns.length < 2 ? 2 : 4 },
  });
  const own = { column: !!a.column, beam: !!a.beam, horizontal: !!a.horizontal, vertical: !!a.vertical };
  const tie = (d: number, [bars, barDia]: readonly [number, number], [tieDia, s]: readonly [number, number]): E070Tie => ({ b: modelled?.b ?? w.t, d, bars, barDia, tieDia, s, ...(a.column as Partial<E070Tie> | undefined) });
  let column: E070Tie | undefined, beam: E070Wall['beam'], deeper = false;
  const vertical = a.vertical ?? { endBars: 2, endDia: 10, dia: 10, s: 0.4 };
  let horizontal = a.horizontal, vert = vertical;
  if (confined) {
    if (modelled) {
      const depths = [modelled.d, ...DEPTHS.filter((d) => d > modelled.d + 1e-6)];
      const section = first(depths, (d) => passes(e070Wall(input({ column: tie(d, [8, 20], [10, 0.05]) })).rows, /column(End|Inner)(Section|Friction|Compression|Steel)$/));
      const d = section.value;
      deeper = !a.column?.d && d > modelled.d + 1e-6;
      const bars = first(BARS, (b) => passes(e070Wall(input({ column: tie(d, b, [10, 0.05]) })).rows, /column(End|Inner)(Compression|Steel)$/)).value;
      const ties = first(TIES, (s) => passes(e070Wall(input({ column: tie(d, bars, s) })).rows, /column(End|Inner)(Ties|TieBar)$/)).value;
      column = tie(d, bars, ties);
    }
    const bm = { b: Math.max(w.beam?.b ?? 0, w.t), d: w.beam?.h ?? 0.2 };
    const beamOf = ([bars, barDia]: readonly [number, number]) => ({ ...bm, bars, barDia, ...(a.beam as Partial<NonNullable<E070Wall['beam']>> | undefined) });
    beam = beamOf(first(BARS, (b) => passes(e070Wall(input({ beam: beamOf(b), ...(column ? { column } : {}) })).rows, /beamSteel$/)).value);
    if (!horizontal && e070Wall(input({})).needsHorizontal) {
      const [bars, barDia, s] = first(LAYERS, ([n, dia, sp]) => passes(e070Wall(input({ horizontal: { bars: n, barDia: dia, s: sp } })).rows, /horizontalSteel$/)).value;
      horizontal = { bars, barDia, s };
    }
  } else {
    const hz = (l: readonly [number, number, number]) => ({ bars: l[0], barDia: l[1], s: l[2] });
    if (!a.vertical) {
      const [endBars, endDia] = first(ENDS, ([n, dia]) => passes(e070Wall(input({ vertical: { ...vertical, endBars: n, endDia: dia }, horizontal: hz(LAYERS[9]!) })).rows, /flexure$|endBars$/)).value;
      const mid = first([[10, 0.4], [12, 0.4], [12, 0.2], [16, 0.2]] as const, ([dia, s]) => passes(e070Wall(input({ vertical: { endBars, endDia, dia, s }, horizontal: hz(LAYERS[9]!) })).rows, /rhoV$|spacingV$/)).value;
      vert = { endBars, endDia, dia: mid[0], s: mid[1] };
    }
    if (!horizontal) horizontal = hz(first(LAYERS, (l) => passes(e070Wall(input({ vertical: vert, horizontal: hz(l) })).rows, /e070\.shear$|rhoH$|spacingH$/)).value);
  }
  const result = e070Wall(input({ ...(column ? { column } : {}), ...(beam ? { beam } : {}), ...(horizontal ? { horizontal } : {}), ...(confined ? {} : { vertical: vert }) }));
  return {
    wall: w, ...verdict(result.rows), own, ...(deeper ? { deeper } : {}), ...(column ? { column } : {}), ...(beam ? { beam } : {}), ...(horizontal ? { horizontal } : {}), ...(confined ? {} : { vertical: vert }),
    shear: { demand: ve, strength: 0.55 * result.vmr }, axial: result.sigma, e070: result,
  };
}

export function designInpres(w: MasonryWall, loads: WallLoads, o: MasonrySheetData, storeys: number): MasonryDesign {
  const a: MasonryAdopted = o.walls[w.key] ?? {}, tab = masonryStrengths(o.unit, o.mortar), fm = o.fm ?? tab.fm, fv = o.vm ?? tab.fv;
  const nMin = Math.max(0, Math.min(...loads.combos.map((c) => c.n))), vu = Math.max(...loads.combos.map((c) => Math.abs(c.v)));
  const muOut = Math.max(...loads.combos.map((c) => c.across)), lo = longestPanel(w), reinforced = o.kind === 'reinforced';
  const own = { column: !!a.column, beam: !!a.beam, horizontal: !!a.horizontal, vertical: !!a.vertical };
  const inputOf = (x: Partial<ConfinedWallInput>): ConfinedWallInput => ({
    kind: o.kind === 'confined' ? 'simple' : o.kind === 'joints' ? 'armada' : 'reforzada', unit: o.unit, fm, fv, zone: o.zone, storiesAbove: storeys - w.storey, L: w.L, t: w.t, H: w.h,
    edges: w.columns.length ? 'threeOrMore' : 'twoHorizontal', Lo: lo, Ho: w.h, nMin, vu, vup: (vu * lo) / w.axis, ...(muOut > 0 ? { muOut } : {}), ...x,
  });
  const done = (x: Partial<ConfinedWallInput>, parts: Partial<MasonryDesign>): MasonryDesign => {
    const result = confinedWallRows(inputOf(x)), shear = result.rows.find((r) => r.titleKey === 'check.masonry.shear');
    return { wall: w, ...verdict(result.rows), own, ...parts, shear: { demand: vu, strength: shear?.capacity ?? 0 }, axial: Math.max(0, ...loads.combos.map((c) => c.n)) / (w.L * w.t) / 1000 };
  };
  if (reinforced) {
    const hz = a.horizontal, first0 = a.vertical;
    const from = (h: { bars: number; barDia: number; s: number }, v: { dia: number; s: number }) => ({ ahm: (h.bars * Math.PI * (h.barDia / 2000) ** 2) / h.s, avm: (Math.PI * (v.dia / 2000) ** 2) / v.s, fy: o.fy, hn: w.h * storeys, sh: h.s, sv: v.s });
    const worst = (avm: number) => loads.combos.reduce((b, c) => {
      const mn = reinforcedWallMn(w.L, w.t, fm, avm, o.fy, Math.max(0, c.n), o.unit), ratio = Math.abs(c.m) / Math.max(mn, 1e-9);
      return ratio > b.ratio ? { ratio, mu: Math.abs(c.m), nu: Math.max(0, c.n) } : b;
    }, { ratio: -1, mu: 0, nu: 0 });
    const verticals = [[8, 0.6], [8, 0.4], [10, 0.6], [10, 0.4], [8, 0.2], [12, 0.4], [10, 0.2], [12, 0.2], [16, 0.2]] as const;
    let best: { h: NonNullable<MasonryAdopted['horizontal']>; v: { dia: number; s: number }; d: ConfinedWallInput['distributed']; act: { mu: number; nu: number } } | null = null;
    const layers = hz ? [[hz.bars, hz.barDia, hz.s] as const] : [...LAYERS, ...verticals.map(([dia, s]) => [1, dia, s] as const)], bars = first0 ? [[first0.dia, first0.s] as const] : verticals;
    const steel = (l: readonly [number, number, number], v: readonly [number, number]) => (l[0] * l[1] ** 2) / l[2] + v[0] ** 2 / v[1];
    const pairs = layers.flatMap((l) => bars.map((v) => [l, v] as const)).sort((p, q) => steel(...p) - steel(...q));
    for (const [l, v] of pairs) {
      const h = { bars: l[0], barDia: l[1], s: l[2] }, vv = { dia: v[0], s: v[1] }, d = from(h, vv);
      const cheap = confinedWallRows(inputOf({ distributed: d }));
      best = { h, v: vv, d, act: { mu: 0, nu: 0 } };
      if (!passes(cheap.rows, /shear$|verticalSteel|rho|barSpacing/)) continue;
      best.act = worst(d.avm);
      if (passes(confinedWallRows(inputOf({ distributed: d, ...best.act })).rows, /masonry\.flexure$/)) break;
    }
    const b = best!, act = b.act.mu ? b.act : worst(b.d!.avm);
    return done({ distributed: b.d!, mu: act.mu, nu: act.nu }, { horizontal: b.h, vertical: { endBars: 1, endDia: b.v.dia, dia: b.v.dia, s: b.v.s } });
  }
  const bm = Math.max(w.t, w.beam?.b ?? 0), cb = w.columns.length ? Math.max(w.t, Math.min(...w.columns.map((c) => c.b))) : w.t, cd = w.columns.length ? Math.min(...w.columns.map((c) => c.h)) : 0;
  const el = (b: number, h: number, [bars, barDia]: readonly [number, number], tieDia: number, sNormal: number, sCritical: number, set?: Partial<ConfiningElement>): ConfiningElement => ({ b, h, bars, barDia, fy: o.fy, tieDia, sNormal, sCritical, ...set });
  const TIE: readonly (readonly [number, number, number])[] = [[6, 0.2, 0.1], [6, 0.15, 0.1], [6, 0.15, 0.075], [6, 0.1, 0.05], [8, 0.15, 0.1], [8, 0.1, 0.075], [8, 0.1, 0.05], [10, 0.1, 0.05]];
  const chosen = (which: 'beam' | 'column', b: number, depths: readonly number[]) => {
    const set = a[which] as Partial<ConfiningElement> | undefined, at = (c: ConfiningElement) => confinedWallRows(inputOf({ [which]: c })).rows;
    const h = first(depths, (d) => passes(at(el(b, d, [8, 20], 10, 0.1, 0.05, set)), new RegExp(`${which}(Section|Shear)$`))).value;
    const bars = first(BARS, (x) => passes(at(el(b, h, x, 10, 0.1, 0.05, set)), new RegExp(`${which}(Axial|Steel)$`))).value;
    const [d, sn, sc] = first(TIE, ([x, y, zc]) => passes(at(el(b, h, bars, x, y, zc, set)), new RegExp(`${which}(Shear|TiesNormal|TiesCritical)$`))).value;
    return el(b, h, bars, d, sn, sc, set);
  };
  const beam = chosen('beam', bm, [w.beam?.h ?? 0.2, ...DEPTHS.filter((d) => d > (w.beam?.h ?? 0.2))]);
  const column = w.columns.length ? chosen('column', cb, [cd, ...DEPTHS.filter((d) => d > cd + 1e-6)]) : undefined;
  const joint = o.kind === 'joints' ? a.horizontal ?? (() => { const l = first([[2, 6, 0.4], [2, 6, 0.3], [2, 6, 0.2], [2, 8, 0.2]] as const, (x) => passes(confinedWallRows(inputOf({ joint: { bars: x[0], barDia: x[1], spacing: x[2] } })).rows, /jointSteel$/)).value; return { bars: l[0], barDia: l[1], s: l[2] }; })() : undefined;
  const d = done({ beam, ...(column ? { column } : {}), ...(joint ? { joint: { bars: joint.bars, barDia: joint.barDia, spacing: joint.s } } : {}) }, {
    beam: { b: beam.b, d: beam.h, bars: beam.bars, barDia: beam.barDia, tieDia: beam.tieDia, s: beam.sCritical },
    ...(column ? { column: { b: column.b, d: column.h, bars: column.bars, barDia: column.barDia, tieDia: column.tieDia, s: column.sCritical, sNormal: column.sNormal }, ...(!a.column?.h && column.h > cd + 1e-6 ? { deeper: true } : {}) } : {}),
    ...(joint ? { horizontal: joint } : {}),
  });
  if (!column) {
    d.rows.push({ code: 'inpres-cirsoc-103-iii', edition: '2018', clause: '4.1.5', title: 'Tie columns', titleKey: 'check.masonry.columnsMissing', formula: 'tie columns at the ends of the wall', inputs: [], ratio: null, status: 'notVerified' });
    d.status = worstStatus(d.rows.map((r) => r.status));
  }
  return d;
}

export interface StoreyCheck { storey: number; direction: 'x' | 'y'; rows: CheckRow[] }
export interface MasonrySheet { designs: MasonryDesign[]; storeys: StoreyCheck[] }

export interface SheetInput { walls: readonly { wall: MasonryWall; loads: WallLoads }[]; settings: MasonrySheetData; storeys: number; /** Plan area of each storey, m². */ area: (storey: number) => number }
/** Whether a wall's axis runs with its direction or against it: its shear is signed along its axis. */
const heading = ({ plan: p, direction }: MasonryWall): number => ((direction === 'x' ? p.x2 - p.x1 : p.y2 - p.y1) < 0 ? -1 : 1);

export function masonrySheet({ walls, settings: o, storeys, area }: SheetInput): MasonrySheet {
  const by = new Map<string, MasonryDesign>();
  const groundOf = (w: MasonryWall): MasonryDesign | undefined => { let d = w.below ? by.get(w.below) : undefined; while (d?.wall.below && by.get(d.wall.below)) d = by.get(d.wall.below); return d; };
  for (const { wall, loads } of [...walls].sort((p, q) => p.wall.storey - q.wall.storey))
    by.set(wall.key, o.code === 'e070' ? designE070(wall, loads, o, storeys, groundOf(wall)) : designInpres(wall, loads, o, storeys));
  const designs = [...by.values()], checks: StoreyCheck[] = [];
  if (o.code === 'e070') for (let storey = 1; storey <= storeys; storey++) for (const direction of ['x', 'y'] as const) {
    const here = designs.filter((d) => d.wall.storey === storey && d.wall.direction === direction && d.e070);
    if (!here.length) continue;
    const cases = Math.max(0, ...walls.map((w) => w.loads.quakes.length));
    const severe = Array.from({ length: cases }, (_, i) => Math.abs(here.reduce((s, d) => s + heading(d.wall) * (walls.find((w) => w.wall.key === d.wall.key)!.loads.quakes[i]?.v ?? 0), 0)));
    checks.push({ storey, direction, rows: e070StoreyRows(
      { direction, storey, area: area(storey), vSevere: Math.max(0, ...severe) * (o.r / 3), walls: here.map((d) => ({ L: d.wall.L, t: d.wall.t, vmr: d.e070!.vmr })) },
      { z: [0.1, 0.25, 0.35, 0.45][o.zone - 1]!, u: o.u, s: o.soil, storeys }) });
  }
  return { designs, storeys: checks };
}
