import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { initSolver } from '../../lib/engine/wasm-solver';
import { i18n } from '../../lib/i18n';
import { modelStore, uiStore } from '../../lib/store';
import { useCodeCombinations } from '../../lib/store/code-combinations';
import { setWorkingCountry } from '../../lib/store/working-country';
import CodeCombinationsNotice from '../pro/CodeCombinationsNotice.svelte';

beforeAll(async () => { await initSolver(); });
afterEach(() => { setWorkingCountry('AR'); modelStore.clear(); uiStore.analysisMode = '3d'; });

const body = () => render(CodeCombinationsNotice).body;

it('offers the code’s combinations, asks for the wind’s level, and is nothing where nothing is missing', () => {
  i18n.locale = 'es'; setWorkingCountry('AR'); uiStore.analysisMode = 'pro'; modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 4);
  modelStore.addElement(a, b);
  modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0, 1);
  expect(body()).not.toContain('code-combinations');
  modelStore.addNodalLoad3D(b, 0, 0, -10, 0, 0, 0, 2);
  modelStore.addNodalLoad3D(b, 10, 0, 0, 0, 0, 0, 3);
  expect(body()).toMatch(/data-kind="missing"[\s\S]*code-combinations-use/);
  expect(body()).not.toContain('wind-by-hand-confirm');
  useCodeCombinations();
  expect(body()).toMatch(/data-kind="wind"[\s\S]*wind-by-hand-confirm/);
});

it('says a wind multiplied by its own factor holds nothing, apart from the warnings', () => {
  i18n.locale = 'es'; setWorkingCountry('CL'); uiStore.analysisMode = 'pro'; modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 4);
  modelStore.addElement(a, b);
  for (const c of [1, 3]) modelStore.addNodalLoad3D(b, 10, 0, -10, 0, 0, 0, c);
  useCodeCombinations();
  expect(body()).toMatch(/class="sc note[^"]*"[^>]*data-kind="windNote"[\s\S]*1,6[\s\S]*wind-by-hand-confirm/);
});

it.each([
  'ProCombinationsList', 'ProFoundationResults', 'desk/DesignDesk', 'rc-sheets/ProRcSheetsTab', 'rc-sheets/RcSheetsWorkspace',
  'steel-sheets/ProSteelSheetsTab', 'steel-sheets/SteelSheetsWorkspace', 'other-sheets/ProOtherSheetsTab', 'other-sheets/OtherSheetsWorkspace',
])('%s shows it', (name) => {
  expect(readFileSync(new URL(`../pro/${name}.svelte`, import.meta.url), 'utf8')).toContain('<CodeCombinationsNotice />');
});
