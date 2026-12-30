import { barActsAt, type LineLayout } from './beam-line';
import { groupsArea } from './bars';

export type ReadableLine = Pick<LineLayout, 'bars' | 'length' | 'spans' | 'envelope' | 'shear' | 'steel'>;

export interface LineReading {
  x: number;
  span: string;
  fromSupport: number;
  moment?: { pos: number; neg: number; phiPos: number; phiNeg: number };
  shear?: { vu: number; phiVn: number };
  steel: Record<'top' | 'bottom', { provided: number; needed?: number }>;
}

type Side = 'high' | 'low';

/** Where two stations stand at one point, a step in the diagram, `side` says which of them is read. */
export function valueAt<T extends { x: number }>(stations: readonly T[], x: number, of: (s: T) => number, side: Side): number | undefined {
  if (!stations.length) return undefined;
  const pick = side === 'high' ? Math.max : Math.min;
  const near = stations.reduce((d, s) => Math.min(d, Math.abs(s.x - x)), Infinity);
  const outside = x < stations[0]!.x || x > stations[stations.length - 1]!.x;
  if (near < 1e-6 || outside) return pick(...stations.filter((s) => Math.abs(s.x - x) < near + 1e-6).map(of));
  const i = stations.findIndex((s) => s.x > x);
  const a = stations[i - 1]!, b = stations[i]!;
  const va = of(a), vb = of(b);
  if (!Number.isFinite(va) || !Number.isFinite(vb)) return pick(va, vb);
  return va + ((vb - va) * (x - a.x)) / (b.x - a.x);
}

export function readLine(line: ReadableLine, at: number): LineReading | null {
  const spans = line.spans;
  if (!spans.length) return null;
  const x = Math.min(line.length, Math.max(0, at));
  const span = spans.find((s) => x <= s.x1 + 1e-9) ?? spans[spans.length - 1]!;
  const moment = (of: (e: LineLayout['envelope'][number]) => number, side: Side) => valueAt(line.envelope, x, of, side)!;
  const shear = (of: (e: LineLayout['shear'][number]) => number, side: Side) => valueAt(line.shear, x, of, side)!;
  const face = (f: 'top' | 'bottom') => {
    const inside = Math.min(line.length - 1e-6, Math.max(1e-6, x));
    return {
      provided: groupsArea(line.bars.filter((b) => barActsAt(b, f, inside)).map((b) => b.bars)),
      needed: valueAt(line.steel ?? [], x, (s) => s[f].withMin, 'high'),
    };
  };
  return {
    x, span: span.name, fromSupport: x - span.x0,
    ...(line.envelope.length ? { moment: { pos: moment((e) => e.pos, 'high'), neg: moment((e) => e.neg, 'high'), phiPos: moment((e) => e.phiPos, 'low'), phiNeg: moment((e) => e.phiNeg, 'low') } } : {}),
    ...(line.shear.length ? { shear: { vu: Math.max(shear((e) => e.vPos, 'high'), shear((e) => e.vNeg, 'high')), phiVn: shear((e) => e.phiVn, 'low') } } : {}),
    steel: { top: face('top'), bottom: face('bottom') },
  };
}

export function heaviestAt(line: ReadableLine): number {
  let best = 0, x = line.length / 2;
  for (const e of line.envelope) if (Math.max(e.pos, e.neg) > best) { best = Math.max(e.pos, e.neg); x = e.x; }
  return x;
}
