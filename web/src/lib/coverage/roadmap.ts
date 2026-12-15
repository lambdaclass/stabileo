import type { Census, CensusEntry, CoverageArea } from './types';

export type RoadmapState = 'review' | 'planned';

export interface RoadmapEntry {
  area: CoverageArea;
  key: string;
  state: RoadmapState;
  name?: string;
  country?: string;
  also?: string[];
  pr?: number;
}

const language = (key: string, state: RoadmapState, pr?: number): RoadmapEntry => ({ area: 'languages', key, state, pr });
const planned = (area: CoverageArea, codes: [string, string, string[]?][]): RoadmapEntry[] =>
  codes.map(([name, country, also]) => ({ area, key: name, name, country, ...(also ? { also } : {}), state: 'planned' }));

export const ROADMAP: readonly RoadmapEntry[] = [
  language('id', 'review', 2672),
  language('ja', 'review', 2673),
  language('vi', 'review', 2674),
  language('ko', 'review', 2675),
  language('pl', 'review', 2680),
  language('fa', 'planned'),
  language('ar', 'planned'),
  ...['US', 'GB', 'AU', 'IN', 'JP', 'CN', 'BR'].map((country): RoadmapEntry => ({ area: 'sections', key: country, country, state: 'review', pr: 2719 })),
  ...['AU', 'IN', 'JP', 'CN'].map((country): RoadmapEntry => ({ area: 'materials', key: country, country, state: 'review', pr: 2719 })),
  ...planned('loads', [
    ['NSR-10 Título B', 'CO'], ['E.020', 'PE'], ['NCh 1537', 'CL'], ['NTC CDMX', 'MX'], ['NBR 6120', 'BR'], ['NBC 2020', 'CA'],
    ['AS/NZS 1170', 'AU', ['NZ']], ['IS 875', 'IN'], ['SNI 1727', 'ID'], ['BCP 2021', 'PK'], ['BNBC 2020', 'BD'], ['NSCP 2015', 'PH'],
    ['SBC 301', 'SA'], ['GB 50009', 'CN'], ['KDS 41', 'KR'], ['SP 20.13330', 'RU'], ['TCVN 2737', 'VN'],
  ]),
  ...planned('wind', [
    ['NSR-10 Título B', 'CO'], ['NCh 432', 'CL'], ['NEC-15', 'EC'], ['NSE 2024', 'GT'], ['REP-2021', 'PA'], ['NBR 6123', 'BR'], ['NBC 2020', 'CA'],
    ['AS/NZS 1170.2', 'AU', ['NZ']], ['IS 875-3', 'IN'], ['SNI 1727', 'ID'], ['BCP 2021', 'PK'], ['BNBC 2020', 'BD'], ['GB 50009', 'CN'],
    ['KDS 41 12 00', 'KR'], ['Building Standard Law', 'JP'], ['SP 20.13330', 'RU'], ['TCVN 2737', 'VN'],
  ]),
  ...planned('seismic', [
    ['NTC CDMX 2023', 'MX'], ['CFE MDOC 2015', 'MX'], ['NSR-10 Título A', 'CO'], ['E.030', 'PE'], ['NCh 433', 'CL'], ['NEC-15', 'EC'], ['NSE 2024', 'GT'],
    ['REP-2021', 'PA'], ['CSCR-2010', 'CR'], ['RNC-07', 'NI'], ['NBR 15421', 'BR'], ['NBC 2020', 'CA'], ['NZS 1170.5', 'NZ'], ['IS 1893-1', 'IN'],
    ['SNI 1726', 'ID'], ['BCP 2021', 'PK'], ['BNBC 2020', 'BD'], ['NSCP 2015', 'PH'], ['SBC 301', 'SA'], ['Standard 2800', 'IR'], ['ECP 201', 'EG'],
    ['RPA 2024', 'DZ'], ['RPS 2011', 'MA'], ['SANS 10160-4', 'ZA'], ['GB 50011', 'CN'], ['Building Standard Law', 'JP'], ['KDS 41 17 00', 'KR'],
    ['TCVN 9386', 'VN'], ['NBC 105', 'NP'], ['SP 14.13330', 'RU'], ['SP RK 2.03-30', 'KZ'],
  ]),
  ...planned('concrete', [
    ['NSR-10 Título C', 'CO'], ['E.060', 'PE'], ['NCh 430 + DS 60', 'CL'], ['NTC CDMX', 'MX'], ['NSE 2024', 'GT'], ['REP-2021', 'PA'], ['NBR 6118', 'BR'],
    ['CSA A23.3', 'CA'], ['AS 3600', 'AU'], ['NZS 3101', 'NZ'], ['NTC 2018', 'IT'], ['IS 456', 'IN'], ['SNI 2847', 'ID'], ['BCP 2021', 'PK'],
    ['NSCP 2015', 'PH'], ['SBC 304', 'SA'], ['ECP 203', 'EG'], ['GB 50010', 'CN'], ['AIJ RC Standard', 'JP'], ['KDS 14 20', 'KR'],
    ['NBC 110', 'NP'], ['SP 63.13330', 'RU'], ['TCVN 5574', 'VN'],
  ]),
  { area: 'steel', key: 'aisc360-22', name: 'AISC 360-22', country: 'US', state: 'review', pr: 2725 },
  ...planned('steel', [
    ['BS EN 1993-1-1 + UK NA', 'GB'], ['ÇYTHYE 2016', 'TR'], ['NSR-10 Título F', 'CO'], ['NCh 427/1', 'CL'], ['NBR 8800', 'BR'], ['IS 800', 'IN'],
    ['SNI 1729', 'ID'], ['NSCP 2015', 'PH'], ['SBC 306', 'SA'],
  ]),
  { area: 'masonry', key: 'tms402', name: 'TMS 402', country: 'US', state: 'planned' },
  { area: 'timber', key: 'nds', name: 'NDS 2018', country: 'US', state: 'planned' },
  { area: 'bridges', key: 'cirsoc801', name: 'CIRSOC 801/802-2019', country: 'AR', state: 'review', pr: 2726 },
  { area: 'bridges', key: 'aashto', name: 'AASHTO LRFD', country: 'US', state: 'review', pr: 2726 },
  { area: 'bridges', key: 'eurocode', name: 'EN 1991-2', country: 'EU', state: 'review', pr: 2749 },
];

export function available(census: Census, area: CoverageArea): CensusEntry[] {
  return census[area].filter((e) => !e.state);
}

export function pending(census: Census, area: CoverageArea, state: RoadmapState): (CensusEntry | RoadmapEntry)[] {
  const counted = new Set(census[area].flatMap((e) => (e.name ? [e.key, e.name] : [e.key])));
  const built = state === 'review' ? census[area].filter((e) => e.state === 'review') : [];
  return [...built, ...ROADMAP.filter((e) => e.area === area && e.state === state && !counted.has(e.key) && !(e.name && counted.has(e.name)))];
}
