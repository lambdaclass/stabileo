import { steelRuns, type RunModel, type SteelBracing } from '../engine/steel/flange-bracing';

type Member = { id: number; type?: string; nodeI: number; nodeJ: number; sectionId?: number; bracing?: SteelBracing };

/** A steel member goes on past another no lighter because both sides state a flange free there: its unbraced length was cut at it. */
export function bracedAtHeavierCrossing(members: readonly Member[], model: Omit<RunModel, 'elements'>): boolean {
  const braced = members.filter((e) => e.type === 'frame' && (Array.isArray(e.bracing?.top) || Array.isArray(e.bracing?.bottom)));
  if (braced.length < 2) return false;
  const elements = new Map(members.map((e) => [e.id, e])) as unknown as RunModel['elements'];
  const runs = [...new Set(steelRuns({ ...model, elements }, { ids: braced.map((e) => e.id) }).values())].filter((r) => r.ids.length > 1);
  if (!runs.length) return false;
  const area = (id: number) => model.sections.get(elements.get(id)!.sectionId)?.a ?? Infinity;
  const least = new Map<number, number>(), along = new Set<string>();
  for (const r of runs) r.nodes.slice(1, -1).forEach((n, i) => {
    least.set(n, Math.min(least.get(n) ?? Infinity, area(r.ids[i]!), area(r.ids[i + 1]!)));
    along.add(`${n}:${r.ids[i]}`).add(`${n}:${r.ids[i + 1]}`);
  });
  return members.some((e) => [e.nodeI, e.nodeJ].some((n) => least.has(n) && !along.has(`${n}:${e.id}`) && area(e.id) >= least.get(n)!));
}
