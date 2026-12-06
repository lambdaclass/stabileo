export const COVERAGE_AREAS = ['languages', 'sections', 'materials', 'loads', 'wind', 'seismic', 'concrete', 'steel', 'masonry', 'timber', 'bridges'] as const;
export type CoverageArea = (typeof COVERAGE_AREAS)[number];

export const AREA_GROUPS = [
  ['language', ['languages']],
  ['catalogues', ['sections', 'materials']],
  ['loads', ['loads', 'wind', 'seismic']],
  ['design', ['concrete', 'steel', 'masonry', 'timber', 'bridges']],
] as const satisfies readonly (readonly [string, readonly CoverageArea[]])[];
export type AreaGroup = (typeof AREA_GROUPS)[number][0];

export interface CensusEntry {
  key: string;
  name?: string;
  country?: string;
  count?: number;
  detail?: string;
  state?: 'review';
}

export type Census = Record<CoverageArea, CensusEntry[]>;
