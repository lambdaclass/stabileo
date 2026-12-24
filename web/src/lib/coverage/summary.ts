import type { Census, CoverageArea } from './types';

const available = (census: Census, area: CoverageArea) => census[area].filter((e) => !e.state);

const CODE_AREAS: readonly CoverageArea[] = ['loads', 'wind', 'seismic', 'concrete', 'steel', 'masonry', 'timber', 'bridges'];

export interface CoverageSummary {
  languages: number;
  codes: number;
  places: number;
}

export function coverageSummary(census: Census): CoverageSummary {
  const codes = new Set<string>();
  const places = new Set<string>();
  for (const area of CODE_AREAS) {
    for (const entry of available(census, area)) {
      codes.add(entry.name ?? entry.key);
      if (entry.country) places.add(entry.country);
    }
  }
  return { languages: available(census, 'languages').length, codes: codes.size, places: places.size };
}
