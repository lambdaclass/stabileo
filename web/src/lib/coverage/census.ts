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
import type { Census, CensusEntry, VerificationCount, VerificationState } from './types';
import { profileVerification } from '../data/catalogue-verification';
import { REINFORCING_STEELS } from '../data/reinforcing-steels';
import { jurisdictionOfOption } from '../codes/jurisdictions';
import { editionOfOption } from '../codes/editions';
import { codeValidated } from '../steel-sheets/maturity';
import { STEEL_SHEET_CODES, STEEL_SHEET_CODE_LIST } from '../steel-sheets/codes';
import type { Maturity } from '../codes/maturity';

interface BridgeCodesModule {
  LIVE_LOAD: Record<string, { designation: string }>;
  loadsCitation: (code: never) => { code: string };
}

const LOAD_AREAS: Record<'loads' | 'wind' | 'seismic', readonly RegulationRole[]> = {
  loads: ['basis', 'loads', 'snow', 'thermal'],
  wind: ['wind'],
  seismic: ['seismic'],
};


const DESIGN_MODULES = {
  masonry: { glob: import.meta.glob('../engine/design/masonry/confined-masonry.ts'), name: 'INPRES-CIRSOC 103-2018 Parte III', country: 'AR' },
  timber: { glob: import.meta.glob('../engine/design/materials/timber.ts'), name: 'CIRSOC 601', country: 'AR' },
};

const BRIDGE_COUNTRY: Record<string, string> = { cirsoc801: 'AR', aashto: 'US', eurocode: 'EU' };

const bridgeModules = import.meta.glob<BridgeCodesModule>('../bridge/codes.ts', { eager: true });

const one = (state: VerificationState): VerificationCount => ({ [state]: 1 });
const FROM_MATURITY: Record<Maturity, VerificationState> = { VALIDATED: 'verified', IMPLEMENTED_PROVISIONAL: 'partial', UNSUPPORTED: 'toVerify' };

function byCountry(rows: { country: string; standard?: string; verification: VerificationState }[]): CensusEntry[] {
  const groups = new Map<string, { count: number; standards: Set<string>; verification: VerificationCount }>();
  for (const row of rows) {
    const group = groups.get(row.country) ?? { count: 0, standards: new Set<string>(), verification: {} };
    group.count += 1;
    group.verification[row.verification] = (group.verification[row.verification] ?? 0) + 1;
    if (row.standard) group.standards.add(row.standard);
    groups.set(row.country, group);
  }
  return [...groups]
    .map(([country, g]) => ({ key: country, country, count: g.count, verification: g.verification, ...(g.standards.size ? { detail: [...g.standards].join(' · ') } : {}) }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function sections(): CensusEntry[] {
  const rows = (Object.entries(PROFILE_FAMILIES) as [ProfileFamily, unknown[]][]).flatMap(([family, profiles]) => {
    const c = FAMILY_CLASSIFICATION[family];
    return (profiles as { name: string }[]).map((p) => ({ country: c.country, standard: c.standard, verification: profileVerification({ family, name: p.name }) }));
  });
  return byCountry(rows);
}

function materials(): CensusEntry[] {
  const metals = ALL_GRADES.map((g) => ({ country: g.region, verification: g.verification === 'standard' ? 'verified' as const : 'toVerify' as const }));
  const rebar = REINFORCING_STEELS.flatMap((s) => [s.region, ...(s.alsoIn ?? [])].map((country) => ({ country, verification: s.verification === 'standard' ? 'verified' as const : 'toVerify' as const })));
  return byCountry([...metals, ...rebar, ...[...CONCRETE, ...TIMBER].map((g) => ({ country: g.region, verification: 'toVerify' as const }))]);
}

function concrete(): CensusEntry[] {
  const sheets = SHEET_CODE_LIST.map((code) => ({ key: code, name: SHEET_CODES[code].name, country: SHEET_CODES[code].country, verification: one(SHEET_CODES[code].maturity === 'validated' ? 'verified' : 'partial') }));
  const compact = (key: string) => key.replace(/-/g, '');
  const argentine = (c: (typeof DESIGN_CODES)[number]) => c.key === `${c.id}-${c.edition}` && REGULATIONS.some((r) => r.id === c.id && r.edition === c.edition);
  const calculator = DESIGN_CODES.filter((c) => c.implemented && argentine(c) && !sheets.some((s) => compact(s.key) === compact(c.key)))
    .map((c) => ({ key: c.key, name: c.label, country: 'AR', verification: one('outdated') }));
  return [...sheets, ...calculator];
}

function steel(): CensusEntry[] {
  const sheet = (regulation: string) => STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].regulation === regulation);
  const state = (regulation: string): VerificationCount => {
    const code = sheet(regulation);
    return one(code && codeValidated(code) ? 'verified' : 'partial');
  };
  const cirsoc = REGULATIONS.filter((r) => r.id === 'cirsoc-301').map((r) => ({ key: `${r.id}-${r.edition}`, name: `${r.name}-${r.edition}`, country: 'AR', verification: state('cirsoc-301') }));
  const OTHER_REGULATION: Record<string, string> = { aisc360: 'aisc-360', ec3: 'en-1993-1-1' };
  const others = Object.entries(OTHER_CODE_CATALOG)
    .filter(([, c]) => c.family === 'steel' || c.family === 'coldFormed')
    .map(([key, c]) => ({ key, name: c.name, country: c.country, verification: state(OTHER_REGULATION[key] ?? key) }));
  const counted = new Set(['cirsoc-301', ...others.map((o) => OTHER_REGULATION[o.key] ?? o.key)]);
  const sheets = STEEL_SHEET_CODE_LIST.filter((code) => !counted.has(STEEL_SHEET_CODES[code].regulation))
    .map((code) => ({ key: code, name: STEEL_SHEET_CODES[code].name, country: STEEL_SHEET_CODES[code].country, verification: state(STEEL_SHEET_CODES[code].regulation) }));
  return [...cirsoc, ...others, ...sheets];
}

/** An option whose edition is only a year takes its code's name from the editions, so two codes of one year stay two. */
function optionName(option: RoleOption): string {
  const regulation = option.regulation && REGULATIONS.find((r) => r.id === option.regulation && r.edition === option.edition);
  if (!regulation) {
    const code = /^\d{4}$/.test(String(option.edition)) ? editionOfOption(option.adapterId) : undefined;
    return code ? `${code.name}:${code.edition}` : String(option.edition);
  }
  const [code, part] = regulation.name.split(' Parte ');
  return part ? `${code}-${regulation.edition} Parte ${part}` : `${code}-${regulation.edition}`;
}

function optionCountry(option: RoleOption): string | undefined {
  return jurisdictionOfOption(option.adapterId)?.id;
}

function loadCodes(area: keyof typeof LOAD_AREAS): CensusEntry[] {
  const roles = LOAD_AREAS[area];
  const out = new Map<string, CensusEntry>();
  const options = [...ROLE_CATALOG, ...FOREIGN_LOAD_OPTIONS.filter((f) => !ROLE_CATALOG.some((o) => o.adapterId === f.adapterId))]
    .filter((o) => roles.includes(o.role) && optionIsAvailable(o));
  for (const option of options.filter((o) => o.maturity !== 'UNSUPPORTED')) {
    const name = optionName(option);
    out.set(name, { key: name, name, country: optionCountry(option), verification: one(FROM_MATURITY[option.maturity]) });
  }
  for (const option of options.filter((o) => o.maturity === 'UNSUPPORTED' && o.family !== 'cirsoc')) {
    const name = optionName(option);
    if (!out.has(name)) out.set(name, { key: name, name, country: optionCountry(option), state: 'review', verification: one('toVerify') });
  }
  return [...out.values()];
}

function designModule(area: keyof typeof DESIGN_MODULES): CensusEntry[] {
  const m = DESIGN_MODULES[area];
  return Object.keys(m.glob).length ? [{ key: m.name, name: m.name, country: m.country, verification: one('incomplete') }] : [];
}

function bridges(): CensusEntry[] {
  const module = Object.values(bridgeModules)[0];
  if (!module) return [];
  return Object.entries(module.LIVE_LOAD).map(([key, live]) => ({
    key,
    name: module.loadsCitation(key as never).code,
    ...(key in BRIDGE_COUNTRY ? { country: BRIDGE_COUNTRY[key] } : {}),
    detail: live.designation,
    verification: one('partial'),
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
