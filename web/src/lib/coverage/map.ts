import { countriesOf } from './countries';
import { available, pending, type RoadmapEntry, type RoadmapState } from './roadmap';
import type { Census, CensusEntry, CoverageArea } from './types';

export type MapState = 'available' | RoadmapState;

export interface CountryCoverage {
  state: MapState;
  entries: { state: MapState; entry: CensusEntry | RoadmapEntry }[];
}

const RANK: Record<MapState, number> = { available: 0, review: 1, planned: 2 };

export function coverageByCountry(census: Census, area: CoverageArea): Map<string, CountryCoverage> {
  const groups: [MapState, (CensusEntry | RoadmapEntry)[]][] = [
    ['available', available(census, area)],
    ['review', pending(census, area, 'review')],
    ['planned', pending(census, area, 'planned')],
  ];
  const out = new Map<string, CountryCoverage>();
  for (const [state, entries] of groups) {
    for (const entry of entries) {
      for (const code of [...countriesOf(area, entry.key, entry.country), ...('also' in entry ? entry.also ?? [] : [])]) {
        const found = out.get(code) ?? { state, entries: [] };
        if (RANK[state] < RANK[found.state]) found.state = state;
        found.entries.push({ state, entry });
        out.set(code, found);
      }
    }
  }
  return out;
}
