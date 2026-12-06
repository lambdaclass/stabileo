import { afterEach, beforeEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { featuresForMode, unitFeatureProfile } from '../../../../config/public-features.mjs';
import { axesStore } from '../../../lib/axes/axes.svelte';
import { DEFAULT_AXES } from '../../../lib/axes/frame';
import { ensureLocale, setLocale } from '../../../lib/i18n';
import { solveCombinations2D, validateAndSolve2D, validateAndSolve2DAsync } from '../../../lib/engine/solver-service';
import { modelStore, uiStore } from '../../../lib/store';
import ContextHelp from '../../property/ContextHelp.svelte';
import ToolLoadOptions from '../../floating-tools/ToolLoadOptions.svelte';
import ToolNodeOptions from '../../floating-tools/ToolNodeOptions.svelte';

beforeEach(async () => {
  modelStore.clear();
  setLocale('it');
  await ensureLocale('it');
});
afterEach(() => {
  modelStore.clear();
  axesStore.reset();
  setLocale('en');
});

it.each(['+Z', '+Y'] as const)('known wrong result: #2595 — Italian planar controls with %s up', up => {
  axesStore.choice = { ...DEFAULT_AXES, up };
  uiStore.analysisMode = '2d';
  uiStore.loadType = 'nodal';
  modelStore.addNode(0, 0);
  uiStore.currentTool = 'influenceLine';
  uiStore.showHelpPanel = true;
  const help = render(ContextHelp).body;
  const effectiveUp = featuresForMode(unitFeatureProfile()).globalAxes ? up : DEFAULT_AXES.up;
  const [vertical, normal] = effectiveUp === '+Y' ? ['y', 'z'] : ['z', 'y'];
  expect(help).toContain(`R${vertical}, Rx, M${normal}`);
  expect(help).toContain('M, V, N');
  expect(render(ToolLoadOptions).body).toContain(`title="Momento flettente (M${normal})"`);
});

it.each(['3d', 'pro'] as const)('known wrong result: #2595 — Italian working planes and global moments in %s', mode => {
  uiStore.analysisMode = mode;
  uiStore.nodeMode = 'create';
  uiStore.loadType = 'nodal';
  const planes = render(ToolNodeOptions).body;
  expect(planes).toContain('title="Piano XY (suolo)"');
  expect(planes).toContain('title="Piano XZ (frontale)"');
  expect(render(ToolLoadOptions).body).toContain('title="Momento in X"');
});

it.each(['+Z', '+Y'] as const)('known wrong result: #2595 — the external stability check identifies missing vertical restraint with %s up', up => {
  axesStore.choice = { ...DEFAULT_AXES, up };
  const left = modelStore.addNode(0, 0), right = modelStore.addNode(4, 0);
  modelStore.addElement(left, right, 'frame');
  const mid = modelStore.addNode(2, 1);
  modelStore.addElement(left, mid, 'frame');
  for (const node of [left, mid, right]) modelStore.addSupport(node, 'rollerZ');
  modelStore.addNodalLoad(right, 0, -1);
  expect(validateAndSolve2D(modelStore.model)).toContain('nessun vincolo verticale');
});

it.each(['+Z', '+Y'] as const)('known wrong result: #2595 — stable loaded frame with %s up solves', up => {
  axesStore.choice = { ...DEFAULT_AXES, up };
  const left = modelStore.addNode(0, 0), right = modelStore.addNode(4, 0);
  modelStore.addElement(left, right, 'frame');
  const mid = modelStore.addNode(2, 1);
  modelStore.addElement(left, mid, 'frame');
  modelStore.addSupport(left, 'pinned');
  modelStore.addSupport(right, 'rollerX');
  modelStore.addNodalLoad(mid, 0, -1);
  const result = validateAndSolve2D(modelStore.model);
  if (!result || typeof result === 'string') throw new Error(String(result));
  expect(result.displacements.find(d => d.nodeId === mid)?.uz).toBeLessThan(0);
  expect([...result.reactions.values()].reduce((sum, r) => sum + r.rz, 0)).toBeCloseTo(1, 12);
});

it.each(['+Z', '+Y'] as const)('known wrong result: #2595 — Portuguese refusal identifies the differing spatial coordinate with %s up', async up => {
  setLocale('pt');
  await ensureLocale('pt');
  axesStore.choice = { ...DEFAULT_AXES, up };
  const expectedUp = featuresForMode(unitFeatureProfile()).globalAxes ? up : DEFAULT_AXES.up;
  expect(axesStore.choice.up).toBe(expectedUp);
  const base = modelStore.addNode(0, 0, 0), tip = modelStore.addNode(0, 0, 2);
  modelStore.addElement(base, tip, 'frame');
  modelStore.addSupport(base, 'fixed');
  modelStore.addNodalLoad(tip, 0, -1);
  const model = modelStore.model;
  const cases = [...modelStore.loadCases.values()];
  const combo = { id: 1, name: 'one', factors: [{ caseId: cases[0].id, factor: 1 }] };
  for (const refusal of [validateAndSolve2D(model), await validateAndSolve2DAsync(model), solveCombinations2D(model, cases, [combo])]) {
    expect(refusal).toContain('coordenadas espaciais');
    expect(refusal).toContain('diferem em ' + expectedUp.slice(1) + ' (2.000 m)');
  }
});

it.each(['+Z', '+Y'] as const)('known wrong result: #2595 — the refused submillimetre offset is visible with %s up', async up => {
  setLocale('pt');
  await ensureLocale('pt');
  axesStore.choice = { ...DEFAULT_AXES, up };
  const expectedUp = featuresForMode(unitFeatureProfile()).globalAxes ? up : DEFAULT_AXES.up;
  expect(axesStore.choice.up).toBe(expectedUp);
  const base = modelStore.addNode(0, 0, 0), tip = modelStore.addNode(0, 0, 0.0004);
  modelStore.addElement(base, tip, 'frame');
  modelStore.addSupport(base, 'fixed');
  modelStore.addNodalLoad(tip, 0, -1);
  const model = modelStore.model;
  const cases = [...modelStore.loadCases.values()];
  const combo = { id: 1, name: 'one', factors: [{ caseId: cases[0].id, factor: 1 }] };
  for (const refusal of [validateAndSolve2D(model), await validateAndSolve2DAsync(model), solveCombinations2D(model, cases, [combo])]) {
    expect(refusal).toContain('coordenadas espaciais');
    expect(refusal).toContain('diferem em ' + expectedUp.slice(1) + ' (0.0004000 m)');
  }
});
