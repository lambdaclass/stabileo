export const COVERAGE_AREAS = ['languages', 'sections', 'materials', 'loads', 'wind', 'seismic', 'concrete', 'steel', 'masonry', 'timber', 'bridges'] as const;
export type CoverageArea = (typeof COVERAGE_AREAS)[number];

export const AREA_GROUPS = [
  ['language', ['languages']],
  ['catalogues', ['sections', 'materials']],
  ['loads', ['loads', 'wind', 'seismic']],
  ['design', ['concrete', 'steel', 'masonry', 'timber', 'bridges']],
] as const satisfies readonly (readonly [string, readonly CoverageArea[]])[];
export type AreaGroup = (typeof AREA_GROUPS)[number][0];

export const VERIFICATION_STATES = ['verified', 'partial', 'toVerify', 'incomplete', 'outdated', 'unavailable'] as const;
export type VerificationState = (typeof VERIFICATION_STATES)[number];
export type VerificationCount = Partial<Record<VerificationState, number>>;

export interface CensusEntry {
  key: string;
  name?: string;
  country?: string;
  count?: number;
  detail?: string;
  state?: 'review';
  verification?: VerificationCount;
}

export type Census = Record<CoverageArea, CensusEntry[]>;
