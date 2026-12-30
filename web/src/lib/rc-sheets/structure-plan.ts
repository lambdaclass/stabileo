/**
 * A level of the beams, the columns or the walls seen from above, in the model's plan coordinates
 * (m, y up): each element where the model has it with its name, its bars in short and its status,
 * over the level's slab outlines and the grid's axes. The workspace draws it and the plans export
 * draws it to scale, both from this.
 */
import { memberOffsetAt } from '../engine/member-offsets';
import { planAxes, planTurn, type PlanAxes } from '../engine/section-in-plan';
import { centimetres } from './format';
import { columnSection } from './drawing';
import { lineSupports } from './line-geometry';
import { stirrupsLabel } from './bars';
import { lineRowStatus, type LineLayout } from './beam-line';
import type { BeamRow } from './beam-row';
import { tieLabel, type ColumnRow } from './column-row';
import type { WallRow } from './wall-row';
import type { LevelPlan, PlanRect } from './slab-plan';
import type { Box } from './slab-plan-labels';
import type { CheckLine, ColumnAdopted, RowStatus } from './types';
import { verticalLevels } from './vertical-list';

export type Pt = [number, number];
export type StructureFamily = 'beam' | 'column' | 'wall' | 'vertical';
export const STRUCTURE_FAMILIES: readonly StructureFamily[] = ['beam', 'vertical'];
export type PlanStatus = RowStatus;

interface ItemBase { key: string; name: string; status: PlanStatus; bars: string; check?: CheckLine; notVerified?: boolean }

/** A line of beams: each span from axis to axis with its width, where a bar is cut, and a tick across the beam where bars are lapped, m in plan. */
export interface PlanBeamItem extends ItemBase { kind: 'beam'; spans: Array<{ a: Pt; b: Pt; width: number }>; cuts: Pt[]; splices: Array<[Pt, Pt]> }
/** A column cut at its base: its outline and bars turned as the model turns it. */
export interface PlanColumnItem extends ItemBase { kind: 'column'; at: Pt; rotDeg: number; b: number; h: number; outline: Pt[]; rebars: Array<{ at: Pt; dia: number }>; /** Where its stack's fixed point puts it (`fixed-points.ts`). */ fixed?: import('./fixed-points').ColumnFixed }
export interface PlanWallItem extends ItemBase { kind: 'wall'; a: Pt; b: Pt; thickness: number; outline: Pt[] }
export type PlanItem = PlanBeamItem | PlanColumnItem | PlanWallItem;

export interface PlanAxisLine { name: string; a: Pt; b: Pt }

export interface StructurePlan {
  family: StructureFamily;
  level: string;
  items: PlanItem[];
  /** The rows of the level the model gave no place for. */
  unplaced: string[];
  slabs: PlanRect[];
  axes: PlanAxisLine[];
  bounds: Box;
}

export interface StructureModel {
  nodes: ReadonlyMap<number, { x: number; y: number; z?: number }>;
  elements: ReadonlyMap<number, { nodeI: number; nodeJ: number; sectionId: number; rollAngle?: number; type?: string; offset?: unknown }>;
  sections?: ReadonlyMap<number, { rotation?: number }>;
  axes?: readonly GridAxis[];
}

export interface StructureRows { line: LineLayout[]; beam: BeamRow[]; column: ColumnRow[]; wall: WallRow[]; slabPlan: Pick<LevelPlan, 'level' | 'panels'>[] }

/** The check that decides a member's status: the worst failing one, else the one nearest its capacity. */
export function governingCheck(checks: readonly CheckLine[]): CheckLine | undefined {
  const failing = checks.filter((c) => !c.ok);
  const pool = failing.length ? failing : checks.filter((c) => c.ratio !== undefined);
  const r = (c: CheckLine) => (c.ratio === undefined ? (c.ok ? -1 : Infinity) : Number.isFinite(c.ratio) ? c.ratio : Infinity);
  return pool.reduce<CheckLine | undefined>((best, c) => (!best || r(c) > r(best) ? c : best), undefined);
}

const groupCount = (bars: ReadonlyArray<{ dia: number }>): string => {
  const by = new Map<number, number>();
  for (const b of bars) by.set(b.dia, (by.get(b.dia) ?? 0) + 1);
  return [...by].sort((p, q) => q[0] - p[0]).map(([d, n]) => `${n}Ø${d}`).join(' + ');
};

/** "3Ø16 / 2Ø12 · Ø8 c/15": the bottom run, the top run and the stirrups. */
export function lineBarsShort(line: Pick<LineLayout, 'adopted'>): string {
  const a = line.adopted;
  const st = [...new Set((a.stirrups ?? []).map((s) => stirrupsLabel(s)))];
  return `${a.bottom.count}Ø${a.bottom.dia} / ${a.top.count}Ø${a.top.dia}${st.length ? ` · ${st.join(' / ')}` : ''}`;
}

/** "8Ø16 · Ø8 c/15": every bar of the section by diameter, and the ties. */
export function columnBarsShort(row: Pick<ColumnRow, 'b' | 'h' | 'cover'> & { adopted: ColumnAdopted }): string {
  const a = row.adopted;
  return `${groupCount(columnSection(row.b, row.h, row.cover, a).bars)} · ${tieLabel(a)}`;
}

/** "Ø10 c/20 · Ø8 c/20 (2×)": verticals, horizontals, curtains and edge bars. */
export function wallBarsShort(row: Pick<WallRow, 'adopted'>): string {
  const a = row.adopted;
  const edge = a.boundary && a.boundary.count > 0 ? ` + ${a.boundary.count}Ø${a.boundary.diameter}` : '';
  return `V Ø${a.vertical.diameter} c/${centimetres(a.vertical.spacing)} · H Ø${a.horizontal.diameter} c/${centimetres(a.horizontal.spacing)} (${a.curtains}×)${edge}`;
}

const rotate = ([u, v]: Pt, deg: number): Pt => {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return [u * c - v * s, u * s + v * c];
};
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];

/** A b × h section centred on `at`, its depth h along x before it is turned `rotDeg` counter-clockwise. */
export function sectionOutline(at: Pt, b: number, h: number, rotDeg: number): Pt[] {
  return ([[-h / 2, -b / 2], [h / 2, -b / 2], [h / 2, b / 2], [-h / 2, b / 2]] as Pt[]).map((p) => add(at, rotate(p, rotDeg)));
}

/** A disc of diameter D centred on `at`. */
export const discOutline = (at: Pt, D: number, sides = 48): Pt[] =>
  Array.from({ length: sides }, (_, i) => [at[0] + (D / 2) * Math.cos((2 * Math.PI * i) / sides), at[1] + (D / 2) * Math.sin((2 * Math.PI * i) / sides)]);

/** The band of width `t` along a–b. */
export function bandOutline(a: Pt, b: Pt, t: number): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * t / 2, ny = (dx / L) * t / 2;
  return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
}

const statusOf = (s: string): PlanStatus => (s === 'fail' || s === 'warn' || s === 'ok' ? s : 'none');

const UNTURNED = { rotDeg: 0, axes: { b: [0, -1], h: [1, 0] } as PlanAxes };

function columnTurn(m: StructureModel, node: number): { rotDeg: number; axes: PlanAxes } {
  const p = m.nodes.get(node);
  if (!p) return UNTURNED;
  for (const e of m.elements.values()) {
    if (e.type === 'truss' || (e.nodeI !== node && e.nodeJ !== node)) continue;
    const q = m.nodes.get(e.nodeI === node ? e.nodeJ : e.nodeI);
    if (q && Math.hypot(q.x - p.x, q.y - p.y) < 1e-3 && (q.z ?? 0) > (p.z ?? 0)) {
      const [a, b] = e.nodeI === node ? [p, q] : [q, p];
      return { rotDeg: planTurn(e, a, b, m.sections), axes: planAxes(e, a, b, m.sections) };
    }
  }
  return UNTURNED;
}

/** Where a beam's axis stands at one of its nodes, the offset of the member ending there taken in. */
function standsAt(m: StructureModel, member: string | undefined, node: number | undefined): Pt | null {
  const p = node === undefined ? undefined : m.nodes.get(node), e = member?.startsWith('e') ? m.elements.get(Number(member.slice(1))) : undefined;
  if (!p || node === undefined) return null;
  const o = e?.offset ? memberOffsetAt(e as never, node, m.nodes, m.sections) : { x: 0, y: 0 };
  return [p.x + o.x, p.y + o.y];
}

function beamItems(rows: StructureRows, level: string, m: StructureModel, unplaced: string[]): PlanBeamItem[] {
  const out: PlanBeamItem[] = [];
  for (const line of rows.line.filter((l) => (l.level ?? '') === level)) {
    const spans = rows.beam.filter((r) => r.demand.line?.group === line.group).sort((p, q) => (p.demand.line?.index ?? 0) - (q.demand.line?.index ?? 0));
    const axes = lineSupports(line);
    const drawn = spans.map((r) => {
      const from = standsAt(m, r.demand.memberKeys?.[0], r.demand.line?.startNode), to = standsAt(m, r.demand.memberKeys?.at(-1), r.demand.line?.endNode);
      return from && to ? { a: from, b: to, width: r.b } : null;
    });
    if (!drawn.length || drawn.some((d) => !d)) { unplaced.push(line.key); continue; }
    const placed = drawn as Array<{ a: Pt; b: Pt; width: number }>;
    const spanAt = (x: number) => { const i = axes.slice(1).findIndex((v) => x <= v + 1e-9); return Math.min(placed.length - 1, i < 0 ? placed.length - 1 : i); };
    const along = (x: number): Pt => {
      const k = spanAt(x);
      const x0 = axes[k] ?? 0, x1 = axes[k + 1] ?? x0 + 1, t = x1 > x0 ? Math.max(0, Math.min(1, (x - x0) / (x1 - x0))) : 0;
      const s = placed[k]!;
      return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t];
    };
    const across = (x: number): [Pt, Pt] => {
      const s = placed[spanAt(x)]!, p = along(x), L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1, h = 0.6 * s.width;
      const n: Pt = [(-(s.b[1] - s.a[1]) / L) * h, ((s.b[0] - s.a[0]) / L) * h];
      return [[p[0] - n[0], p[1] - n[1]], [p[0] + n[0], p[1] + n[1]]];
    };
    const checks = [...line.verifications, ...spans.flatMap((r) => r.verifications)];
    out.push({
      kind: 'beam', key: line.key, name: line.name, status: statusOf(lineRowStatus(line, spans)), bars: lineBarsShort(line),
      check: governingCheck(checks), spans: placed, cuts: line.cutoffs.filter((c) => c.legality !== 'illegal').map((c) => along(c.x)), splices: line.splices.map((sp) => across(sp.x)),
    });
  }
  return out;
}

function columnItems(rows: StructureRows, level: string, m: StructureModel, unplaced: string[]): PlanColumnItem[] {
  const out: PlanColumnItem[] = [];
  for (const r of rows.column.filter((c) => (c.level ?? '') === level)) {
    const node = r.demand.nodes?.bottom, p = node !== undefined ? m.nodes.get(node) : undefined;
    if (!p || node === undefined) { unplaced.push(r.key); continue; }
    const at: Pt = [p.x, p.y], { rotDeg, axes } = columnTurn(m, node);
    const barAt = (u: number, v: number): Pt => [at[0] + axes.b[0] * u + axes.h[0] * v, at[1] + axes.b[1] * u + axes.h[1] * v];
    const rebars = columnSection(r.b, r.h, r.cover, r.adopted, { aggregate: r.aggregate }).bars.map((x) => ({ at: barAt(x.x - r.b / 2, x.y - r.h / 2), dia: x.dia }));
    out.push({ kind: 'column', key: r.key, name: r.name, status: statusOf(r.status), bars: columnBarsShort(r), check: governingCheck(r.verifications), at, rotDeg, b: r.b, h: r.h, outline: r.demand.round ? discOutline(at, r.b) : sectionOutline(at, r.b, r.h, rotDeg), rebars });
  }
  return out;
}

function wallItems(rows: StructureRows, level: string, unplaced: string[]): PlanWallItem[] {
  const out: PlanWallItem[] = [];
  for (const r of rows.wall.filter((w) => (w.level ?? '') === level)) {
    const pl = r.demand.plan;
    if (!pl) { unplaced.push(r.key); continue; }
    const a: Pt = [pl.x1, pl.y1], b: Pt = [pl.x2, pl.y2];
    out.push({ kind: 'wall', key: r.key, name: r.name, status: statusOf(r.status), bars: wallBarsShort(r), check: governingCheck(r.verifications), a, b, thickness: r.thickness, outline: bandOutline(a, b, r.thickness) });
  }
  return out;
}

export function itemPoints(it: PlanItem): Pt[] {
  if (it.kind === 'beam') return it.spans.flatMap((s) => bandOutline(s.a, s.b, s.width));
  return it.outline;
}

/** The levels a family's rows stand on, in the order the list gives them. */
export function familyLevels(family: StructureFamily, rows: Pick<StructureRows, 'line' | 'column' | 'wall'>): string[] {
  if (family === 'vertical') return verticalLevels(rows.column, rows.wall);
  const list: ReadonlyArray<{ level?: string }> = family === 'beam' ? rows.line : family === 'column' ? rows.column : rows.wall;
  return [...new Set(list.map((r) => r.level ?? ''))];
}

export interface GridAxis { name: string; axis: 'x' | 'y'; at: number }

/** The grid's axes over what a plan draws, run 1 m past it at both ends, and the bounds they take it to. */
export function gridLines(grid: readonly GridAxis[], inner: Box, reach = 1): { axes: PlanAxisLine[]; bounds: Box } {
  const axes: PlanAxisLine[] = grid.filter((x) => (x.axis === 'x' ? x.at >= inner.x0 - reach && x.at <= inner.x1 + reach : x.at >= inner.y0 - reach && x.at <= inner.y1 + reach)).map((x) => (x.axis === 'x'
    ? { name: x.name, a: [x.at, inner.y0 - reach] as Pt, b: [x.at, inner.y1 + reach] as Pt }
    : { name: x.name, a: [inner.x0 - reach, x.at] as Pt, b: [inner.x1 + reach, x.at] as Pt }));
  const ends = axes.flatMap((x) => [x.a, x.b]), xs = [inner.x0, inner.x1, ...ends.map((p) => p[0])], ys = [inner.y0, inner.y1, ...ends.map((p) => p[1])];
  return { axes, bounds: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } };
}

/** The plan of one family on one level, over its level's slabs. Axes run 1 m past what is drawn at both ends. */
export function structurePlan(family: StructureFamily, level: string, rows: StructureRows, m: StructureModel): StructurePlan {
  const unplaced: string[] = [];
  const items: PlanItem[] = family === 'beam' ? beamItems(rows, level, m, unplaced)
    : family === 'vertical' ? [...wallItems(rows, level, unplaced), ...columnItems(rows, level, m, unplaced)]
    : family === 'column' ? columnItems(rows, level, m, unplaced) : wallItems(rows, level, unplaced);
  const slabs = rows.slabPlan.find((p) => p.level === level && p.panels.length)?.panels.map((p) => p.rect) ?? [];
  const pts = [...items.flatMap(itemPoints), ...slabs.flatMap((r) => [[r.x0, r.y0], [r.x1, r.y1]] as Pt[])];
  const inner: Box = pts.length
    ? { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) }
    : { x0: 0, y0: 0, x1: 1, y1: 1 };
  const { axes, bounds } = gridLines(m.axes ?? [], inner);
  return { family, level, items, unplaced, slabs, axes, bounds };
}

/** The length of a scale bar: 1, 2 or 5 times a power of ten metres, at least `minPx` long at `pxPerM`. */
export function scaleBarLength(pxPerM: number, minPx = 60): number {
  const target = minPx / Math.max(pxPerM, 1e-9);
  const p = 10 ** Math.floor(Math.log10(target));
  return [1, 2, 5, 10].map((f) => f * p).find((v) => v >= target - 1e-12)!;
}
