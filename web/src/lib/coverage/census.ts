import { PUBLIC_LOCALES } from '../i18n/offered';
import { PROFILE_FAMILIES, type ProfileFamily } from '../data/steel-profiles';
import { FAMILY_CLASSIFICATION } from '../data/section-catalog';
import { ALL_GRADES } from '../data/structural-grades';
import { CONCRETE, TIMBER } from '../data/non-metal-grades';
import { SHEET_CODE_LIST, SHEET_CODES } from '../rc-sheets/types';
import { DESIGN_CODES } from '../engine/codes/design-codes';
import { REGULATIONS } from '../codes/regulation';
import { OTHER_CODE_CATALOG } from '../engine/design/other-codes/catalog';
import { FOREIGN_LOAD_OPTIONS, ROLE_CATALOG, optionIsAvailable, type RegulationRole, type RoleOption } from '../codes/roles';
import type { Census, CensusEntry } from './types';

interface BridgeCodesModule {
  LIVE_LOAD: Record<string, { designation: string }>;
  loadsCitation: (code: never) => { code: string };
}

const LOAD_AREAS: Record<'loads' | 'wind' | 'seismic', readonly RegulationRole[]> = {
  loads: ['basis', 'loads', 'snow', 'thermal'],
  wind: ['wind'],
  seismic: ['seismic'],
};

const FAMILY_COUNTRY: Record<RoleOption['family'], string | undefined> = { cirsoc: 'AR', 'aci-aisc': 'US', turkey: 'TR', eurocode: 'EU', other: undefined };

const DESIGN_MODULES = {
  masonry: { glob: import.meta.glob('../engine/design/masonry/confined-masonry.ts'), name: 'INPRES-CIRSOC 103-2018 Parte III', country: 'AR' },
  timber: { glob: import.meta.glob('../engine/design/materials/timber.ts'), name: 'CIRSOC 601', country: 'AR' },
};

const BRIDGE_COUNTRY: Record<string, string> = { cirsoc801: 'AR', aashto: 'US', eurocode: 'EU' };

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
  const argentine = (c: (typeof DESIGN_CODES)[number]) => c.key === `${c.id}-${c.edition}` && REGULATIONS.some((r) => r.id === c.id && r.edition === c.edition);
  const calculator = DESIGN_CODES.filter((c) => c.implemented && argentine(c) && !sheets.some((s) => compact(s.key) === compact(c.key)))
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

function optionName(option: RoleOption): string {
  const regulation = option.regulation && REGULATIONS.find((r) => r.id === option.regulation && r.edition === option.edition);
  if (!regulation) return String(option.edition);
  const [code, part] = regulation.name.split(' Parte ');
  return part ? `${code}-${regulation.edition} Parte ${part}` : `${code}-${regulation.edition}`;
}

function optionCountry(option: RoleOption): string | undefined {
  return option.family === 'eurocode' && String(option.edition).includes('UK') ? 'GB' : FAMILY_COUNTRY[option.family];
}

function loadCodes(area: keyof typeof LOAD_AREAS): CensusEntry[] {
  const roles = LOAD_AREAS[area];
  const out = new Map<string, CensusEntry>();
  const options = [...ROLE_CATALOG, ...FOREIGN_LOAD_OPTIONS.filter((f) => !ROLE_CATALOG.some((o) => o.adapterId === f.adapterId))]
    .filter((o) => roles.includes(o.role) && optionIsAvailable(o));
  for (const option of options.filter((o) => o.maturity !== 'UNSUPPORTED')) {
    const name = optionName(option);
    out.set(name, { key: name, name, country: optionCountry(option) });
  }
  for (const option of options.filter((o) => o.maturity === 'UNSUPPORTED' && o.family !== 'cirsoc')) {
    const name = optionName(option);
    if (!out.has(name)) out.set(name, { key: name, name, country: optionCountry(option), state: 'review' });
  }
  return [...out.values()];
}

function designModule(area: keyof typeof DESIGN_MODULES): CensusEntry[] {
  const m = DESIGN_MODULES[area];
  return Object.keys(m.glob).length ? [{ key: m.name, name: m.name, country: m.country }] : [];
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
    loads: loadCodes('loads'),
    wind: loadCodes('wind'),
    seismic: loadCodes('seismic'),
    concrete: concrete(),
    steel: steel(),
    masonry: designModule('masonry'),
    timber: designModule('timber'),
    bridges: bridges(),
  };
}
