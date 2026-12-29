import { JURISDICTIONS, jurisdictionOfLoadFamily, type Jurisdiction } from './jurisdictions';
import { FAMILY_STACKS, loadFamilyOfRegulations } from './families/stacks';
import {
  DESIGN_ONLY_ROLES, LOAD_AFFECTING_ROLES, REGULATION_ROLES, bindRole, optionIsExperimental, optionsForRole, unsetBinding,
  type ProjectRegulations, type RegulationRole,
} from './roles';

/** CEN members that follow the Eurocodes with recommended values here; the United Kingdom and Türkiye have codes of their own. */
const EUROCODE_COUNTRIES: ReadonlySet<string> = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LT',
  'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SK', 'SI', 'ES', 'SE', 'CH', 'MK',
]);

const EUROCODE_BASED: ReadonlySet<string> = new Set(['GB', 'ES', 'IT', 'VN']);

const byId = (id: string): Jurisdiction | undefined => JURISDICTIONS.find((j) => j.id === id);

/** The jurisdiction a country's codes come from: its own, the Eurocodes for CEN members, else the United States. */
export function jurisdictionOfCountry(country: string): Jurisdiction {
  const c = country.toUpperCase();
  return byId(c) ?? (EUROCODE_COUNTRIES.has(c) ? byId('EU')! : byId('US')!);
}

/** The jurisdiction whose load codes a country follows: its own, else the Eurocodes. */
export function loadJurisdictionOf(country: string): Jurisdiction {
  const own = jurisdictionOfCountry(country);
  return own.loadFamily ? own : byId('EU')!;
}

/**
 * Where a role with no code of the country's own looks next: the United Kingdom, Spain, Italy and Vietnam to the Eurocodes, everyone to the
 * United States, and last to Argentina, whose codes every build carries.
 */
function chainOf(j: Jurisdiction): Jurisdiction[] {
  const ids = [j.id, ...(EUROCODE_BASED.has(j.id) ? ['EU'] : []), 'US', 'AR'];
  return [...new Set(ids)].map(byId).filter((x): x is Jurisdiction => !!x);
}

/** An option this build offers that produces something, or declares it is in testing; never one that cannot. */
const bindable = (role: RegulationRole, id: string | null | undefined): id is string =>
  !!id && optionsForRole(role).some((o) => o.adapterId === id && (o.maturity !== 'UNSUPPORTED' || optionIsExperimental(o)));

const applied = (role: RegulationRole, id: string) => ({ ...bindRole(role, id), state: 'applied' as const, appliedAtRevision: 0 });

/**
 * A new project's codes for a country. The load roles follow one family's stack whole, as the load dialog binds
 * it, so a role that family has no code for stays unset; each design role takes the first code along the chain
 * that this build can use.
 */
export function regulationsForCountry(country: string): ProjectRegulations {
  const chain = chainOf(jurisdictionOfCountry(country));
  const out = {} as ProjectRegulations;
  for (const role of REGULATION_ROLES) out[role] = unsetBinding(role);
  const family = chain.map((j) => j.loadFamily).find((f) => f && bindable('basis', FAMILY_STACKS[f].basis));
  if (family) {
    for (const role of LOAD_AFFECTING_ROLES) {
      const id = FAMILY_STACKS[family][role];
      if (bindable(role, id)) out[role] = applied(role, id);
    }
  }
  for (const role of REGULATION_ROLES.filter((r) => !LOAD_AFFECTING_ROLES.includes(r))) {
    const id = chain.flatMap((j) => j.options).find((o) => bindable(role, o));
    if (id) out[role] = applied(role, id);
  }
  return out;
}

/** The design codes of a country, by role: what a new project of it designs to. */
export function designCodesOf(country: string): Partial<Record<RegulationRole, string>> {
  const all = regulationsForCountry(country);
  return Object.fromEntries(DESIGN_ONLY_ROLES.flatMap((r) => (all[r].adapterId ? [[r, all[r].adapterId]] : [])));
}

/** The design roles that go with the loads from one country to another: the ones still on the first country's own code, never one the user chose. */
export function designFollowingLoads(before: ProjectRegulations, after: ProjectRegulations): Partial<Record<RegulationRole, string>> {
  const from = jurisdictionOfLoadFamily(loadFamilyOfRegulations(before)), to = jurisdictionOfLoadFamily(loadFamilyOfRegulations(after));
  if (!from || !to || from.id === to.id) return {};
  const was = designCodesOf(from.id), is = designCodesOf(to.id);
  return Object.fromEntries(Object.entries(is).filter(([role, id]) => {
    const now = after[role as RegulationRole];
    return now.adapterId === was[role as RegulationRole] && now.adapterId !== id && before[role as RegulationRole].adapterId === now.adapterId;
  }));
}
