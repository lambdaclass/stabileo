/**
 * What a level's plan is painted with: the slabs' design moments and use element by element, the
 * moments of their strips, their deflection between nodes, and the soil's pressure under the
 * footings. All of it read from the rows and the results, m and kN.
 */
import { pressureField } from '../engine/foundation/pressure-field';
import { ratioOf } from './types';
import { slabStrips, stripProfile } from './slab-strips';
import { footingCorners } from './footing-overlaps';
import type { PlanBox } from './plan-view';
import { SLAB_FACES, type SlabFace, type SlabRow } from './slab-row';
import type { FootingRow } from './footing-types';
import type { PlanItem } from './structure-plan';

export interface MapCell { box: PlanBox; v: number }
export interface MapPeak { at: [number, number]; v: number; key: string }
export interface MapField { cells: MapCell[]; peaks: MapPeak[]; min: number; max: number }

const centre = (b: PlanBox): [number, number] => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];

function fieldFrom(groups: Array<{ key: string; cells: MapCell[] }>): MapField {
  const cells = groups.flatMap((g) => g.cells);
  const peaks = groups.flatMap(({ key, cells: own }) => {
    const top = own.reduce<MapCell | null>((w, c) => (!w || c.v > w.v ? c : w), null);
    return top && top.v > 1e-9 ? [{ at: centre(top.box), v: top.v, key }] : [];
  });
  let min = Infinity, max = -Infinity;
  for (const c of cells) { if (c.v < min) min = c.v; if (c.v > max) max = c.v; }
  return { cells, peaks, min: cells.length ? min : 0, max: cells.length ? max : 0 };
}

type SlabSource = Pick<SlabRow, 'key' | 'faces' | 'demand'>;

/** A face's design moment in every element of the panels, kN·m/m. */
export const momentField = (rows: readonly SlabSource[], face: SlabFace): MapField => {
  const i = SLAB_FACES.indexOf(face);
  return fieldFrom(rows.map((r) => ({ key: r.key, cells: (r.demand.faceField ?? []).map((c) => ({ box: c.box, v: Math.max(0, c.m[i]!) })) })));
};

/** The most used of the four faces in every element: its moment over the capacity of the bars adopted. */
export const useField = (rows: readonly SlabSource[]): MapField =>
  fieldFrom(rows.map((r) => ({
    key: r.key,
    cells: (r.demand.faceField ?? []).map((c) => ({ box: c.box, v: Math.max(...SLAB_FACES.map((f, i) => (c.m[i]! > 1e-6 ? ratioOf(c.m[i]!, r.faces[f].phiMn) : 0))) })),
  })));

export interface StripDiagram {
  key: string; dir: 'x' | 'y'; layer: 'bottom' | 'top';
  /** Across the strip, m in plan, and its width. */
  at: number; width: number;
  /** The panel's corner along the strip, m in plan. */
  from: number;
  steps: Array<{ from: number; to: number; mu: number }>;
  peak: number; peakAt: number; ratio: number;
}

/** The moment along every 1 m strip of the panels in one direction, bottom and top. */
export function stripDiagrams(rows: readonly SlabSource[], dir: 'x' | 'y'): StripDiagram[] {
  const out: StripDiagram[] = [];
  for (const r of rows) {
    const b = r.demand.bounds;
    if (!b) continue;
    for (const layer of ['bottom', 'top'] as const) {
      const face = `${layer}${dir.toUpperCase()}` as SlabFace;
      for (const s of slabStrips(r, face)) {
        if (!(s.mu > 1e-6)) continue;
        const across = dir === 'x' ? b.y0 : b.x0, from = dir === 'x' ? b.x0 : b.y0;
        out.push({ key: r.key, dir, layer, at: across + (s.from + s.to) / 2, width: s.to - s.from, from, steps: stripProfile(r, face, s), peak: s.mu, peakAt: from + s.at, ratio: s.ratio });
      }
    }
  }
  return out;
}

/** A strip's moment as a stepped outline in plan, `perUnit` m of drawing for each kN·m/m: bottom on the side sagging is drawn, top on the other. */
export function stripOutline(d: StripDiagram, perUnit: number): Array<[number, number]> {
  const side = d.layer === 'bottom' ? -1 : 1, pts: Array<[number, number]> = [];
  const put = (s: number, mu: number) => pts.push(d.dir === 'x' ? [d.from + s, d.at + side * mu * perUnit] : [d.at - side * mu * perUnit, d.from + s]);
  if (!d.steps.length) return pts;
  put(d.steps[0]!.from, 0);
  for (const s of d.steps) { put(s.from, s.mu); put(s.to, s.mu); }
  put(d.steps[d.steps.length - 1]!.to, 0);
  return pts;
}

/** The lines two columns or more stand on across one direction of the plan (0: their x), m, for a model with no axes of its own. */
export function columnLines(items: readonly PlanItem[], dir: 0 | 1, together = 0.05): number[] {
  const at = items.flatMap((it) => (it.kind === 'column' ? [it.at[dir]] : [])).sort((p, q) => p - q);
  const groups: number[][] = [];
  for (const x of at) { const g = groups[groups.length - 1]; if (g && x - g[0]! <= together) g.push(x); else groups.push([x]); }
  return groups.filter((g) => g.length > 1).map((g) => g.reduce((s, x) => s + x, 0) / g.length);
}

export interface FootingOnPlan { row: FootingRow; box: PlanBox }

export const footingsOnPlan = (rows: readonly FootingRow[]): FootingOnPlan[] => rows.filter((r) => r.B > 0 && r.L > 0).map((row) => {
  const c = footingCorners(row), xs = c.map((p) => p.x), ys = c.map((p) => p.y);
  return { row, box: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } };
});

/** The service pressure under a footing on an n × n grid, kPa, by the plane its bearing check was read on; none under a pile cap or where it overturns. */
export function pressureCells({ row, box }: FootingOnPlan, n = 14): MapCell[] {
  const s = row.bearing;
  if (!s || s.overturns || row.cap || !(s.qMean > 0)) return [];
  const N = s.qMean * row.B * row.L, f = pressureField(row.B, row.L, N, N * s.ex, N * s.ey);
  const dx = row.B / n, dy = row.L / n, out: MapCell[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = f.at(-row.B / 2 + (i + 0.5) * dx, -row.L / 2 + (j + 0.5) * dy);
    if (v > 0) out.push({ box: { x0: box.x0 + i * dx, x1: box.x0 + (i + 1) * dx, y0: box.y0 + j * dy, y1: box.y0 + (j + 1) * dy }, v });
  }
  return out;
}

export function pressureMap(rows: readonly FootingRow[]): MapField {
  const on = footingsOnPlan(rows), m = fieldFrom(on.map((f) => ({ key: f.row.key, cells: pressureCells(f) })));
  const peaks = on.flatMap((f): MapPeak[] => (f.row.bearing && !f.row.cap && Number.isFinite(f.row.bearing.qMax) ? [{ key: f.row.key, v: f.row.bearing.qMax, at: centre(f.box) }] : []));
  return { ...m, peaks, max: Math.max(m.max, ...peaks.map((p) => p.v)) };
}

/** The scale a field is painted on, from zero where it is the same everywhere; none where it has nothing. */
export function fieldRange(f: MapField): readonly [number, number] | null {
  if (!f.cells.length || !(f.max > 0)) return null;
  return f.max - f.min > 1e-6 * f.max ? [f.min, f.max] : [0, f.max];
}

export interface MapTriangle { p: [[number, number], [number, number], [number, number]]; v: [number, number, number] }

const FIELD_DP = 1000;
const n3 = (v: number) => Math.round(v * FIELD_DP) / FIELD_DP;

export const bandOf = (v: number, min: number, max: number, n: number): number =>
  (max - min > 1e-12 ? Math.min(n - 1, Math.max(0, Math.floor(((v - min) / (max - min)) * n))) : 0);

/** The cells of each of `n` equal bands of [min, max] as one SVG path per band, in plan metres. */
export function cellBands(cells: readonly MapCell[], min: number, max: number, n: number): string[] {
  const out: string[][] = Array.from({ length: n }, () => []);
  for (const { box: b, v } of cells) out[bandOf(v, min, max, n)]!.push(`M${n3(b.x0)} ${n3(b.y0)}H${n3(b.x1)}V${n3(b.y1)}H${n3(b.x0)}Z`);
  return out.map((p) => p.join(''));
}

function clip(poly: Array<[number, number, number]>, at: number, keepAbove: boolean): Array<[number, number, number]> {
  const inside = (p: [number, number, number]) => (keepAbove ? p[2] >= at : p[2] <= at);
  const out: Array<[number, number, number]> = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    if (inside(p)) out.push(p);
    if (inside(p) !== inside(q)) { const t = (at - p[2]) / (q[2] - p[2]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, at]); }
  });
  return out;
}

/** The part of each triangle between the limits of each of `n` equal bands, linear between its nodes, one SVG path per band. */
export function triangleBands(tris: readonly MapTriangle[], min: number, max: number, n: number): string[] {
  const out: string[][] = Array.from({ length: n }, () => []), step = (max - min) / n;
  for (const { p, v } of tris) {
    const first = bandOf(Math.min(...v), min, max, n), last = bandOf(Math.max(...v), min, max, n);
    for (let b = first; b <= last; b++) {
      let poly = p.map((q, i) => [q[0], q[1], v[i]!] as [number, number, number]);
      if (b > first) poly = clip(poly, min + b * step, true);
      if (b < last) poly = clip(poly, min + (b + 1) * step, false);
      if (poly.length >= 3) out[b]!.push(`M${poly.map((q) => `${n3(q[0])} ${n3(q[1])}`).join('L')}Z`);
    }
  }
  return out.map((p) => p.join(''));
}

/** The triangles of a shell of three or four nodes; empty where a node has no value. */
export function shellTriangles(nodes: ReadonlyArray<{ x: number; y: number } | undefined>, values: ReadonlyArray<number | undefined>): MapTriangle[] {
  if (nodes.some((q) => !q) || values.some((v) => v === undefined || !Number.isFinite(v))) return [];
  const tri = (a: number, b: number, c: number): MapTriangle => ({ p: [a, b, c].map((i) => [nodes[i]!.x, nodes[i]!.y]) as MapTriangle['p'], v: [values[a]!, values[b]!, values[c]!] });
  return nodes.length === 4 ? [tri(0, 1, 2), tri(0, 2, 3)] : nodes.length === 3 ? [tri(0, 1, 2)] : [];
}
