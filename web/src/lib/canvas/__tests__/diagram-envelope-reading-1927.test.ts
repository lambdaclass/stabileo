import { it, expect, beforeEach, afterEach } from 'vitest';
import { render } from 'svelte/server';
import { modelStore, resultsStore, uiStore } from '../../store';
import { initSolver } from '../../engine/wasm-solver';
import { computeDiagramValueAt } from '../../engine/diagrams';
import { envelopeSources } from '../../engine/envelope-sources';
import { readDiagram } from '../diagram-query';
import { stressMapWithheld } from '../../store/result-view';
import type { AnalysisResults } from '../../engine/types';

beforeEach(async () => {
  await initSolver();
  uiStore.analysisMode = '2d';
  uiStore.liveCalc = false;
});
afterEach(() => {
  resultsStore.clear();
  resultsStore.forgetView();
  modelStore.clear();
});

function oppositeTipLoads() {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, 0);
  const member = modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed');
  const down = modelStore.addLoadCase('Down', 'D'), up = modelStore.addLoadCase('Up', 'L');
  modelStore.addNodalLoad(b, 0, -10, 0, down);
  modelStore.addNodalLoad(b, 0, 5, 0, up);
  const one = modelStore.addCombination('Unit 1', [{ caseId: down, factor: 1 }]);
  const two = modelStore.addCombination('Unit 2', [{ caseId: up, factor: 1 }]);
  const r = modelStore.solveCombinations(false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults(r.perCase, r.perCombo, r.envelope);
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'moment';
  return { member, combos: [r.perCombo.get(one)!, r.perCombo.get(two)!] };
}

it('#1927 a point on a drawn plane envelope reads the Min and Max of its combinations, not one value from its mixed end forces', () => {
  const { member, combos } = oppositeTipLoads();
  const envelope = resultsStore.screen.envelope2D!;
  expect(resultsStore.screen.envelopeActive).toBe(true);
  expect(resultsStore.queryable2D).not.toBeNull();
  const states = envelopeSources(envelope) as AnalysisResults[];
  for (const t of [0.25, 0.5, 0.75]) {
    const each = combos.map(c => -computeDiagramValueAt('moment', t, c.elementForces.find(f => f.elementId === member)!));
    const reading = readDiagram('moment', member, t, { forces: id => resultsStore.getElementForces(id), envelope, envelopeStates: states, moving: false });
    expect(reading?.bounds?.[0]).toBeCloseTo(Math.min(...each), 9);
    expect(reading?.bounds?.[1]).toBeCloseTo(Math.max(...each), 9);
    expect(reading?.bounds?.[0]).toBeLessThan(0);
    expect(reading?.bounds?.[1]).toBeGreaterThan(0);
  }
  expect(readDiagram('moment', member, 0.5, { forces: id => resultsStore.getElementForces(id), envelope, envelopeStates: states, moving: false })?.bounds)
    .toEqual([expect.closeTo(-20, 9), expect.closeTo(10, 9)]);
});

it('#1927 without its combinations an envelope reads only its drawn stations, and nothing between them', () => {
  const { member } = oppositeTipLoads();
  const envelope = resultsStore.screen.envelope2D!;
  const source = { forces: (id: number) => resultsStore.getElementForces(id), envelope, envelopeStates: [], moving: false };
  const curve = envelope.moment.elements.find(e => e.elementId === member)!;
  const i = curve.tPositions.indexOf(0.5);
  expect(i).toBeGreaterThan(-1);
  expect(readDiagram('moment', member, 0.5, source)?.bounds).toEqual([-curve.posValues[i]!, -curve.negValues[i]!]);
  const between = (curve.tPositions[i]! + curve.tPositions[i + 1]!) / 2;
  expect(readDiagram('moment', member, between, source)).toEqual({ value: null });
});

it('#1927 a single solved state still reads its one value', () => {
  const { member, combos } = oppositeTipLoads();
  const forces = combos[0]!.elementForces.find(f => f.elementId === member)!;
  const reading = readDiagram('moment', member, 0.5, { forces: () => forces, envelope: null, envelopeStates: [], moving: false });
  expect(reading).toEqual({ value: computeDiagramValueAt('moment', 0.5, forces) });
  expect(reading?.bounds).toBeUndefined();
});

it('#1927 an envelope offers no load-state forces to a section or stress readout, and a combination does', () => {
  const { member, combos } = oppositeTipLoads();
  expect(resultsStore.getElementForces(member)).toBeDefined();
  expect(resultsStore.loadStateForces(member)).toBeUndefined();
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = [...modelStore.combinations][0]!.id;
  expect(resultsStore.loadStateForces(member)).toEqual(combos[0]!.elementForces.find(f => f.elementId === member));
  expect(resultsStore.screen.envelopeActive).toBe(false);
});

it('#1927 a stress colour map paints no envelope, and paints a combination and the force maps', () => {
  oppositeTipLoads();
  resultsStore.diagramType = 'colorMap';
  for (const kind of ['stressRatio', 'vonMises', 'sigmaMax', 'tauMax', 'stress'] as const) {
    resultsStore.colorMapKind = kind;
    expect(stressMapWithheld(), kind).toBe(true);
  }
  resultsStore.colorMapKind = 'moment';
  expect(stressMapWithheld()).toBe(false);
  resultsStore.colorMapKind = 'vonMises';
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = [...modelStore.combinations][0]!.id;
  expect(stressMapWithheld()).toBe(false);
});

it('#1927 the element panel computes no stresses from an envelope and labels its end forces as per-end envelope values; a combination gets its stresses', async () => {
  const { member } = oppositeTipLoads();
  uiStore.selectElement(member);
  const { default: ElementDetails } = await import('../../../components/property/ElementDetails.svelte');
  const envelope = render(ElementDetails, { props: { showResults: true } }).body;
  expect(envelope).toContain('data-testid="prop-envelope-end-forces"');
  expect(envelope).toContain('data-testid="prop-envelope-no-stress"');
  expect(envelope).not.toContain('σ_vm:');
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = [...modelStore.combinations][0]!.id;
  const combo = render(ElementDetails, { props: { showResults: true } }).body;
  expect(combo).toContain('σ_vm:');
  expect(combo).not.toContain('prop-envelope-end-forces');
  expect(combo).not.toContain('prop-envelope-no-stress');
});
