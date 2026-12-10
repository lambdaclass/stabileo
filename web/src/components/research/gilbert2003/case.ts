import shared from '../../../../../engine/tests/benchmarks/gilbert_2003.json';
import validation from '../../../../../research/benchmarks/gilbert-2003/VALIDATION.json';
import michell from '../../../../../research/benchmarks/michell-1904/VALIDATION.json';
import { column, interiorPoint, threePoint, type Problem } from '../michell1904/case';

export const benchmark = shared;
export const LIVE_DIVISIONS = [4, 6, 8];
export { threePoint, type Problem };

export type Round = { bars: number; volume: number; worst: number; added: number };
export type Added = { rounds: Round[]; volume: number; forces: number[]; active: number[] };

/** Port of the native member adding: start from neighbouring bars, add those the dual strains beyond 1 + tol (at most one per node, worst first). */
export function memberAdding(p: Problem, tol = shared.strainTolerance): Added | null {
  const start = Math.SQRT2 / Math.round(1 / (p.g.nodes[1][0] - p.g.nodes[0][0])) + 1e-9;
  let active = p.g.bars.map((_, i) => i).filter((i) => p.g.bars[i][2] <= start);
  const cols = p.g.bars.map((bar) => column(p, bar));
  const rounds: Round[] = [];
  for (let round = 0; round < 200; round++) {
    const sub = active.map((i) => cols[i]);
    const out = interiorPoint([...sub, ...sub.map((c) => c.map(([r, v]) => [r, -v] as [number, number]))], p.rhs);
    if (!out) return null;
    const on = new Set(active);
    const strains = p.g.bars.map((_, i) => (on.has(i) ? 0 : Math.abs(cols[i].reduce((s, [r, v]) => s + v * out.y[r], 0))));
    const over = strains.map((s, i) => [s, i] as [number, number]).filter(([s]) => s > 1 + tol).sort((a, b) => b[0] - a[0]);
    const m = active.length;
    const volume = out.x.reduce((s, v) => s + v, 0);
    const worst = Math.max(0, ...strains);
    const added = Math.min(over.length, p.g.nodes.length);
    rounds.push({ bars: m, volume, worst, added });
    if (over.length === 0) {
      const forces = new Array(p.g.bars.length).fill(0);
      active.forEach((i, c) => { forces[i] = (out.x[c] - out.x[m + c]) / p.g.bars[i][2]; });
      return { rounds, volume, forces, active };
    }
    active = [...active, ...over.slice(0, p.g.nodes.length).map(([, i]) => i)];
  }
  return null;
}

/** The full ground structure's least volume, from the native runs of this paper or of Michell's. */
export function fullVolume(divisions: number): number | null {
  const g = validation.observations.runs.find((r) => r.divisionsPerUnit === divisions);
  if (g?.full && typeof g.full === 'object' && 'volume' in g.full) return (g.full as { volume: number }).volume;
  return michell.observations.runs.find((r) => r.divisionsPerUnit === divisions)?.volume ?? null;
}

export const nativeRuns = validation.observations.runs;
