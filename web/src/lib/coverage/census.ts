import { PUBLIC_LOCALES } from '../i18n/offered';
import { PROFILE_FAMILIES, type ProfileFamily } from '../data/steel-profiles';
import { FAMILY_CLASSIFICATION } from '../data/section-catalog';
import { ALL_GRADES } from '../data/structural-grades';
import { CONCRETE, TIMBER } from '../data/non-metal-grades';
import { SHEET_CODE_LIST, SHEET_CODES } from '../rc-sheets/types';
import { DESIGN_CODES } from '../engine/codes/design-codes';
import { REGULATIONS } from '../codes/regulation';
import { OTHER_CODE_CATALOG } from '../engine/design/other-codes/catalog';
import type { Census, CensusEntry } from './types';

interface BridgeCodesModule {
  LIVE_LOAD: Record<string, { designation: string }>;
  loadsCitation: (code: never) => { code: string };
}

const BRIDGE_COUNTRY: Record<string, string> = { cirsoc801: 'AR', aashto: 'US' };

const bridgeModules = import.meta.glob<BridgeCodesModule>('../bridge/codes.ts', { eager: true });

function byCountry(rows: { country: string; standard?: string }[]): CensusEntry[] {
  const groups = new Map<string, { count: number; standards: Set<string> }>();
  for (const row of rows) {
    const group = groups.get(row.country) ?? { count: 0, standards: new Set<string>() };
    group.count += 1;
    if (row.standard) group.standards.add(row.standard);
    groups.set(row.country, group);
  }
  return [...groups]
    .map(([country, g]) => ({ key: country, country, count: g.count, ...(g.standards.size ? { detail: [...g.standards].join(' · ') } : {}) }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function sections(): CensusEntry[] {
  const rows = (Object.entries(PROFILE_FAMILIES) as [ProfileFamily, unknown[]][]).flatMap(([family, profiles]) => {
    const c = FAMILY_CLASSIFICATION[family];
    return profiles.map(() => ({ country: c.country, standard: c.standard }));
  });
  return byCountry(rows);
}

function materials(): CensusEntry[] {
  return byCountry([...ALL_GRADES, ...CONCRETE, ...TIMBER].map((g) => ({ country: g.region })));
}

function concrete(): CensusEntry[] {
  const sheets = SHEET_CODE_LIST.map((code) => ({ key: code, name: SHEET_CODES[code].name, country: SHEET_CODES[code].country }));
  const compact = (key: string) => key.replace(/-/g, '');
  const calculator = DESIGN_CODES.filter((c) => c.implemented && c.key === `${c.id}-${c.edition}` && !sheets.some((s) => compact(s.key) === compact(c.key)))
    .map((c) => ({ key: c.key, name: c.label, country: 'AR' }));
  return [...sheets, ...calculator];
}

function steel(): CensusEntry[] {
  const cirsoc = REGULATIONS.filter((r) => r.id === 'cirsoc-301').map((r) => ({ key: `${r.id}-${r.edition}`, name: `${r.name}-${r.edition}`, country: 'AR' }));
  const others = Object.entries(OTHER_CODE_CATALOG)
    .filter(([, c]) => c.family === 'steel' || c.family === 'coldFormed')
    .map(([key, c]) => ({ key, name: c.name, country: c.country }));
  return [...cirsoc, ...others];
}

function bridges(): CensusEntry[] {
  const module = Object.values(bridgeModules)[0];
  if (!module) return [];
  return Object.entries(module.LIVE_LOAD).map(([key, live]) => ({
    key,
    name: module.loadsCitation(key as never).code,
    ...(key in BRIDGE_COUNTRY ? { country: BRIDGE_COUNTRY[key] } : {}),
    detail: live.designation,
  }));
}

export function computeCensus(): Census {
  return {
    languages: PUBLIC_LOCALES.map((code) => ({ key: code })),
    sections: sections(),
    materials: materials(),
    concrete: concrete(),
    steel: steel(),
    bridges: bridges(),
  };
}
