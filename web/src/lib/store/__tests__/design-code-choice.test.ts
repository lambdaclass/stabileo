import { beforeEach, describe, expect, it } from 'vitest';
import { defaultRegulations, REGULATIONS_SCHEMA_VERSION } from '../../codes/roles';
import { modelStore } from '../model.svelte';
import { regulationsStore } from '../regulations.svelte';
import { bindConcreteOfSheet, bindSteelOfSheet, concreteSheetOf, steelSheetOf } from '../design-code-choice';
import { SHEET_CODES, SHEET_CODE_LIST } from '../../rc-sheets/types';
import { STEEL_SHEET_CODES, STEEL_SHEET_CODE_LIST } from '../../steel-sheets/codes';
import { te } from '../../i18n/engine-text';
import { setLocale } from '../../i18n/store.svelte';
import { steelSheetCode } from '../steel-sheets.svelte';
import { regulationsForCountry } from '../../codes/country-defaults';

beforeEach(() => {
  modelStore.clear();
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: defaultRegulations() };
  setLocale('en');
});

describe('one concrete and one steel code for the project and its sheets', () => {
  it('maps every sheet code to a role option and back', () => {
    for (const code of SHEET_CODE_LIST) expect(concreteSheetOf(SHEET_CODES[code].option)).toBe(code);
    for (const code of STEEL_SHEET_CODE_LIST) expect(steelSheetOf(STEEL_SHEET_CODES[code].adapterId)).toBe(code);
    expect(concreteSheetOf(null)).toBeUndefined();
  });

  it('binds the project role the sheet code stands for, and leaves a role already in place untouched', () => {
    const before = JSON.stringify(regulationsStore.roles.concrete);
    bindConcreteOfSheet('cirsoc201-2025');
    expect(JSON.stringify(regulationsStore.roles.concrete)).toBe(before);
    bindConcreteOfSheet('aci318-19');
    expect(regulationsStore.roles.concrete.adapterId).toBe('aci-aisc');
    bindSteelOfSheet('aisc360-22');
    expect(regulationsStore.roles.steel.adapterId).toBe('aisc360-22');
  });

  it('keeps the member design desk to the code it implements, and says why when the project names another', () => {
    expect(regulationsStore.concreteDesignCode()).toBe('cirsoc');
    expect(regulationsStore.concreteDesignProblem()).toBeNull();
    bindConcreteOfSheet('en1992-1-1');
    expect(regulationsStore.roles.concrete.adapterId).toBe('eurocode');
    expect(regulationsStore.usable('concrete')).toBe(true);
    expect(regulationsStore.concreteDesignCode()).toBeNull();
    expect(te(regulationsStore.concreteDesignProblem()!)).toBe('Eurocode 2 — EN 1992-1-1 (2004) applies in the reinforcement sheets; member design does not implement it yet.');
  });
});

describe('the steel sheets open on the project\'s steel code', () => {
  it('a Colombian project on NSR-10 F.2, a Mexican one on AISC 360-22, whatever family its loads are of', () => {
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: regulationsForCountry('CO') };
    expect(steelSheetCode()).toBe('nsr10-f2');
    modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: regulationsForCountry('MX') };
    expect(steelSheetCode()).toBe('aisc360-22');
    bindSteelOfSheet('en1993-1-1');
    expect(steelSheetCode()).toBe('en1993-1-1');
  });
});
