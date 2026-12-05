export const COVERAGE_AREAS = ['languages', 'sections', 'materials', 'concrete', 'steel', 'bridges'] as const;
export type CoverageArea = (typeof COVERAGE_AREAS)[number];

export interface CensusEntry {
  key: string;
  name?: string;
  country?: string;
  count?: number;
  detail?: string;
}

export type Census = Record<CoverageArea, CensusEntry[]>;
