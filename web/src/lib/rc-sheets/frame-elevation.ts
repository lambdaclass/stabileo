/** The frame on one axis of the building seen from the side: its columns, walls and beams at their true size, their bars, and the beams' moment envelope. */
import { lineSupports } from './line-geometry';
import type { BeamRow } from './beam-row';
import type { LineLayout } from './beam-line';
import type { ColumnRow } from './column-row';
import type { PlanItem, PlanStatus, Pt, StructurePlan } from './structure-plan';
import type { WallRow } from './wall-row';

export interface FrameLine { id: string; name: string | null; /** The coordinate the frame lies at, and which: a frame at one x runs along y. */ dir: 'x' | 'y'; at: number }
export interface FrameItem {
  kind: 'column' | 'beam' | 'wall'; key: string; name: string; status: PlanStatus; bars: string;
  /** Closed outlines, m: along the frame and up. */
  outlines: Pt[][];
  /** Where its name stands, and whether it reads upwards. */
  label: Pt; upright: boolean;
}
export interface FrameEnvelope { key: string; points: Array<{ s: number; z: number; pos: number; neg: number }> }
export interface FrameElevation { items: FrameItem[]; envelopes: FrameEnvelope[]; mMax: number; levels: Array<{ name: string; z: number }>; posts: number[]; bounds: { x0: number; y0: number; x1: number; y1: number } }

export interface FrameRows { line: LineLayout[]; beam: BeamRow[]; column: ColumnRow[]; wall: WallRow[] }
export type NodeAt = (id: number) => { x: number; y: number; z: number } | undefined;

/** How far off its axis a member may stand and still be of its frame, m. */
const OFF = 0.3;
const across = (l: FrameLine, p: readonly [number, number]) => p[l.dir === 'x' ? 0 : 1];
const along = (l: FrameLine, p: readonly [number, number]) => p[l.dir === 'x' ? 1 : 0];

const pointsOf = (it: PlanItem): Pt[] => (it.kind === 'column' ? [it.at] : it.kind === 'wall' ? [it.a, it.b] : it.spans.flatMap((s) => [s.a, s.b]));

/** The axes with a frame on them: the grid's, and where it has none, the lines two columns or more stand on. */
export function frameLines(axes: ReadonlyArray<{ name: string; axis: 'x' | 'y'; at: number }>, plans: ReadonlyArray<Pick<StructurePlan, 'items'>>): FrameLine[] {
  const items = plans.flatMap((p) => p.items), out: FrameLine[] = [];
  for (const dir of ['x', 'y'] as const) {
    const own = axes.filter((a) => a.axis === dir).map((a): FrameLine => ({ id: `${dir}:${a.name}`, name: a.name, dir, at: a.at }));
    const stood = new Map<string, Pt>();
    for (const it of items) if (it.kind === 'column') stood.set(it.at.map((v) => v.toFixed(2)).join(), it.at);
    const at = [...stood.values()].map((p) => p[dir === 'x' ? 0 : 1]).sort((p, q) => p - q), groups: number[][] = [];
    for (const v of at) { const g = groups[groups.length - 1]; if (g && v - g[0]! <= OFF) g.push(v); else groups.push([v]); }
    const loose = groups.filter((g) => g.length > 1).map((g) => g.reduce((s, v) => s + v, 0) / g.length)
      .filter((v) => !own.some((l) => Math.abs(l.at - v) <= OFF)).map((v): FrameLine => ({ id: `${dir}=${v.toFixed(2)}`, name: null, dir, at: v }));
    out.push(...[...own, ...loose].filter((l) => items.some((it) => pointsOf(it).every((p) => Math.abs(across(l, p) - l.at) <= OFF))).sort((p, q) => p.at - q.at));
  }
  return out;
}

/** Everything standing on the frame's axis, or run along it, on every storey. */
export function frameElevation(l: FrameLine, plans: ReadonlyArray<Pick<StructurePlan, 'items'>>, rows: FrameRows, nodeAt: NodeAt): FrameElevation {
  const items: FrameItem[] = [], envelopes: FrameEnvelope[] = [], levels = new Map<string, number>();
  const columns = new Map(rows.column.map((r) => [r.key, r])), walls = new Map(rows.wall.map((r) => [r.key, r])), lines = new Map(rows.line.map((r) => [r.key, r]));
  const spansBy = new Map<number, BeamRow[]>();
  for (const r of rows.beam) { const g = r.demand.line?.group; if (g === undefined) continue; const own = spansBy.get(g); if (own) own.push(r); else spansBy.set(g, [r]); }
  const box = (s0: number, s1: number, z0: number, z1: number): Pt[] => [[s0, z0], [s1, z0], [s1, z1], [s0, z1]];
  const base = (it: PlanItem) => ({ key: it.key, name: it.name, status: it.status, bars: it.bars });
  for (const it of plans.flatMap((p) => p.items)) {
    if (!pointsOf(it).every((p) => Math.abs(across(l, p) - l.at) <= OFF)) continue;
    if (it.kind === 'column') {
      const r = columns.get(it.key), lo = nodeAt(r?.demand.nodes?.bottom ?? -1), hi = nodeAt(r?.demand.nodes?.top ?? -1);
      if (!lo || !hi) continue;
      const s = it.outline.map((p) => along(l, p)), s0 = Math.min(...s), s1 = Math.max(...s);
      items.push({ kind: 'column', ...base(it), outlines: [box(s0, s1, lo.z, hi.z)], label: [s1, (lo.z + hi.z) / 2], upright: true });
    } else if (it.kind === 'wall') {
      const r = walls.get(it.key), z = r?.demand.z;
      if (!r || z === undefined) continue;
      const s = [along(l, it.a), along(l, it.b)];
      items.push({ kind: 'wall', ...base(it), outlines: [box(Math.min(...s), Math.max(...s), z, z + r.height)], label: [(s[0]! + s[1]!) / 2, z + r.height / 2], upright: false });
    } else {
      const line = lines.get(it.key);
      if (!line) continue;
      const spans = [...(spansBy.get(line.group) ?? [])].sort((p, q) => (p.demand.line?.index ?? 0) - (q.demand.line?.index ?? 0))
        .flatMap((r) => { const a = nodeAt(r.demand.line?.startNode ?? -1), b = nodeAt(r.demand.line?.endNode ?? -1); return a && b ? [{ a: [along(l, [a.x, a.y]), a.z] as Pt, b: [along(l, [b.x, b.y]), b.z] as Pt, h: r.h }] : []; });
      if (!spans.length || spans.length !== it.spans.length) continue;
      const mid = spans[Math.floor(spans.length / 2)]!;
      items.push({ kind: 'beam', ...base(it), outlines: spans.map((s): Pt[] => [[s.a[0], s.a[1]], [s.b[0], s.b[1]], [s.b[0], s.b[1] - s.h], [s.a[0], s.a[1] - s.h]]), label: [(mid.a[0] + mid.b[0]) / 2, (mid.a[1] + mid.b[1]) / 2], upright: false });
      if (it.spans.length && line.level && !levels.has(line.level)) levels.set(line.level, spans[0]!.a[1]);
      const at = lineSupports(line);
      envelopes.push({
        key: it.key,
        points: line.envelope.map((e) => {
          const i = at.slice(1).findIndex((x) => e.x <= x + 1e-9), k = i < 0 ? spans.length - 1 : Math.min(i, spans.length - 1), s = spans[k]!;
          const x0 = at[k] ?? 0, x1 = at[k + 1] ?? x0 + 1, t = x1 > x0 ? Math.min(1, Math.max(0, (e.x - x0) / (x1 - x0))) : 0;
          return { s: s.a[0] + (s.b[0] - s.a[0]) * t, z: s.a[1] + (s.b[1] - s.a[1]) * t - s.h / 2, pos: e.pos, neg: Math.abs(e.neg) };
        }),
      });
    }
  }
  const pts = items.flatMap((i) => i.outlines.flat());
  const posts = [...new Set(items.filter((i) => i.kind === 'column').map((i) => { const s = i.outlines[0]!.map((p) => p[0]); return Math.round(((Math.min(...s) + Math.max(...s)) / 2) * 100) / 100; }))].sort((p, q) => p - q);
  return {
    items, envelopes, mMax: Math.max(0, ...envelopes.flatMap((e) => e.points.flatMap((p) => [p.pos, p.neg]))),
    levels: [...levels].map(([name, z]) => ({ name, z })).sort((p, q) => p.z - q.z), posts,
    bounds: pts.length ? { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) } : { x0: 0, y0: 0, x1: 1, y1: 1 },
  };
}
