/** Load combinations as a call gives them, checked against the cases of the model loaded. */
import { ToolRefusal } from './workspace';
import { caseIdOf, checkNewName } from './scope';

export interface GivenCombination { name: string; factors: Array<{ caseId: number; factor: number }> }

export const COMBINATIONS_SCHEMA = { type: 'array', maxItems: 100, items: { type: 'object', properties: { name: { type: 'string' }, factors: { type: 'object', additionalProperties: { type: 'number' } } }, required: ['name', 'factors'] } } as const;

export function parseCombinations(given: unknown): GivenCombination[] {
  const list = (given as Array<{ name: string; factors: Record<string, number> }> | undefined) ?? [];
  if (!list.length) throw new ToolRefusal('No combination was given.');
  if (list.length > 100) throw new ToolRefusal('At most 100 combinations.');
  const parsed = list.map((c) => ({ name: String(c.name), factors: Object.entries(c.factors ?? {}).map(([k, f]) => ({ caseId: caseIdOf(k), factor: Number(f) })) }));
  for (const c of parsed) {
    if (!c.factors.length) throw new ToolRefusal(`Combination "${c.name}" has no factors.`);
    if (c.factors.some((f) => !Number.isFinite(f.factor))) throw new ToolRefusal(`Combination "${c.name}" has a factor that is not a number.`);
    if (new Set(c.factors.map((f) => f.caseId)).size !== c.factors.length) throw new ToolRefusal(`Combination "${c.name}" names a case twice.`);
    if (c.factors.every((f) => f.factor === 0)) throw new ToolRefusal(`Combination "${c.name}" has every factor zero: it carries no load.`);
  }
  parsed.forEach((c, i) => checkNewName(c.name, parsed.slice(0, i).map((x) => x.name), 'combination'));
  return parsed;
}
