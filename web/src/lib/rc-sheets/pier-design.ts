/**
 * A pier designed as one section: its forces are the walls' base resultants and the columns'
 * forces at the cut summed about the section's centroid; its bars are the walls' curtains and the
 * columns' bars, which stand where each column is as its boundary element. The axial load and the
 * biaxial bending are checked on the whole outline by strain compatibility (§22.4, the general
 * section engine). The column zone starts from the column's own minimum and grows, a thicker bar
 * first and then more bars, until the section holds; past that the walls' free ends take boundary
 * bars. Shear, the distributed minima, the bending out of the plane and chapter 18 stay with each
 * wall, the column's shear added to the wall it runs along.
 */
import { withSection, type Bar, type Outline } from '../engine/codes/argentina/cirsoc201-section';
import { CIRSOC201_DESIGN_EDITION } from '../engine/codes/argentina/cirsoc201-basis';
import { barArea, roundDown } from './bars';
import { barClearance, columnLayout, growColumn, rowClear } from './column-layout';
import { tieDiaFor, tieSpacingLimit, type ColumnDemand } from './column-row';
import { inwardOf } from './column-stack';
import { wallMoment } from './wall-moment';
import { wallVerticalBars } from './wall-member';
import { insideConvex, overlapArea, wallCorners, type P, type Pier, type PierWall } from './piers';
import { allowedTie, tieDiametersOf, type ColumnAdopted, type Materials, type TransverseList, type WallAdopted } from './types';
import type { WallComboForces, WallDemand } from './wall-row';

export interface PierCombo { combo: string; n: number; mx: number; my: number; vx: number; vy: number }

/** The pier's outline and bars about its centroid, as its flexure is read. */
export interface PierSection { outline: Extract<Outline, { kind: 'polygon' }>; bars: readonly Bar[]; mat: { fc: number; fy: number } }

export interface PierCheck { ratios: number[]; ratio: number; ok: boolean; combo: string; bars: number; ast: number; section?: PierSection }

const unit = (w: Pick<PierWall, 'plan'>): { u: P; n: P; mid: P; L: number } => {
  const dx = w.plan.x2 - w.plan.x1, dy = w.plan.y2 - w.plan.y1, L = Math.hypot(dx, dy) || 1;
  return { u: { x: dx / L, y: dy / L }, n: { x: -dy / L, y: dx / L }, mid: { x: (w.plan.x1 + w.plan.x2) / 2, y: (w.plan.y1 + w.plan.y2) / 2 }, L };
};

const planOf = (c: ColumnDemand) => c.plan ?? { x: 0, y: 0, z: 0, ey: [1, 0] as [number, number], ez: [0, 1] as [number, number] };

/**
 * The pier's forces in each combination about its centroid: N up on the storey above, Mx and My
 * as the section engine signs them (Mx compresses +y, My compresses −x) and the shears; with the
 * combinations some part lacks.
 */
export function pierCombos(pier: Pick<Pier, 'centroid'>, walls: readonly Pick<WallDemand, 'combos'>[], columns: readonly ColumnDemand[]): { combos: PierCombo[]; missing: string[] } {
  const names = [...new Set([...walls.flatMap((w) => w.combos.map((k) => k.combo)), ...columns.flatMap((c) => c.cases.map((k) => k.combo))])];
  const combos: PierCombo[] = [], missing: string[] = [];
  for (const name of names) {
    let n = 0, mx = 0, my = 0, vx = 0, vy = 0, lacks = false;
    for (const w of walls) {
      const g = w.combos.find((k) => k.combo === name)?.global;
      if (!g) { lacks = true; continue; }
      n += g.n; mx += g.mx; my += g.my; vx += g.vx; vy += g.vy;
    }
    for (const c of columns) {
      const b = c.cases.find((k) => k.combo === name)?.base, p = planOf(c);
      if (!b) { lacks = true; continue; }
      n += b.n; mx += b.mx + p.y * b.n; my += b.my - p.x * b.n; vx += b.vx; vy += b.vy;
    }
    if (lacks) { missing.push(name); continue; }
    combos.push({ combo: name, n, mx: mx - pier.centroid.y * n, my: my + pier.centroid.x * n, vx, vy });
  }
  return { combos, missing };
}

const PARALLEL = 0.9;

/** The share along `u` of shear `v` carried by legs along `dirs` (u among them): the least-norm forces, one per direction, that sum to v; a direction's force split among its legs. */
export function legShear(v: P, u: P, dirs: readonly P[]): number {
  const groups: Array<{ d: P; n: number }> = [];
  for (const o of dirs) {
    const g = groups.find((x) => Math.abs(x.d.x * o.x + x.d.y * o.y) > PARALLEL);
    if (g) g.n++; else groups.push({ d: o, n: 1 });
  }
  const mine = groups.find((x) => Math.abs(x.d.x * u.x + x.d.y * u.y) > PARALLEL);
  if (!mine) return 0;
  const along = (x: P) => x.x * u.x + x.y * u.y;
  const a = groups.reduce((s, g) => ({ xx: s.xx + g.d.x * g.d.x, xy: s.xy + g.d.x * g.d.y, yy: s.yy + g.d.y * g.d.y }), { xx: 0, xy: 0, yy: 0 });
  const det = a.xx * a.yy - a.xy * a.xy;
  if (groups.length < 2 || Math.abs(det) < 1e-9) return along(v) / mine.n;
  const w = { x: (a.yy * v.x - a.xy * v.y) / det, y: (a.xx * v.y - a.xy * v.x) / det };
  const f = mine.d.x * w.x + mine.d.y * w.y;
  return (f * Math.sign(along(mine.d))) / mine.n;
}

/** A wall of a pier with the shear of the columns it runs along added in each combination: a column's share goes to the walls parallel to it, split among them. */
export function legDemand(d: WallDemand, pier: Pick<Pier, 'columns'>, columns: readonly ColumnDemand[], walls: ReadonlyMap<string, Pick<PierWall, 'plan'>>): WallDemand {
  if (!d.plan) return d;
  const { u } = unit({ plan: d.plan });
  const mine = pier.columns.filter((c) => c.legs.includes(d.key));
  if (!mine.length) return d;
  const combos: WallComboForces[] = d.combos.map((k) => {
    if (!k.global) return k;
    let v = k.global.vx * u.x + k.global.vy * u.y;
    for (const part of mine) {
      const b = columns.find((c) => c.key === part.key)?.cases.find((x) => x.combo === k.combo)?.base;
      if (!b) continue;
      const dirs = part.legs.flatMap((l) => { const w = walls.get(l); return w ? [unit(w).u] : []; });
      v += legShear({ x: b.vx, y: b.vy }, u, dirs);
    }
    return { ...k, vu: Math.abs(v) };
  });
  return { ...d, combos };
}

export interface LegBars { wall: Pick<PierWall, 'plan' | 'thickness'>; cover: number; adopted: WallAdopted }
export interface ZoneBars { column: ColumnDemand; corners: P[]; adopted: ColumnAdopted; cover: number; aggregate?: number }

/** A column zone's bars in plan, m, with their diameters. */
export function zoneBarsInPlan(z: ZoneBars): Array<P & { dia: number }> {
  const p = planOf(z.column);
  const lb = Math.hypot(...p.ey) || 1, lh = Math.hypot(...p.ez) || 1;
  return columnLayout(z.column, z.adopted, z.cover, z.aggregate).bars.map((b) => ({
    x: p.x + (b.x * p.ey[0]) / lb + (b.y * p.ez[0]) / lh, y: p.y + (b.x * p.ey[1]) / lb + (b.y * p.ez[1]) / lh, dia: b.dia,
  }));
}

/** A wall's vertical bars in plan, m, with their diameters. */
export function legBarsInPlan(l: LegBars): Array<P & { dia: number; boundary: boolean }> {
  const { u, n, mid, L } = unit(l.wall);
  const own = wallVerticalBars(L, l.wall.thickness, l.cover, l.adopted);
  return own.map((b) => ({ x: mid.x + b.x * u.x + b.y * n.x, y: mid.y + b.x * u.y + b.y * n.y, dia: b.boundary ? l.adopted.boundary!.diameter : l.adopted.vertical.diameter, boundary: !!b.boundary }));
}

/** The pier's bars about its centroid: the columns' and the walls' outside the columns, a wall bar dropped where another already stands. */
export function pierBars(pier: Pick<Pier, 'centroid'>, legs: readonly LegBars[], zones: readonly ZoneBars[]): Bar[] {
  const placed: Array<P & { dia: number }> = zones.flatMap(zoneBarsInPlan);
  for (const l of legs) for (const b of legBarsInPlan(l)) {
    if (zones.some((z) => insideConvex(b, z.corners))) continue;
    if (placed.some((q) => Math.hypot(q.x - b.x, q.y - b.y) < (q.dia + b.dia) / 2000)) continue;
    placed.push(b);
  }
  return placed.map((b) => ({ x: b.x - pier.centroid.x, y: b.y - pier.centroid.y, area: barArea(b.dia) * 1e-4 }));
}

/**
 * Where a pier's bars stand in plan, as `pierBars` keeps them, the thickest first, each with the
 * way in that a dowel from its footing is cranked to lap beside it: a column's bar as in a column,
 * a wall's toward its middle plane, a single curtain's toward the wall's middle.
 */
export function pierDowelPlaces(legs: readonly (LegBars & { key?: string })[], zones: readonly ZoneBars[]): Array<P & { dia: number; n: [number, number]; leg?: string; along?: number }> {
  const placed: Array<P & { dia: number; n: [number, number]; leg?: string; along?: number }> = zones.flatMap((z) => {
    const p = planOf(z.column), lb = Math.hypot(...p.ey) || 1, lh = Math.hypot(...p.ez) || 1;
    return columnLayout(z.column, z.adopted, z.cover, z.aggregate).bars.map((b) => {
      const m = inwardOf(b, z.column), nx = (m[0] * p.ey[0]) / lb + (m[1] * p.ez[0]) / lh, ny = (m[0] * p.ey[1]) / lb + (m[1] * p.ez[1]) / lh, l = Math.hypot(nx, ny) || 1;
      return { x: p.x + (b.x * p.ey[0]) / lb + (b.y * p.ez[0]) / lh, y: p.y + (b.x * p.ey[1]) / lb + (b.y * p.ez[1]) / lh, dia: b.dia, n: [nx / l, ny / l] as [number, number] };
    });
  });
  for (const l of legs) {
    const { u, n, mid } = unit(l.wall);
    for (const b of legBarsInPlan(l)) {
      if (zones.some((z) => insideConvex(b, z.corners))) continue;
      if (placed.some((q) => Math.hypot(q.x - b.x, q.y - b.y) < (q.dia + b.dia) / 2000)) continue;
      const across = (b.x - mid.x) * n.x + (b.y - mid.y) * n.y, along = (b.x - mid.x) * u.x + (b.y - mid.y) * u.y;
      const dir: [number, number] = Math.abs(across) > 1e-4 ? [-Math.sign(across) * n.x, -Math.sign(across) * n.y] : [-(Math.sign(along) || 1) * u.x, -(Math.sign(along) || 1) * u.y];
      placed.push({ x: b.x, y: b.y, dia: b.dia, n: dir, along, ...(l.key ? { leg: l.key } : {}) });
    }
  }
  return placed.map((b, i) => ({ b, i })).sort((p, q) => q.b.dia - p.b.dia || p.i - q.i).map((x) => x.b);
}

/** Demand over capacity of each combination on the whole section: the axial limits, then φMn along the demand's own moment direction at its axial load. */
export function checkPier(pier: Pick<Pier, 'outline' | 'centroid'>, bars: readonly Bar[], mat: Materials, combos: readonly PierCombo[], column?: ColumnDemand): PierCheck {
  const shift = (p: P) => ({ x: p.x - pier.centroid.x, y: p.y - pier.centroid.y });
  const outline = { kind: 'polygon' as const, outer: pier.outline.outer.map(shift), holes: pier.outline.holes.map((h) => h.map(shift)) };
  const material = { fc: mat.fc, fy: mat.fy, edition: CIRSOC201_DESIGN_EDITION };
  const ratios = withSection(outline, bars, material, (s) => {
    const info = s.info();
    const capacity = wallMoment(column, outline, bars, material, (n, mx, my) => s.momentCapacityAtAxial(n, mx, my));
    return combos.map((k) => {
      if (k.n > info.phiPnMax) return k.n / Math.max(info.phiPnMax, 1e-9);
      if (k.n < info.phiPntMax) return k.n / Math.min(info.phiPntMax, -1e-9);
      const m = Math.hypot(k.mx, k.my);
      if (m < 1e-6) return k.n > 0 ? k.n / Math.max(info.phiPnMax, 1e-9) : k.n / Math.min(info.phiPntMax, -1e-9);
      const phiMn = capacity(k.n, k.mx, k.my);
      return phiMn !== undefined && phiMn > 1e-9 ? m / phiMn : Number.POSITIVE_INFINITY;
    });
  });
  const worst = ratios.reduce((w, x, i) => (x > ratios[w]! ? i : w), 0);
  const ratio = Math.max(0, ...ratios);
  return { ratios, ratio, ok: ratios.length > 0 && ratio <= 1 + 1e-6, combo: combos[worst]?.combo ?? '', bars: bars.length, ast: bars.reduce((s, b) => s + b.area, 0) * 1e4, section: { outline, bars, mat: { fc: mat.fc, fy: mat.fy } } };
}

/** The ties a column zone takes: the column's for its thickest bar, at the column's spacing or closer, and the boundary hoops of its walls where closer or thicker. */
export function zoneTies(start: ColumnAdopted, a: ColumnAdopted, d: { b: number; h: number }, c: TransverseList, hoops?: { dia: number; spacing: number }): Pick<ColumnAdopted, 'tieDia' | 'tieSpacing'> {
  const dias = [a.corner, a.dx, a.dy, a.inner?.dia ?? a.corner];
  const tie = Math.max(allowedTie(c, tieDiaFor(Math.max(...dias))) ?? tieDiametersOf(c).at(-1)!, start.tieDia, hoops?.dia ?? 0);
  const limit = roundDown(tieSpacingLimit(Math.min(...dias), tie, Math.min(d.b, d.h)));
  return { tieDia: tie, tieSpacing: Math.round(Math.min(start.tieSpacing, limit, hoops?.spacing ?? Infinity) * 1000) / 1000 };
}

/** Every layout a column zone may grow through from its minimum, in order: each count of bars at each thicker bar of the list, then one bar more on a pair of faces. */
export function zoneCandidates(d: { b: number; h: number }, start: ColumnAdopted, diameters: readonly number[], cover: number, c: TransverseList, hoops?: { dia: number; spacing: number }, aggregate = 0): ColumnAdopted[] {
  const base = Math.max(start.corner, start.dx, start.dy);
  const dias = [...new Set(diameters)].filter((x) => x >= base).sort((p, q) => p - q);
  const fits = (a: ColumnAdopted) => barClearance(d, columnLayout(d, a, cover, aggregate).bars, cover, a.tieDia, (dia) => rowClear(dia, aggregate)).ok;
  const out: ColumnAdopted[] = [];
  let counts: ColumnAdopted | null = start;
  for (let k = 0; counts && k < 8; k++) {
    for (const dia of dias) {
      const raw: ColumnAdopted = { ...counts, corner: dia, dx: dia, dy: dia, ...(counts.inner ? { inner: { ...counts.inner, dia } } : {}) };
      const a = { ...raw, ...zoneTies(start, raw, d, c, hoops) };
      if (fits(a)) out.push(a);
    }
    counts = growColumn(d, counts, cover, base, fits, true, aggregate);
  }
  return out;
}

/** The walls a column zone overlaps, by key, the one it shares most with first. */
export function zoneHosts(corners: readonly P[], walls: readonly PierWall[]): string[] {
  return walls.map((w) => ({ k: w.key, a: overlapArea(corners, wallCorners(w)) })).filter((x) => x.a > 0).sort((p, q) => q.a - p.a).map((x) => x.k);
}
