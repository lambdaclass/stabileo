import type { Census, CoverageArea } from './types';

export type RoadmapState = 'review' | 'planned';

export interface RoadmapEntry {
  area: CoverageArea;
  key: string;
  state: RoadmapState;
  name?: string;
  country?: string;
  pr?: number;
}

const language = (key: string, state: RoadmapState, pr?: number): RoadmapEntry => ({ area: 'languages', key, state, pr });

export const ROADMAP: readonly RoadmapEntry[] = [
  language('nl', 'review', 2613),
  language('ru', 'review', 2671),
  language('id', 'review', 2672),
  language('ja', 'review', 2673),
  language('vi', 'review', 2674),
  language('ko', 'review', 2675),
  language('pl', 'review', 2680),
  language('fa', 'planned'),
  language('ar', 'planned'),
  ...['US', 'GB', 'AU', 'IN', 'JP', 'CN', 'BR'].map((country): RoadmapEntry => ({ area: 'sections', key: country, country, state: 'review', pr: 2719 })),
  ...['AU', 'IN', 'JP', 'CN'].map((country): RoadmapEntry => ({ area: 'materials', key: country, country, state: 'review', pr: 2719 })),
  { area: 'concrete', key: 'nsr-10', name: 'NSR-10 Título C', country: 'CO', state: 'planned' },
  { area: 'concrete', key: 'e060', name: 'E.060', country: 'PE', state: 'planned' },
  { area: 'concrete', key: 'nch430', name: 'NCh 430 + DS 60', country: 'CL', state: 'planned' },
  { area: 'concrete', key: 'ntc-cdmx', name: 'NTC CDMX', country: 'MX', state: 'planned' },
  { area: 'concrete', key: 'is456', name: 'IS 456', country: 'IN', state: 'planned' },
  { area: 'concrete', key: 'sni2847', name: 'SNI 2847', country: 'ID', state: 'planned' },
  { area: 'concrete', key: 'nbr6118', name: 'NBR 6118', country: 'BR', state: 'planned' },
  { area: 'concrete', key: 'gb50010', name: 'GB 50010', country: 'CN', state: 'planned' },
  { area: 'steel', key: 'aisc360-22', name: 'AISC 360-22', country: 'US', state: 'review', pr: 2725 },
  { area: 'steel', key: 'bs-en1993', name: 'BS EN 1993-1-1 + UK NA', country: 'GB', state: 'planned' },
  { area: 'steel', key: 'cythye', name: 'ÇYTHYE 2016', country: 'TR', state: 'planned' },
  { area: 'bridges', key: 'cirsoc801', name: 'CIRSOC 801/802-2019', country: 'AR', state: 'review', pr: 2726 },
  { area: 'bridges', key: 'aashto', name: 'AASHTO LRFD', country: 'US', state: 'review', pr: 2726 },
];

export function pending(census: Census, area: CoverageArea, state: RoadmapState): RoadmapEntry[] {
  const shipped = new Set(census[area].map((e) => e.key));
  return ROADMAP.filter((e) => e.area === area && e.state === state && !shipped.has(e.key));
}
