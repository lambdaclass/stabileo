/** A slab strip cut from edge to edge of its level and read as a continuous beam: its supports, the design moments of both faces, what each panel's mesh carries and the bars that cross it. */
import { slabStrips, stripProfile, type StripStep } from './slab-strips';
import type { LevelPlan, SlabPackage, SupportKind } from './slab-plan';
import type { SlabFace, SlabRow } from './slab-row';

export type StripRow = Pick<SlabRow, 'key' | 'name' | 'faces' | 'demand' | 'h'>;
export interface StripPeak { x: number; mu: number; ratio: number }
export interface StripSpan {
  key: string; name: string; from: number; to: number; h: number;
  bottom: StripStep[]; top: StripStep[];
  phiMn: { bottom: number; top: number };
  peak: { bottom: StripPeak | null; top: StripPeak | null };
}
export interface StripSection {
  dir: 'x' | 'y'; at: number; from: number; to: number;
  spans: StripSpan[];
  supports: Array<{ at: number; half: number; kind: SupportKind }>;
  bars: SlabPackage[];
  mMax: number; ratio: number;
}

const TOL = 0.05;

export function stripSection(rows: readonly StripRow[], plan: Pick<LevelPlan, 'supports' | 'packages' | 'columns'> | undefined, dir: 'x' | 'y', at: number): StripSection | null {
  const D = dir.toUpperCase();
  const spans = rows.flatMap((r): StripSpan[] => {
    const b = r.demand.bounds;
    if (!b) return [];
    const [a0, a1, c0, c1] = dir === 'x' ? [b.x0, b.x1, b.y0, b.y1] : [b.y0, b.y1, b.x0, b.x1];
    if (at < c0 - 1e-6 || at >= c1 - 1e-6) return [];
    const read = (layer: 'bottom' | 'top') => {
      const face = `${layer}${D}` as SlabFace, strip = slabStrips(r, face).find((s) => at - c0 >= s.from - 1e-6 && at - c0 < s.to - 1e-6);
      const steps = strip ? stripProfile(r, face, strip).map((s) => ({ from: a0 + s.from, to: a0 + s.to, mu: s.mu })) : [];
      return { steps, peak: strip && strip.mu > 1e-6 ? { x: a0 + strip.at, mu: strip.mu, ratio: strip.ratio } : null, phiMn: r.faces[face].phiMn };
    };
    const lo = read('bottom'), up = read('top');
    return [{ key: r.key, name: r.name, from: a0, to: a1, h: r.h, bottom: lo.steps, top: up.steps, phiMn: { bottom: lo.phiMn, top: up.phiMn }, peak: { bottom: lo.peak, top: up.peak } }];
  }).sort((p, q) => p.from - q.from);
  if (!spans.length) return null;
  const from = spans[0]!.from, to = Math.max(...spans.map((s) => s.to));
  const supports = (plan?.supports ?? [])
    .filter((s) => s.dir === dir && s.kind !== 'free' && s.kind !== 'joint' && at >= s.from - TOL && at <= s.to + TOL && s.at >= from - TOL && s.at <= to + TOL)
    .map((s) => ({ at: s.at, half: s.half, kind: s.kind }))
    .sort((p, q) => p.at - q.at)
    .filter((s, i, all) => i === 0 || s.at - all[i - 1]!.at > TOL);
  const bars = (plan?.packages ?? []).filter((p) => p.dir === dir && p.kind !== 'corner' && p.kind !== 'integrity' && at >= p.band.from - 1e-6 && at <= p.band.to + 1e-6);
  const peaks = spans.flatMap((s) => [s.peak.bottom, s.peak.top].filter((p): p is StripPeak => !!p));
  return { dir, at, from, to, spans, supports, bars, mMax: Math.max(0, ...peaks.map((p) => p.mu)), ratio: Math.max(0, ...peaks.map((p) => p.ratio)) };
}
