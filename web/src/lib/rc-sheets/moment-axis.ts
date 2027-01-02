import type { Fmt } from './format';
import type { StepGroup } from './types';

/** How far the centroid of a T of web `b` stands above the middle of its depth, m, its flange on top; 0 for a rectangle. */
export function centroidRise(b: number, h: number, flange?: { bf: number; hf: number }): number {
  if (!flange || !(flange.bf > b) || !(flange.hf > 0)) return 0;
  const hf = Math.min(flange.hf, h), wings = (flange.bf - b) * hf;
  return (wings * (h - hf)) / 2 / (b * h + wings);
}

/** A beam's flexure steps, saying after the demand that its moment was taken to mid-depth; unchanged where it is the analysis' own. */
export function withMomentAxis(g: StepGroup, d: { centroidRise?: number[] }, f: Fmt, m = 'Mu', n = 'Pu'): StepGroup {
  if (!d.centroidRise?.length) return g;
  const step = { label: 'rcSheets.s.momentAxis', formula: `${m} = ${m},g + ${n}·e`, value: `e = ${d.centroidRise.map((e) => f(e * 100, 1)).join('; ')} cm` };
  return { ...g, steps: [...g.steps.slice(0, 1), step, ...g.steps.slice(1)] };
}
