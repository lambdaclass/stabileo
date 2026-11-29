import { bendAngles, developedLength, legLengths, type BarShape } from './shape';

interface Straight { leg: number; first: number; last: number; uAtFirst: number }
interface Lap { x: number; length: number }

function straightRuns(shape: BarShape): Straight[] {
  const radius = (shape.mandrel + shape.dia / 1000) / 2;
  const angles = [0, ...bendAngles(shape), 0];
  const lengths = legLengths(shape);
  const tangents = angles.map(angle => radius * Math.tan(angle / 2));
  const runs: Straight[] = [];
  let u = 0;
  for (const [leg, length] of lengths.entries()) {
    const a = shape.pts[leg]!, b = shape.pts[leg + 1]!;
    const straight = length - tangents[leg]! - tangents[leg + 1]!;
    if (straight < -1e-9) return [];
    if (a[1] === b[1] && b[0] > a[0] && straight > 0) {
      runs.push({ leg, first: a[0] + tangents[leg]!, last: b[0] - tangents[leg + 1]!, uAtFirst: u });
    }
    u += straight + radius * angles[leg + 1]!;
  }
  return runs;
}

export function stockSpliceCentres(shape: BarShape, lap: number, candidates: readonly number[], stock: number, stagger: number, allowed?: readonly { low: number; high: number }[]): number[] {
  const runs = straightRuns(shape);
  const total = developedLength({ ...shape, laps: undefined });
  const reach = lap / 2 + stagger;
  const out: number[] = [];
  let start = 0;
  while (total - start > stock + 1e-9) {
    let preferred: { x: number; u: number } | undefined;
    let fallback: typeof preferred;
    for (const run of runs) {
      const low = Math.max(run.first + reach, run.first + start - run.uAtFirst + reach);
      const high = Math.min(run.last - reach, run.first + start + stock - run.uAtFirst - reach);
      const record = (x: number) => ({ x, u: run.uAtFirst + x - run.first });
      for (const x of candidates) if (x > low && x <= high && (!preferred || x > preferred.x)) preferred = record(x);
      for (const region of allowed ?? [{ low, high }]) {
        const end = Math.min(high, region.high);
        const grid = Math.floor(end / 0.05) * 0.05;
        const x = !allowed || (grid >= region.low && grid > low) ? grid : end;
        if (x > low && x >= region.low && (!fallback || x > fallback.x)) fallback = record(x);
      }
    }
    const best = preferred ?? fallback;
    if (!best || best.u - reach <= start + 1e-6) return [];
    out.push(best.x);
    start = best.u - reach;
  }
  return out;
}

export function stockCutShapes(shape: BarShape, laps: readonly Lap[]): BarShape[] {
  const runs = straightRuns(shape);
  const pieces: BarShape[] = [];
  let from = 0;
  let start = shape.pts[0]!;
  const piece = (pts: BarShape['pts']): BarShape => ({ pts, mandrel: shape.mandrel, dia: shape.dia });
  for (const lap of laps) {
    const left = lap.x - lap.length / 2, right = lap.x + lap.length / 2;
    const run = runs.find(r => left >= r.first && right <= r.last);
    if (!run || (pieces.length && left <= start[0])) throw new Error('rcSheets.bbs.unresolvedCuts');
    const y = shape.pts[run.leg]![1];
    pieces.push(piece([start, ...shape.pts.slice(from + 1, run.leg + 1), [right, y]]));
    from = run.leg;
    start = [left, y];
  }
  pieces.push(piece([start, ...shape.pts.slice(from + 1)]));
  return pieces;
}
