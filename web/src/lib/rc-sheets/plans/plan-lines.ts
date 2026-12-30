/**
 * What a plan draws of its members once: a beam read element by element as one band from end to
 * end, and a slab's edge once between two panels and not at all inside the beam it rests on.
 */
import type { PlanRect } from '../slab-plan';
import type { Pt } from '../structure-plan';

export interface Band { a: Pt; b: Pt; width: number }

const TOL = 1e-3;
type Span = [number, number];

function union(spans: readonly Span[]): Span[] {
  const out: Span[] = [];
  for (const [p, q] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = out[out.length - 1];
    if (last && p <= last[1] + TOL) last[1] = Math.max(last[1], q);
    else out.push([p, q]);
  }
  return out;
}

const without = (spans: Span[], [p, q]: Span): Span[] =>
  spans.flatMap(([a, b]) => ([[a, Math.min(b, p)], [Math.max(a, q), b]] as Span[]).filter(([u, v]) => v - u > TOL));

/** Bands of one width along one line joined where they touch. */
export function joinBands(bands: readonly Band[]): Band[] {
  const lines = new Map<string, { u: Pt; off: number; width: number; spans: Span[] }>();
  for (const { a, b, width } of bands) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < TOL) continue;
    let u: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    if (u[0] < -1e-9 || (Math.abs(u[0]) <= 1e-9 && u[1] < 0)) u = [-u[0], -u[1]];
    const off = a[1] * u[0] - a[0] * u[1], t = [a, b].map((p) => p[0] * u[0] + p[1] * u[1]).sort((p, q) => p - q) as Span;
    const key = [Math.round(Math.atan2(u[1], u[0]) * 1e4), Math.round(off * 1000), Math.round(width * 1000)].join(':');
    const line = lines.get(key);
    if (line) line.spans.push(t);
    else lines.set(key, { u, off, width, spans: [t] });
  }
  return [...lines.values()].flatMap(({ u, off, width, spans }) => union(spans).map(([p, q]) => {
    const at = (t: number): Pt => [t * u[0] - off * u[1], t * u[1] + off * u[0]];
    return { a: at(p), b: at(q), width };
  }));
}

/** The panels' edges, each once, less what runs inside a band along it or on its side, which the band draws; `outer`, less those between two panels too. */
export function slabEdges(rects: readonly PlanRect[], bands: readonly Band[], outer = false): Array<[Pt, Pt]> {
  const out: Array<[Pt, Pt]> = [];
  for (const k of [0, 1] as const) {
    const edges = new Map<number, { low: Span[]; high: Span[] }>();
    const at = (v: number) => { const key = Math.round(v * 1000), e = edges.get(key) ?? { low: [], high: [] }; edges.set(key, e); return e; };
    for (const r of rects) {
      const [lo, hi, span]: [number, number, Span] = k === 0 ? [r.x0, r.x1, [r.y0, r.y1]] : [r.y0, r.y1, [r.x0, r.x1]];
      at(lo).low.push(span);
      at(hi).high.push(span);
    }
    const beside = bands.filter((b) => Math.abs(b.a[k] - b.b[k]) < TOL);
    for (const [key, { low, high }] of edges) {
      const at = key / 1000;
      const spans = outer ? [...high.reduce(without, union(low)), ...low.reduce(without, union(high))] : [...low, ...high];
      const seen = beside.filter((b) => Math.abs(b.a[k] - at) < b.width / 2 + TOL)
        .reduce((left, b) => without(left, [Math.min(b.a[1 - k]!, b.b[1 - k]!), Math.max(b.a[1 - k]!, b.b[1 - k]!)]), union(spans));
      for (const [p, q] of seen) out.push(k === 0 ? [[at, p], [at, q]] : [[p, at], [q, at]]);
    }
  }
  return out;
}
