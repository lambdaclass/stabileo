import type { PlanDir } from './slab-plan';

/** An opening's outline in plan, m. */
export type Outline = ReadonlyArray<{ x: number; y: number }>;
type Span = [number, number];

const STEP = 0.005;
const along = (p: { x: number; y: number }, d: PlanDir) => (d === 'x' ? p.x : p.y);
const across = (p: { x: number; y: number }, d: PlanDir) => (d === 'x' ? p.y : p.x);

/** What openings leave out of a strip `half` wide on each side of a bar that lies along `d` at `v`, m along `d`. */
export function cutsAlong(openings: readonly Outline[], d: PlanDir, v: number, half: number): Span[] {
  return openings.flatMap((hole) => {
    const inside = (p: { x: number; y: number }) => Math.abs(across(p, d) - v) < half - 1e-9;
    const at = hole.filter(inside).map((p) => along(p, d));
    hole.forEach((a, i) => {
      const b = hole[(i + 1) % hole.length]!, from = across(a, d) - v, to = across(b, d) - v;
      for (const line of [-half + 1e-9, half - 1e-9]) if ((from - line) * (to - line) < 0) at.push(along(a, d) + ((line - from) / (to - from)) * (along(b, d) - along(a, d)));
    });
    return at.length > 1 ? [[Math.min(...at), Math.max(...at)] as Span] : [];
  });
}

/** A column as the bars through it see it along their direction: the faces it holds the slab between, m. */
export interface Footprint { from: number; to: number }

/** How far a bar at `v` runs before an opening on each side of the column, m along `d`: inside the column it runs on. */
export function clearRun(openings: readonly Outline[], d: PlanDir, v: number, half: number, column: Footprint): Footprint {
  const cuts = cutsAlong(openings, d, v, half);
  return {
    from: Math.max(-Infinity, ...cuts.filter(([p]) => p < column.from - 1e-6).map(([, q]) => Math.min(q, column.from))),
    to: Math.min(Infinity, ...cuts.filter(([, q]) => q > column.to + 1e-6).map(([p]) => Math.max(p, column.to))),
  };
}

/** The stretches of `band` where a bar laid along `d` runs from `from` to `to` with no opening, the widest first. */
export function clearBands(band: Span, clear: (v: number) => boolean): Span[] {
  const n = Math.max(1, Math.ceil((band[1] - band[0]) / STEP)), out: Span[] = [];
  let open: Span | null = null;
  for (let i = 0; i <= n; i++) {
    const v = band[0] + ((band[1] - band[0]) * i) / n;
    if (!clear(v)) { open = null; continue; }
    if (open) open[1] = v; else out.push(open = [v, v]);
  }
  return out.sort((p, q) => q[1] - q[0] - (p[1] - p[0]));
}

/** `count` bars shared out over those stretches, no closer than `pitch`; null where they do not hold them all. */
export function shareOut(bands: readonly Span[], count: number, pitch: number): Array<{ band: Span; count: number }> | null {
  const out: Array<{ band: Span; count: number }> = [];
  let left = count;
  for (const band of bands) {
    const n = Math.min(left, Math.floor((band[1] - band[0]) / pitch + 1e-9) + 1);
    if (n > 0) out.push({ band, count: n });
    left -= n;
    if (!left) return out;
  }
  return null;
}
