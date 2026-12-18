import { CHECKED_WEIGHT, SOURCE_WEIGHTS, type Cite, type Source, type SourceKind } from './types';

export interface Corroboration { weight: number; sources: string[]; hasOfficial: boolean }

const OFFICIAL: readonly SourceKind[] = ['official', 'legal'];

/** The distinct sources a value's cites name, the cite's own source defaulting to the first, and what their independent works weigh together. */
export function corroboration(sources: readonly Source[], cites: Cite | readonly Cite[]): Corroboration {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const ids = new Set<string>();
  for (const c of Array.isArray(cites) ? cites : [cites]) {
    const own = c.source ?? sources[0]?.id;
    if (own !== undefined) ids.add(own);
    for (const id of c.alsoIn ?? []) ids.add(id);
  }
  const known = [...ids].map((id) => byId.get(id)).filter((s): s is Source => s !== undefined);
  const byWork = new Map<string, number>();
  for (const s of known) byWork.set(s.work ?? s.id, Math.max(byWork.get(s.work ?? s.id) ?? 0, SOURCE_WEIGHTS[s.kind] ?? 0));
  return {
    weight: [...byWork.values()].reduce((n, w) => n + w, 0),
    sources: known.map((s) => s.id),
    hasOfficial: known.some((s) => OFFICIAL.includes(s.kind)),
  };
}

/** Whether a value read in these sources may be marked checked. */
export function reachesChecked(c: Corroboration): boolean {
  return c.weight >= CHECKED_WEIGHT && c.hasOfficial;
}
