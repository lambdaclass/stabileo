import type { MemberRole } from '../../engine/generators/member-roles';
import type { GeneratorId } from './parametric';

/** A first profile per role, by span and spacing, for the AI to start from and the design to change. */
export function startingProfiles(generator: GeneratorId, p: { spanM?: number; bayM?: number; heightM?: number }): Record<MemberRole, string> {
  const span = p.spanM ?? 12, bay = p.bayM ?? 6, h = p.heightM ?? 6;
  const pick = (v: number, steps: Array<[number, string]>) => steps.find(([max]) => v <= max)?.[1] ?? steps.at(-1)![1];
  return {
    chord: generator === 'footbridge' ? pick(span, [[12, 'IPE 140'], [20, 'IPE 180'], [30, 'IPE 220'], [Infinity, 'IPE 270']]) : pick(span, [[12, 'IPE 100'], [18, 'IPE 120'], [24, 'IPE 140'], [30, 'IPE 160'], [Infinity, 'IPE 200']]),
    post: pick(span, [[18, 'L 50x50x5'], [Infinity, 'L 60x60x6']]),
    diagonal: pick(span, [[18, 'L 50x50x5'], [Infinity, 'L 60x60x6']]),
    rafter: pick(span, [[10, 'IPE 220'], [15, 'IPE 300'], [20, 'IPE 360'], [Infinity, 'IPE 450']]),
    column: pick(Math.max(span / 2.5, h), [[6, 'HEB 160'], [8, 'HEB 200'], [10, 'HEB 240'], [Infinity, 'HEB 300']]),
    beam: generator === 'shed' ? 'IPE 200'
      : generator === 'footbridge' ? pick(bay, [[2, 'IPE 140'], [3, 'IPE 180'], [4, 'IPE 220'], [Infinity, 'IPE 270']])
      : pick(span, [[5, 'IPE 220'], [7, 'IPE 300'], [Infinity, 'IPE 360']]),
    purlin: pick(bay, [[5, 'UPN 100'], [6, 'UPN 120'], [7.5, 'UPN 140'], [Infinity, 'UPN 160']]),
    // Crosses in tension only (`designedAsBuilt`), of angles: a round-bar tie escapes D.1's slenderness limit only with a declared pretension.
    bracing: 'L 50x50x5',
    // A rolled runway beam about span/12 deep (L/10 to L/15), a bracket as heavy as a column head.
    craneBeam: pick(bay, [[5, 'IPE 400'], [6, 'IPE 450'], [7.5, 'IPE 550'], [Infinity, 'IPE 600']]),
    bracket: pick(bay, [[6, 'HEB 200'], [Infinity, 'HEB 260']]),
  };
}
