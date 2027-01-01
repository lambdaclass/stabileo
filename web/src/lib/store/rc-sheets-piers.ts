/**
 * The piers of the sheets: the walls and the columns inside them read from the demands, each
 * pier designed once its storey's walls come up (`pier-row.ts`), and at the foundation the groups
 * of walls each footing stands under.
 */
import { outlinePulled, recognizePiers, type Pier, type PierColumn, type PierWall } from '../rc-sheets/piers';
import { lapRiseAt } from '../rc-sheets/inpres103/laps';
import { legDemand, pierCombos, pierDowelPlaces, zoneCandidates, zoneHosts } from '../rc-sheets/pier-design';
import { columnOfPier, designPier, unloaded, type PierDesign } from '../rc-sheets/pier-row';
import { stackOver } from '../rc-sheets/column-stack';
import { boundaryBars } from '../rc-sheets/wall-proposal';
import { edgePitch103, wallBars103 } from '../rc-sheets/inpres103/wall';
import { legPlaces103, tiedBars103, zoneOf103 } from '../rc-sheets/inpres103/pier';
import type { FrameCases103 } from '../rc-sheets/inpres103/types';
import { verticalLap, type WallContext, type WallDemand, type WallRow } from '../rc-sheets/wall-row';
import type { CompressionLapCode } from '../rc-sheets/column-row';
import type { ColumnContext, ColumnDemand, ColumnRow, StackPlace } from '../rc-sheets/column-row';
import type { FootingPier } from '../rc-sheets/footing-demands';
import type { FootingColumn, FootingDemand } from '../rc-sheets/footing-types';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { modelStore } from './model.svelte';
import type { Fmt } from '../rc-sheets/format';
import { barArea } from '../rc-sheets/bars';
import { check, COLUMN_BAR_RANGE, listIn, tieFloorOf, type CheckLine, type ColumnAdopted, type WallAdopted } from '../rc-sheets/types';

export const pierWallOf = (d: WallDemand): PierWall | null =>
  (d.plan && d.z !== undefined ? { key: d.key, name: d.name, plan: d.plan, thickness: d.thickness, z: d.z, height: d.height } : null);

export const pierColumnOf = (d: ColumnDemand): PierColumn | null =>
  (d.plan && !d.round ? { key: d.key, name: d.name, x: d.plan.x, y: d.plan.y, z: d.plan.z, height: d.length, b: d.b, h: d.h, ey: d.plan.ey, ez: d.plan.ez } : null);

/** Every storey's groups of walls that meet, with the columns inside them. */
export function storeyPiers(walls: readonly WallDemand[], columns: readonly ColumnDemand[]): Pier[] {
  return recognizePiers(walls.map(pierWallOf).filter((w): w is PierWall => !!w), columns.map(pierColumnOf).filter((c): c is PierColumn => !!c));
}

/** The groups whose base stands on supports: one footing each, under every supported node of their walls' bases and of the columns' feet inside them. */
export function foundationPiers(piers: readonly Pier[], walls: readonly WallDemand[], columns: readonly ColumnDemand[], supported: ReadonlySet<number>): FootingPier[] {
  const out: FootingPier[] = [];
  for (const p of piers) {
    const nodes = [...new Set([
      ...p.walls.flatMap((w) => walls.find((d) => d.key === w.key)?.baseNodes ?? []),
      ...p.columns.flatMap((c) => { const n = columns.find((d) => d.key === c.key)?.nodes?.bottom; return n === undefined ? [] : [n]; }),
    ])].filter((n) => supported.has(n)).sort((a, b) => a - b);
    if (nodes.length < 2) continue;
    const xs = p.outline.outer.map((q) => q.x), ys = p.outline.outer.map((q) => q.y);
    out.push({ key: p.key, name: p.name, nodes, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, area: p.area, storey: p.height, walls: p.walls.map((w) => w.key), outline: p.outline.outer.map((q) => ({ x: q.x, y: q.y })), ...(p.outline.holes.length ? { holes: p.outline.holes.map((h) => h.map((q) => ({ x: q.x, y: q.y }))) } : {}) });
  }
  return out;
}

export interface PierHooks {
  fmt: Fmt;
  fy: number;
  diameters: readonly number[];
  wallCtx(d: WallDemand): WallContext;
  wallAdopted(key: string): WallAdopted | undefined;
  wallRow(d: WallDemand, c: WallContext, a: WallAdopted | undefined): WallRow;
  columnCtx(d: ColumnDemand): ColumnContext;
  columnAdopted(key: string): ColumnAdopted | undefined;
  columnRow(d: ColumnDemand, c: ColumnContext, a: ColumnAdopted | undefined, stack: StackPlace): ColumnRow;
  /** The column storey below as first designed, whose bars this one laps with. */
  below(d: ColumnDemand): ColumnRow | undefined;
  /** What every load case puts on the building, where the sheets design it by INPRES-CIRSOC 103. */
  cases?: FrameCases103;
}

const BOUNDARY_COUNTS = [2, 4, 6, 8, 10, 12];

/** One pier designed: its walls with their columns' shear, its column zones from their minimum, the section checked whole. */
export function designPierAt(pier: Pier, walls: readonly WallDemand[], columns: readonly ColumnDemand[], h: PierHooks): PierDesign {
  const wallDs = pier.walls.map((w) => walls.find((d) => d.key === w.key)!).filter(Boolean);
  const colDs = pier.columns.map((c) => columns.find((d) => d.key === c.key)!).filter(Boolean);
  const geo = new Map(wallDs.map((d) => [d.key, pierWallOf(d)!] as const));
  const { combos, missing } = pierCombos(pier, wallDs, colDs);
  const fc = Math.min(...wallDs.map((d) => h.wallCtx(d).mat.fc), ...colDs.map((d) => h.columnCtx(d).mat.fc));
  const inpres = wallDs[0] && h.wallCtx(wallDs[0]).seismic?.inpres, thin = Math.min(...wallDs.map((d) => d.thickness)), pitch = inpres && edgePitch103(h.fy, thin, 2);
  const boundaries = boundaryBars(inpres ? wallBars103(h.diameters, inpres, thin) : h.diameters).flatMap((diameter) => BOUNDARY_COUNTS.map((count) => ({ count, diameter, ...(pitch ? { pitch: pitch(diameter), corner: true as const } : {}) })))
    .sort((p, q) => p.count * barArea(p.diameter) - q.count * barArea(q.diameter));
  return designPier({
    pier, walls: geo, mat: { fc, fy: h.fy }, combos, missing, boundaries,
    legs: wallDs.map((d) => {
      const leg = legDemand(d, pier, colDs, geo), ctx = h.wallCtx(d);
      return { key: d.key, cover: ctx.cover, design: (b, place) => h.wallRow(leg, { ...ctx, pier: b ? { boundary: b } : {}, ...(place && ctx.wall103 ? { wall103: { ...ctx.wall103, ...place } } : {}) }, h.wallAdopted(d.key)) };
    }),
    ...(inpres && h.cases ? { capacity: (section) => legPlaces103({ pier, walls: wallDs, columns: colDs, geo, cases: h.cases!, combos }, section) } : {}),
    ...(inpres ? { ties: (z, a, legs) => zoneOf103(inpres, z.column, a, legs.filter((l) => pier.columns.find((c) => c.key === z.key)?.legs.includes(l.key)), h.columnCtx(z.column), !!z.adopted, h.fmt) } : {}),
    zones: colDs.map((d, i) => {
      const own103 = h.columnCtx(d), ctx = inpres ? { ...own103, diameters: tiedBars103(own103.diameters, inpres, tieFloorOf(own103)) } : own103, prev = h.below(d);
      const start = h.columnRow(unloaded(d), ctx, undefined, prev ? stackOver(prev, d) : {}).proposed;
      const corners = pier.columns[i]!.corners;
      const own = h.columnAdopted(d.key);
      return {
        key: d.key, name: d.name, column: d, corners, cover: ctx.cover, ...(ctx.aggregate !== undefined ? { aggregate: ctx.aggregate } : {}), start,
        host: zoneHosts(corners, [...geo.values()])[0] ?? wallDs[0]!.key, ...(own ? { adopted: own } : {}),
        candidates: (hoops) => zoneCandidates(d, start, listIn(ctx.diameters, COLUMN_BAR_RANGE), ctx.cover, ctx, hoops, ctx.aggregate ?? 0),
      };
    }),
  });
}

/** A column storey of a pier as its row, laid over the storey below it as finally designed. */
export function pierColumnRow(p: PierDesign, d: ColumnDemand, prev: ColumnRow | undefined, h: Pick<PierHooks, 'columnCtx' | 'columnRow' | 'fmt'>): ColumnRow {
  const zone = p.zones.find((z) => z.key === d.key)!;
  const base = h.columnRow(unloaded(d), h.columnCtx(d), zone.adopted, prev ? stackOver(prev, d) : {});
  return columnOfPier(base, d, p, zone, h.fmt);
}

/** How far each dowel stands over the footing, m: its lap, over its bar's own splice where the code spreads them. */
function dowelHeight(walls: readonly WallRow[], lapOf: (r: WallRow | undefined, dia: number) => number) {
  const rises = new Map(walls.map((r) => [r.key, lapRiseAt(r)]));
  return (b: { leg?: string; along?: number; dia: number }): number => {
    const r = walls.find((x) => x.key === b.leg);
    return (r ? rises.get(r.key)!(b.along ?? 0) : 0) + (r?.laps?.coupled ? 0 : lapOf(r, b.dia));
  };
}

/**
 * A pier's footing dowels: one under each of its bottom storey's vertical bars, walls' and column
 * zones' alike, of that bar's diameter and lapped with it over its own lap (the wall's for a wall's
 * bar, the pier's for a column zone's: in tension where its section's edge is pulled), each with the
 * way in it is cranked; how many, the thickest, their area, cm², and the least steel across the
 * joint, 0,005 of its columns' area (§16.3.4.1) and each wall's least vertical ratio over its own (§16.3.4.2), cm².
 */
export function pierDowels(p: PierDesign, cover: (key: string) => number, fc: number, fy: number, lap?: CompressionLapCode): NonNullable<FootingColumn['bars']> & { dowelMin: number } {
  const legs = p.legs.filter((r) => !!r.demand.plan).map((r) => ({ key: r.key, wall: { plan: r.demand.plan!, thickness: r.thickness }, cover: cover(r.key), adopted: r.adopted }));
  const tension = outlinePulled(p.pier.outline, p.pier.centroid, p.pier.area, p.combos);
  const zoneLap = (dia: number) => verticalLap({ fc, fy }, dia, tension, lap);
  const height = dowelHeight(p.legs, (r, dia) => Math.max(zoneLap(dia), r?.vLaps?.find((x) => x.dia === dia)?.lap ?? 0));
  const at = pierDowelPlaces(legs, p.zones).map((b) => ({ x: b.x, y: b.y, n: b.n, dia: b.dia, lap: height(b) }));
  const cols = p.zones.reduce((s, z) => s + z.column.b * z.column.h, 0);
  const walls = p.legs.reduce((s, r) => s + r.req.rhoL * r.length * r.thickness, 0);
  return { count: at.length, dia: Math.max(0, ...at.map((b) => b.dia)), tension, area: at.reduce((s, b) => s + barArea(b.dia), 0), at, dowelMin: (0.005 * cols + walls) * 1e4 };
}

/** A group of walls standing on a footing with no pier designed over it: a dowel under each of their bottom verticals, lapped over the wall's own lap (`pierDowels`). */
export function wallDowels(walls: readonly WallRow[]): NonNullable<FootingColumn['bars']> & { dowelMin: number } {
  const legs = walls.filter((r) => !!r.demand.plan).map((r) => ({ key: r.key, wall: { plan: r.demand.plan!, thickness: r.thickness }, cover: r.cover, adopted: r.adopted }));
  const height = dowelHeight(walls, (r, dia) => r?.vLaps?.find((x) => x.dia === dia)?.lap ?? 0);
  const at = pierDowelPlaces(legs, []).map((b) => ({ x: b.x, y: b.y, n: b.n, dia: b.dia, lap: height(b) }));
  const tension = walls.some((r) => r.vLaps?.some((x) => x.tension));
  return { count: at.length, dia: Math.max(0, ...at.map((b) => b.dia)), tension, area: at.reduce((s, b) => s + barArea(b.dia), 0), at, dowelMin: walls.reduce((s, r) => s + r.req.rhoL * r.length * r.thickness, 0) * 1e4 };
}

/** The footings of walls with no pier designed over them, with their dowels from the walls on them. */
export const withWallFeet = (feet: readonly FootingDemand[], walls: readonly WallRow[]): FootingDemand[] =>
  feet.map((f) => {
    if (!f.pier || !f.column || f.column.bars) return f;
    const mine = walls.filter((w) => f.pier!.walls.includes(w.key));
    if (!mine.length) return f;
    const { dowelMin, ...bars } = wallDowels(mine);
    return bars.count ? { ...f, column: { ...f.column, bars, dowelMin } } : f;
  });

/** Under a code whose sections the piers are not checked with, the walls and columns that overlap say they were designed apart. */
export function withApart<R extends { key: string; verifications: CheckLine[] }>(rows: readonly R[], piers: readonly Pier[]): R[] {
  const names = new Map(piers.filter((p) => p.columns.length).flatMap((p) => [...p.walls.map((w) => w.key), ...p.columns.map((c) => c.key)].map((k) => [k, p.name] as const)));
  return rows.map((r) => (names.has(r.key) ? { ...r, verifications: [...r.verifications, check('rcSheets.v.pierApart', true, { demand: names.get(r.key)! })] } : r));
}

/** A member's local axes as the solve builds them, from its nodes, its local y and its roll. */
export function memberAxes(id: number): { ex: [number, number, number]; ey: [number, number, number]; ez: [number, number, number] } | null {
  const e = modelStore.elements.get(id);
  const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
  if (!e || !a || !b) return null;
  const ly = e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : undefined;
  try { return computeLocalAxes3D({ id: a.id, x: a.x, y: a.y, z: a.z ?? 0 }, { id: b.id, x: b.x, y: b.y, z: b.z ?? 0 }, ly, memberRoll(e, modelStore.sections)); } catch { return null; }
}

/**
 * The column rows with each storey inside a pier as the pier's, laid over the storey below as
 * finally designed, and a free storey right above one designed again over it (`free`).
 */
export function withPierColumns(demands: readonly ColumnDemand[], rows: readonly ColumnRow[], designs: ReadonlyMap<string, PierDesign>, h: PierHooks, free: (d: ColumnDemand, below: ColumnRow) => ColumnRow): ColumnRow[] {
  const designOf = new Map([...designs.values()].flatMap((p) => p.zones.map((z) => [z.key, p] as const)));
  const group = (k: string) => k.split(':')[1];
  let prev: ColumnRow | undefined;
  return demands.map((d, i) => {
    const before = i > 0 && group(demands[i - 1]!.key) === group(d.key) ? prev : undefined;
    const p = designOf.get(d.key);
    const row = p ? pierColumnRow(p, d, before, h) : before?.pier ? free(d, before) : rows.find((r) => r.key === d.key)!;
    prev = row;
    return row;
  });
}

/** The footings of piers with their dowels and concrete from the pier designed on them. */
export function withPierFeet(feet: readonly FootingDemand[], designs: ReadonlyMap<string, PierDesign>, fc: (d: WallDemand) => number, cover: number, fy: number, lap?: CompressionLapCode): FootingDemand[] {
  return feet.map((f) => {
    const p = f.pier && [...designs.values()].find((x) => x.pier.walls.some((w) => f.pier!.walls.includes(w.key)));
    if (!p || !f.column) return f;
    const { dowelMin, ...bars } = pierDowels(p, () => cover, Math.min(...p.legs.map((l) => fc(l.demand))), fy, lap);
    return { ...f, column: { ...f.column, bars, dowelMin, fc: Math.min(...p.legs.map((l) => fc(l.demand))) } };
  });
}
