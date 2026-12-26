import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { tabManager } from '../../store/tabs.svelte';
import { workingCountry, misreportedCountry, setWorkingCountry } from '../../store/working-country';
import { correctMisreportedCountry, seedProStarterLibrary } from '../pro-starter-library';
import { regulationsForCountry } from '../../codes/country-defaults';
import { setLocale } from '../../i18n';

const basis = () => modelStore.model.regulations?.roles.basis.adapterId;

function phone(languages: string[], timeZone: string) {
  vi.stubGlobal('navigator', { ...globalThis.navigator, languages, language: languages[0] });
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation((() => ({ resolvedOptions: () => ({ timeZone }) })) as never);
}

function storage() {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
}

function bornIn(country: string) {
  setWorkingCountry(country);
  modelStore.clear();
  setWorkingCountry(null);
}

const saved = () => { tabManager.init(); return JSON.parse(JSON.stringify([{ ...tabManager.tabs[0]!, modelSnapshot: modelStore.snapshot(), analysisMode: 'pro' }])); };

describe('a project begun on a phone that reports «Español (Estados Unidos)»', () => {
  beforeEach(() => { setLocale('es'); setWorkingCountry(null); historyStore.clear(); uiStore.analysisMode = 'pro'; phone(['es-US', 'es'], 'America/Argentina/Buenos_Aires'); storage(); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); setWorkingCountry('AR'); setLocale('en'); });

  it('is born with the codes of the country its clock is in', () => {
    expect(workingCountry()).toBe('AR');
    expect(misreportedCountry()).toBe('US');
    modelStore.clear();
    expect(basis()).toBe('cirsoc101-2025-basis');
  });

  it('kept empty with the codes of the United States, takes its own country\'s when its tab opens again', () => {
    bornIn('US');
    seedProStarterLibrary('US');
    const tabs = saved();
    expect(tabs[0].modelSnapshot.regulations.roles.basis.adapterId).not.toBe('cirsoc101-2025-basis');
    tabManager.restoreSession(tabs, tabs[0].id);
    expect(modelStore.model.regulations?.roles).toEqual(regulationsForCountry('AR'));
    expect(modelStore.materials.get(2)?.gradeId).toBe('cirsoc-h30');
  });

  it('keeps its codes once it holds anything, or once one was chosen', () => {
    bornIn('US');
    seedProStarterLibrary('US');
    modelStore.addNode(0, 0, 0);
    expect(correctMisreportedCountry()).toBe(false);
    expect(basis()).not.toBe('cirsoc101-2025-basis');

    bornIn('US');
    seedProStarterLibrary('US');
    const r = modelStore.model.regulations!;
    modelStore.model.regulations = { ...r, roles: { ...r.roles, concrete: regulationsForCountry('DE').concrete } };
    expect(correctMisreportedCountry()).toBe(false);
    expect(modelStore.model.regulations?.roles.concrete.adapterId).toBe('eurocode');
  });

  it('codes of the United States chosen on purpose stay in an empty project, through other tabs and a saved session', () => {
    modelStore.clear();
    tabManager.restoreSession(saved(), tabManager.tabs[0]!.id);
    const id = tabManager.tabs[0]!.id;
    modelStore.model.regulations = { ...modelStore.model.regulations!, roles: regulationsForCountry('US') };
    tabManager.createTab();
    tabManager.switchTab(id);
    expect(modelStore.model.regulations?.roles).toEqual(regulationsForCountry('US'));
    tabManager.restoreSession(saved(), id);
    expect(modelStore.model.regulations?.roles).toEqual(regulationsForCountry('US'));
  });

  it('is left alone where the browser reports the country worked in', () => {
    vi.restoreAllMocks();
    phone(['es-US'], 'America/New_York');
    bornIn('US');
    expect(misreportedCountry()).toBeNull();
    expect(correctMisreportedCountry()).toBe(false);
  });
});
