import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { envelopeOver } from '../../engine/result-scopes';
import { t } from '../../i18n';
import Picker from '../../../components/toolbar/ResultsViewPicker.svelte';
import ResultsTable from '../../../components/tables/ResultsTable.svelte';

let combos: { light: number; lateral: number };

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  historyStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 3);
  modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed3d');
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const dead = modelStore.addLoadCase('Test dead', 'D');
  const wind = modelStore.addLoadCase('Test wind', 'W');
  modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0, dead);
  modelStore.addNodalLoad3D(b, 5, 0, 0, 0, 0, 0, wind);
  combos = {
    light: modelStore.addCombination('1.0D', [{ caseId: dead, factor: 1 }]),
    lateral: modelStore.addCombination('1.2D+1.6W', [{ caseId: dead, factor: 1.2 }, { caseId: wind, factor: 1.6 }]),
  };
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  publishCombinations3D(r);
});
afterEach(() => { resultsStore.viewEnvelope3D(null); resultsStore.activeView = 'single'; uiStore.analysisMode = '3d'; });

const envelopeOptions = (html: string) =>
  [...html.split('</select>')[0]!.matchAll(/<option value="envelope"[^>]*>(.*?)<\/option>/gs)].map(m => m[1]!.replace(/<!--.*?-->/gs, '').trim());

const selectors = [['ResultsViewPicker', () => render(Picker).body], ['ResultsTable', () => render(ResultsTable).body]] as const;

it.each(selectors)('#2491 %s offers a shown named envelope whose sources are unavailable, under its name', (_, html) => {
  const empty = { id: 8, name: 'Empty', comboIds: [] };
  resultsStore.viewEnvelope3D(null, empty.name, empty);
  resultsStore.activeView = 'envelope';
  expect(resultsStore.fullEnvelope3D).toBeNull();
  const options = envelopeOptions(html());
  expect(options).toHaveLength(1);
  expect(options[0]).toContain(empty.name);
  expect(options[0]).toContain(t('pro.noResults'));
  expect(html()).toMatch(/<option value="envelope"[^>]*selected/);
});

it.each(selectors)('#2491 %s names a shown named envelope with results by its name', (_, html) => {
  resultsStore.viewEnvelope3D(envelopeOver(resultsStore.perCombo3D, [combos.lateral])!, 'Wind only', { comboIds: [combos.lateral] });
  resultsStore.activeView = 'envelope';
  const options = envelopeOptions(html());
  expect(options).toEqual(['Wind only']);
});

it.each(selectors)('#2491 %s offers the active envelope under the envelope label when no named one is shown', (_, html) => {
  expect(resultsStore.fullEnvelope3D).not.toBeNull();
  const options = envelopeOptions(html());
  expect(options).toHaveLength(1);
  expect(options[0]).not.toContain('Wind only');
});

it.each(selectors)('#2491 %s offers no envelope when there is none and none is shown', (_, html) => {
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const r = modelStore.solveCombinations3D(false, false, true);
  if (r && typeof r !== 'string') publishCombinations3D(r);
  resultsStore.viewEnvelope3D(null);
  resultsStore.activeView = 'single';
  expect(resultsStore.fullEnvelope3D).toBeNull();
  expect(envelopeOptions(html())).toEqual([]);
});
