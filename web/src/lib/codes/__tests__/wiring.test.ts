import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useCodes } from '../../ai/app-control/codes';
import { getMaterialPresets } from '../../data/material-presets';
import { rebarOfCountry } from '../../data/reinforcing-steels';
import { DESIGN_CODES } from '../../data/section-catalog';
import { ALL_PROFILES } from '../../data/steel-profiles';
import { ALL_GRADES, MATERIAL_DESIGN_CODES } from '../../data/structural-grades';
import { seedProStarterLibrary, starterFor } from '../../pro/pro-starter-library';
import { SHEET_CODES, SHEET_CODE_LIST } from '../../rc-sheets/types';
import { STEEL_SHEET_CODES, STEEL_SHEET_CODE_LIST } from '../../steel-sheets/codes';
import { historyStore, modelStore, uiStore } from '../../store';
import { designData } from '../../store/design-data';
import { sheetCode } from '../../store/rc-sheets.svelte';
import { regulationsStore } from '../../store/regulations.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { designCodesOf, regulationsForCountry } from '../country-defaults';
import { hasLoadModule } from '../families';
import { FAMILY_STACKS, LOAD_FAMILY_CHOICES } from '../families/stacks';
import { JURISDICTIONS, jurisdictionOfLoadFamily, jurisdictionOfOption } from '../jurisdictions';
import { allOptionsForRole, findOption, LOAD_AFFECTING_ROLES, REGULATION_ROLES, validateStack } from '../roles';

const COUNTRIES = JURISDICTIONS.map((j) => j.id);
/** The pickers' id of each steel code, where a sheet's differs from its country's. */
const PICKED = { AR: 'cirsoc-301', US: 'aisc-360', EU: 'eurocode-3', IN: 'is-800', BR: 'nbr-8800', MX: 'ntc-acero', EC: 'nec-se-ac', CL: 'nch-427', CO: 'nsr-10', PE: 'e-090', BD: 'bnbc-2020', ID: 'sni-1729', TR: 'cythye', ES: 'codigo-estructural', IT: 'ntc-2018' } as const;
const METAL: Partial<Record<string, string>> = { US: 'aisc-360-22', EU: 'en-1993-1-1', CO: 'nsr-10-f' };

beforeEach(() => { historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear(); });
afterEach(() => { modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('every code reaches a sheet, its loads, its materials and its sections', () => {
  it('a design option with sheets has one, and a sheet has its option', () => {
    const sheets = { concrete: SHEET_CODE_LIST.map((c) => SHEET_CODES[c].option), steel: STEEL_SHEET_CODE_LIST.map((c) => STEEL_SHEET_CODES[c].adapterId) };
    for (const role of ['concrete', 'steel'] as const) {
      expect(new Set(sheets[role]).size, role).toBe(sheets[role].length);
      for (const id of sheets[role]) expect(findOption(id), id).toMatchObject({ role, tools: { sheets: true } });
      expect(allOptionsForRole(role).filter((o) => o.tools?.sheets && !sheets[role].includes(o.adapterId)).map((o) => o.adapterId), role).toEqual([]);
    }
  });

  it.each(LOAD_FAMILY_CHOICES)('%s: every load role has the module that generates it, and a country', (family) => {
    const stack = Object.entries(FAMILY_STACKS[family]).filter(([, id]) => id);
    for (const [role, id] of stack) {
      expect(hasLoadModule(id!), `${role} ${id}`).toBe(true);
      expect(findOption(id!), id!).toMatchObject({ role });
    }
    expect(stack.map(([r]) => r)).toEqual(expect.arrayContaining(['basis', 'loads', 'wind']));
    expect(jurisdictionOfLoadFamily(family)).toBeDefined();
  });

  it.each(COUNTRIES)('%s: a new project binds codes that hold together, each its own where it has one', (country) => {
    const roles = regulationsForCountry(country), own = JURISDICTIONS.find((j) => j.id === country)!;
    expect(validateStack(roles).problems.filter((p) => p.severity === 'error')).toEqual([]);
    for (const role of REGULATION_ROLES) {
      const mine = own.options.filter((o) => findOption(o)?.role === role && (LOAD_AFFECTING_ROLES.includes(role) || findOption(o)?.tools?.sheets));
      if (mine.length && roles[role].adapterId) expect(jurisdictionOfOption(roles[role].adapterId!)?.id, `${country} ${role}`).toBe(country);
    }
  });

  it.each(COUNTRIES)('%s: the sheets follow the codes a new project starts with', (country) => {
    modelStore.model.regulations = { version: modelStore.model.regulations?.version ?? 1, roles: regulationsForCountry(country) } as never;
    const { concrete, steel } = designCodesOf(country);
    expect(SHEET_CODES[sheetCode()].option, 'concrete').toBe(concrete);
    expect(STEEL_SHEET_CODES[steelSheets.code].adapterId, 'steel').toBe(steel);
  });

  it.each(COUNTRIES)('%s: a new project has its materials and bars in the catalogue', (country) => {
    expect(seedProStarterLibrary(country)).toBe(true);
    const { concrete, steel } = starterFor(country), ids = getMaterialPresets().map((p) => p.gradeId);
    expect(ids).toContain(concrete);
    if (steel) expect(ids).toContain(steel);
    const bar = rebarOfCountry(country);
    expect(bar || ['AR', 'BO'].includes(country), `bars of ${country}`).toBeTruthy();
    if (bar) expect(designData()).toMatchObject({ rebarGrade: bar.name, rebarFy: bar.fy });
  });

  it.each(STEEL_SHEET_CODE_LIST)('%s: the pickers offer its steels and its sections', (code) => {
    const country = STEEL_SHEET_CODES[code].country, id = PICKED[country];
    const sections = DESIGN_CODES.find((c) => c.id === id)!, metals = MATERIAL_DESIGN_CODES.find((c) => c.id === (METAL[country] ?? id))!;
    expect(sections.region).toBe(country);
    expect(metals.region).toBe(country);
    expect(sections.families.every((f) => ALL_PROFILES.some((p) => p.family === f))).toBe(true);
    expect(ALL_GRADES.filter((g) => g.family === 'hot-rolled' && metals.gradeRegions.includes(g.region)).length).toBeGreaterThan(1);
    expect(metals.gradeRegions).toContain(sections.gradeRegion ?? country);
  });
});

describe('changing country moves loads and design together', () => {
  const roles = () => regulationsStore.roles;
  const load = (family: keyof typeof FAMILY_STACKS) => { regulationsStore.requestStack(FAMILY_STACKS[family]); regulationsStore.applyPending('loadRegulation'); };

  it('the design codes still on the first country\'s own follow the loads, and both sheets with them', () => {
    modelStore.model.regulations = { version: 1, roles: regulationsForCountry('AR') } as never;
    load('brazil');
    expect([roles().concrete.adapterId, roles().steel.adapterId, roles().timber.adapterId]).toEqual(['nbr6118-2023', 'nbr8800-2024', 'nbr7190-2022']);
    expect([sheetCode(), steelSheets.code]).toEqual(['nbr6118-2023', 'nbr8800-2024']);
    expect(roles().steel.state).toBe('applied');
    load('cirsoc');
    expect([sheetCode(), steelSheets.code]).toEqual(['cirsoc201-2025', 'cirsoc301-2018']);
  });

  it('a design code the user chose stays, and one only looked at does not move', async () => {
    modelStore.model.regulations = { version: 1, roles: regulationsForCountry('AR') } as never;
    await steelSheets.setCode('aisc360-22');
    regulationsStore.requestStack(FAMILY_STACKS.brazil);
    expect(roles().concrete.adapterId).toBe('cirsoc');
    regulationsStore.cancelPending();
    expect(roles().concrete.adapterId).toBe('cirsoc');
    load('brazil');
    expect(roles().steel.adapterId).toBe('aisc360-22');
    expect(steelSheets.code).toBe('aisc360-22');
    expect(roles().concrete.adapterId).toBe('nbr6118-2023');
  });

  it.each(COUNTRIES)('%s: the assistant\'s use_codes puts both sheets on its codes', async (country) => {
    modelStore.model.regulations = { version: 1, roles: regulationsForCountry(country === 'US' ? 'AR' : 'US') } as never;
    expect(await useCodes().run({ country }, { draft: false, apply: async () => ({ ok: true }), discard: () => {} })).toMatchObject({ ok: true });
    const want = designCodesOf(country);
    expect(SHEET_CODES[sheetCode()].option).toBe(want.concrete);
    expect(STEEL_SHEET_CODES[steelSheets.code].adapterId).toBe(want.steel);
  });
});
