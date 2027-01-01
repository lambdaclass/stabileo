import { JURISDICTIONS, jurisdictionOfOption } from '../codes/jurisdictions';
import { CODE_EDITIONS, OPTION_EDITION, editionOfOption } from '../codes/editions';
import { FAMILY_STACKS, LOAD_FAMILY_CHOICES } from '../codes/families/stacks';
import { regulationsForCountry } from '../codes/country-defaults';
import { REGULATION_ROLES, ROLE_CATALOG, availabilityOf, optionIsAvailable, optionIsExperimental, optionsForRole } from '../codes/roles';
import { STEEL_SHEET_CODES, STEEL_SHEET_CODE_LIST } from '../steel-sheets/codes';
import { codeValidated } from '../steel-sheets/maturity';
import { SHEET_CODES, SHEET_CODE_LIST } from '../rc-sheets/types';
import { OTHER_CODE_CATALOG } from '../engine/design/other-codes/catalog';
import { DESIGN_CODES } from '../engine/codes/design-codes';
import { SHIPPED_PROFILES } from '../code-profiles/registry';
import { OTHER_TABS } from '../other-sheets/tabs';

export type OptionState = 'selectable' | 'experimental' | 'reserved' | 'unsupported';

export interface InventoryOption {
  id: string;
  role: string;
  family: string;
  jurisdiction: string | null;
  code: string | null;
  edition: string | null;
  editionStatus: string | null;
  maturity: string;
  availability: string;
  state: OptionState;
  offered: boolean;
  requiresConfig: boolean;
  stacks: string[];
  defaultFor: string[];
  inheritedBy: string[];
  steelSheet: string | null;
  rcSheet: string | null;
  tools: string[];
}

export const COUNTRIES_WITHOUT_OWN_CATALOGUE = ['DE', 'FR', 'PT', 'NL', 'UY', 'PY', 'CA', 'AU', 'JP', 'ZA'];

export function buildInventory() {
  const selectable = new Set(REGULATION_ROLES.flatMap((role) => optionsForRole(role).map((o) => o.adapterId)));
  const defaults = new Map<string, string[]>(), inherited = new Map<string, string[]>();
  const countries: Record<string, Record<string, string | null>> = {};
  for (const country of [...JURISDICTIONS.map((j) => j.id), ...COUNTRIES_WITHOUT_OWN_CATALOGUE]) {
    const reg = regulationsForCountry(country);
    countries[country] = Object.fromEntries(REGULATION_ROLES.map((role) => [role, reg[role].adapterId ?? null]));
    for (const role of REGULATION_ROLES) {
      const id = reg[role].adapterId;
      if (!id) continue;
      const own = jurisdictionOfOption(id)?.id === country;
      const into = own ? defaults : inherited;
      into.set(id, [...(into.get(id) ?? []), country]);
    }
  }
  const options: InventoryOption[] = ROLE_CATALOG.map((o) => {
    const edition = editionOfOption(o.adapterId), mapped = OPTION_EDITION[o.adapterId];
    const state: OptionState = !optionIsAvailable(o) ? 'reserved'
      : optionIsExperimental(o) ? 'experimental'
        : o.maturity === 'UNSUPPORTED' ? 'unsupported' : 'selectable';
    return {
      id: o.adapterId, role: o.role, family: o.family, jurisdiction: jurisdictionOfOption(o.adapterId)?.id ?? null,
      code: mapped?.code ?? null, edition: mapped?.edition ?? String(o.edition), editionStatus: edition?.status ?? null,
      maturity: o.maturity, availability: availabilityOf(o), state, offered: selectable.has(o.adapterId), requiresConfig: o.requiresConfig,
      stacks: LOAD_FAMILY_CHOICES.filter((f) => Object.values(FAMILY_STACKS[f]).includes(o.adapterId)),
      defaultFor: defaults.get(o.adapterId) ?? [], inheritedBy: inherited.get(o.adapterId) ?? [],
      steelSheet: STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].adapterId === o.adapterId) ?? null,
      rcSheet: SHEET_CODE_LIST.find((c) => SHEET_CODES[c].option === o.adapterId) ?? null,
      tools: Object.keys(o.tools ?? {}),
    };
  });
  return {
    roles: [...REGULATION_ROLES],
    jurisdictions: JURISDICTIONS.map((j) => ({ id: j.id, loadFamily: j.loadFamily ?? null, options: [...j.options] })),
    loadFamilies: LOAD_FAMILY_CHOICES.map((f) => ({ id: f, stack: FAMILY_STACKS[f] })),
    countries,
    options,
    editions: CODE_EDITIONS.map((e) => ({ code: e.code, edition: e.edition, status: e.status })),
    steelSheets: STEEL_SHEET_CODE_LIST.map((c) => ({ id: c, ...STEEL_SHEET_CODES[c], validated: codeValidated(c) })),
    rcSheets: SHEET_CODE_LIST.map((c) => ({ id: c, ...SHEET_CODES[c] })),
    otherCodes: Object.entries(OTHER_CODE_CATALOG).map(([id, v]) => ({ id, ...v })),
    designCodes: DESIGN_CODES.map((c) => ({ key: c.key, implemented: c.implemented })),
    profiles: (SHIPPED_PROFILES as { meta?: { id?: string; role?: string } }[]).map((p) => ({ id: p.meta?.id ?? null, role: p.meta?.role ?? null })),
    otherTabs: [...OTHER_TABS],
  };
}

export type Inventory = ReturnType<typeof buildInventory>;
