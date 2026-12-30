import type { LineLayout } from './beam-line';

/** A value written on a beam's diagram, `side` the way it is drawn: 1 downwards (a moment that pulls the bottom), −1 upwards. */
export interface ChartMark { x: number; v: number; cap: number; side: 1 | -1 }
export interface CapacityLevel { from: number; to: number; v: number }

const NAMED = 0.02;

function greatest<T extends { x: number }>(list: readonly T[], from: number, to: number, value: (e: T) => number): T | undefined {
  return list.filter((e) => e.x >= from - 1e-6 && e.x <= to + 1e-6).reduce<T | undefined>((w, e) => (!w || value(e) > value(w) ? e : w), undefined);
}

/** The largest positive moment of each span and the largest negative one about each support. */
export function momentMarks(line: Pick<LineLayout, 'spans' | 'envelope'>): ChartMark[] {
  const top = Math.max(0, ...line.envelope.flatMap((e) => [e.pos, e.neg]));
  const mids = line.spans.map((s) => (s.x0 + s.x1) / 2), first = line.spans[0]?.x0 ?? 0, last = line.spans.at(-1)?.x1 ?? 0;
  const marks: ChartMark[] = [];
  for (const s of line.spans) {
    const e = greatest(line.envelope, s.x0, s.x1, (q) => q.pos);
    if (e) marks.push({ x: e.x, v: e.pos, cap: e.phiPos, side: 1 });
  }
  for (let j = 0; j <= line.spans.length; j++) {
    const e = greatest(line.envelope, j ? mids[j - 1]! : first, j < mids.length ? mids[j]! : last, (q) => q.neg);
    if (e) marks.push({ x: e.x, v: e.neg, cap: e.phiNeg, side: -1 });
  }
  return marks.filter((m) => m.v > NAMED * top && m.v > 0);
}

/** The largest shear of each half span, read where it is verified. */
export function shearMarks(line: Pick<LineLayout, 'spans' | 'shear'>): ChartMark[] {
  const size = (e: LineLayout['shear'][number]) => Math.max(e.vPos, e.vNeg);
  const top = Math.max(0, ...line.shear.map(size));
  return line.spans.flatMap((s) => {
    const mid = (s.x0 + s.x1) / 2, own = line.shear.filter((e) => e.checked !== false);
    return ([[s.x0, mid], [mid, s.x1]] as const).flatMap(([a, b]): ChartMark[] => {
      const e = greatest(own, a, b, size) ?? greatest(line.shear, a, b, size);
      return e && size(e) > NAMED * top && size(e) > 0 ? [{ x: e.x, v: size(e), cap: e.phiVn, side: e.vPos >= e.vNeg ? -1 : 1 }] : [];
    });
  });
}

/** The stretches over which a capacity holds within `tolerance`, each with the least it falls to. */
export function capacityLevels(stations: ReadonlyArray<{ x: number; v: number }>, tolerance = 0.05): CapacityLevel[] {
  const out: CapacityLevel[] = [];
  let run: (CapacityLevel & { most: number }) | null = null;
  const close = () => { if (run && run.to > run.from + 1e-9) out.push({ from: run.from, to: run.to, v: run.v }); run = null; };
  for (const { x, v } of stations) {
    if (!Number.isFinite(v) || !(v > 0)) { close(); continue; }
    const least: number = run ? Math.min(run.v, v) : v, most: number = run ? Math.max(run.most, v) : v;
    if (run && most - least <= tolerance * most) { run = { from: run.from, to: x, v: least, most }; continue; }
    close();
    run = { from: x, to: x, v, most: v };
  }
  close();
  return out;
}

/** The capacity-design shear of a span along the line: the bars' strength at both ends swaying either way, and gravity falling to nought at midspan. */
export function capacityShearAlong(s: { from: number; to: number; ve: number; vg: number }): Array<{ x: number; v: number }> {
  return [{ x: s.from, v: s.ve }, { x: (s.from + s.to) / 2, v: s.ve - s.vg }, { x: s.to, v: s.ve }];
}
