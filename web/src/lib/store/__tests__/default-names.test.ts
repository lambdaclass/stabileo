import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { followLanguage } from '../default-names';
import { DEFAULT_CASE_NAME_KEYS, DEFAULT_STEEL_NAME_KEY } from '../../model/default-loads';
import { PUBLIC_KEY_PREFIXES } from '../../i18n/public-prefixes';
import { tAt } from '../../i18n/store.svelte';

const english = { cases: { D: tAt(DEFAULT_CASE_NAME_KEYS.D, 'en'), L: tAt(DEFAULT_CASE_NAME_KEYS.L, 'en'), W: tAt(DEFAULT_CASE_NAME_KEYS.W, 'en'), E: tAt(DEFAULT_CASE_NAME_KEYS.E, 'en') }, steel: tAt(DEFAULT_STEEL_NAME_KEY, 'en') };
const names = () => modelStore.model.loadCases.map((c) => c.name);

describe('the names a new model is given', () => {
  beforeEach(() => modelStore.clear());

  it('are public keys, so a model named before the app dictionaries load is not named with the keys', () => {
    for (const key of [...Object.values(DEFAULT_CASE_NAME_KEYS), DEFAULT_STEEL_NAME_KEY]) {
      expect(PUBLIC_KEY_PREFIXES.some((p) => key.startsWith(p)), key).toBe(true);
    }
  });

  it('follow the language while untouched, including names that are still raw keys', () => {
    modelStore.model.loadCases = modelStore.model.loadCases.map((c, i) => (i === 0 ? { ...c, name: 'exData.case.dead' } : c));
    expect(followLanguage(english)).toBe(true);
    expect(names().slice(0, 4)).toEqual(['Dead load', english.cases.L, english.cases.W, english.cases.E]);
    expect(modelStore.materials.get(1)!.name).toBe('Steel A36');
    expect(followLanguage(english)).toBe(false);
  });

  it('when the language has not changed, only repair names that are still keys', () => {
    modelStore.model.loadCases = modelStore.model.loadCases.map((c, i) => (i === 0 ? { ...c, name: 'Dead Load' } : i === 1 ? { ...c, name: 'exData.case.live' } : c));
    followLanguage(english, true);
    expect(names().slice(0, 2)).toEqual(['Dead Load', english.cases.L]);
  });

  it('leave a name the user wrote', () => {
    modelStore.model.loadCases = modelStore.model.loadCases.map((c, i) => (i === 1 ? { ...c, name: 'Oficinas' } : c));
    modelStore.model.materials = new Map([[1, { ...modelStore.materials.get(1)!, name: 'Mi acero' }]]);
    followLanguage(english);
    expect(names()[1]).toBe('Oficinas');
    expect(modelStore.materials.get(1)!.name).toBe('Mi acero');
  });
});
