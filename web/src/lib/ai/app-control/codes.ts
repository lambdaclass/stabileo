import { DESIGN_ONLY_ROLES, findOption, optionLabel, type RegulationRole } from '../../codes/roles';
import { designCodesOf, regulationsForCountry } from '../../codes/country-defaults';
import { FAMILY_STACKS, LOAD_FAMILY_CHOICES, loadFamilyOfRegulations, type LoadFamilyChoice } from '../../codes/families/stacks';
import { JURISDICTIONS, jurisdictionOfLoadFamily } from '../../codes/jurisdictions';
import { EC_BASIS, type EcBasisInput } from '../../codes/eurocode/annexes';
import { t } from '../../i18n';
import { te } from '../../i18n/engine-text';
import { SHEET_CODE_LIST, SHEET_CODES } from '../../rc-sheets/types';
import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES } from '../../steel-sheets/codes';
import { stateBasis } from '../../store/basis-input';
import { concreteSheetOf, steelSheetOf } from '../../store/design-code-choice';
import { proNav } from '../../store/pro-nav.svelte';
import { chooseSheetCode, sheetCode } from '../../store/rc-sheets.svelte';
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { oneOf } from '../capabilities/changes/kinds';
import type { AppCommand, CommandEnd } from './types';

type S = Readonly<Record<string, unknown>>;
const COUNTRIES = JURISDICTIONS.map((j) => j.id);
const TIMBER = ['cirsoc601-2016', 'nbr7190-2022'] as const;

/** The design codes in force, as the sheets read them. */
export const codesInForce = () => ({
  concrete: SHEET_CODES[sheetCode()].name, steel: STEEL_SHEET_CODES[steelSheets.code].name,
  ...Object.fromEntries((['timber', 'masonry'] as const).flatMap((r) => { const o = findOption(regulationsStore.roles[r].adapterId ?? ''); return o ? [[r, te(optionLabel(o))]] : []; })),
});

/** Each design role by its code, with the sheets on the same one; the reason of the first refused. */
async function chooseDesign(want: Partial<Record<RegulationRole, string>>): Promise<string | null> {
  for (const role of DESIGN_ONLY_ROLES) {
    const id = want[role];
    if (!id) continue;
    const concrete = role === 'concrete' ? concreteSheetOf(id) : undefined, steel = role === 'steel' ? steelSheetOf(id) : undefined;
    if (concrete) chooseSheetCode(concrete);
    if (steel) await steelSheets.setCode(steel);
    if (regulationsStore.roles[role].adapterId !== id) {
      const r = regulationsStore.requestChange(role, id);
      if (r.kind === 'refused') return r.problems.map((p) => te(p)).join(' · ');
    }
  }
  return null;
}

/** The design codes take effect at once; the loads' ones wait in Loads, with the loads before and after them. */
async function choose(s: S): Promise<CommandEnd> {
  const country = s.country as string | undefined, home = country ? regulationsForCountry(country) : null;
  const family = (s.family as LoadFamilyChoice | undefined) ?? (home && loadFamilyOfRegulations(home)) ?? undefined;
  const whose = country ?? (family && jurisdictionOfLoadFamily(family)?.id);
  const want = { ...(whose ? designCodesOf(whose) : {}), ...(s.concrete ? { concrete: SHEET_CODES[s.concrete as keyof typeof SHEET_CODES].option } : {}), ...(s.steel ? { steel: STEEL_SHEET_CODES[s.steel as keyof typeof STEEL_SHEET_CODES].adapterId } : {}), ...(s.timber ? { timber: s.timber as string } : {}) };
  if (!family && !Object.keys(want).length) return { ok: false, error: 'name a country, a family of loads, or a design code' };
  const refused = await chooseDesign(want);
  if (refused) return { ok: false, error: refused };
  const data = { ...(family ? { codes: family } : {}), design: codesInForce() };
  if (!family) return { ok: true, data };
  const annex = (home?.basis.settings as { codeInput?: EcBasisInput } | undefined)?.codeInput?.annex;
  const nameAnnex = () => { if (annex && regulationsStore.roles.basis.adapterId === EC_BASIS) stateBasis({ annex }); };
  if (family === loadFamilyOfRegulations(regulationsStore.roles)) { nameAnnex(); return { ok: true, data }; }
  const r = regulationsStore.requestStack(FAMILY_STACKS[family]);
  if (r.kind === 'refused') return { ok: false, error: r.problems.map((p) => te(p)).join(' · ') };
  nameAnnex();
  if (r.kind === 'applied') return { ok: true, data };
  proNav.showTab('loads');
  return { ok: true, stays: true, data: { ...data, waiting: 'the loads generated with the other codes are reviewed in the Loads panel, now open, before the change takes effect' } };
}

export const useCodes = (): AppCommand => ({
  id: 'use_codes', label: t('autoLoad.family'),
  says: 'the codes of the project: a country, or a family of loads, brings its loads, concrete, steel and timber codes; name a design code to keep the others',
  takes: { country: oneOf(...COUNTRIES), family: { doc: 'a family of loads by name, where no country says it', read: oneOf(...LOAD_FAMILY_CHOICES).read }, concrete: oneOf(...SHEET_CODE_LIST), steel: oneOf(...STEEL_SHEET_CODE_LIST), timber: oneOf(...TIMBER) },
  run: choose,
});
