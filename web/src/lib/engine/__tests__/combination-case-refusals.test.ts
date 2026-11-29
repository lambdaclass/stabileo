import { afterEach, beforeEach, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { recordEnvelopeSources } from '../envelope-sources';

const refusal = { structuredDiagnostics: [{ code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE' }] };
const clean = () => ({ displacements: [], reactions: [], elementForces: [] });
let a = 0, b = 0, ab = 0, onlyA = 0;

beforeEach(() => {
  modelStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const n1 = modelStore.addNode(0, 0, 0), n2 = modelStore.addNode(3, 0, 0);
  modelStore.addElement(n1, n2); modelStore.addSupport(n1, 'fixed3d');
  a = modelStore.addLoadCase('A', 'D');
  b = modelStore.addLoadCase('B', 'L');
  ab = modelStore.addCombination('A+B', [{ caseId: a, factor: 1 }, { caseId: b, factor: 1 }]);
  onlyA = modelStore.addCombination('A', [{ caseId: a, factor: 1.4 }]);
});
afterEach(() => { resultsStore.clear(); });

function publishWithFailedCase() {
  resultsStore.setResults3D(clean() as never);
  resultsStore.setCombinationResults3D(
    new Map([[a, clean()]]) as never,
    new Map([[ab, clean()], [onlyA, clean()]]) as never,
    null, [], new Map([[b, 'case B failed']]),
  );
}

it('a combination over a case that failed to solve is not selectable', () => {
  publishWithFailedCase();
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = ab;
  expect(resultsStore.results3D).toBeNull();
  expect(resultsStore.displaySets3D.combos.has(ab)).toBe(false);
});

it('a combination that does not use the failed case is still selectable', () => {
  publishWithFailedCase();
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = onlyA;
  expect(resultsStore.results3D).not.toBeNull();
  expect(resultsStore.displaySets3D.combos.has(onlyA)).toBe(true);
});

it('the first combination selected after a publish skips one over a failed case', () => {
  publishWithFailedCase();
  expect(resultsStore.activeComboId).toBe(onlyA);
});

it('a refused envelope or combination is withheld in the envelope and combination views', () => {
  resultsStore.setResults3D(clean() as never);
  resultsStore.setCombinationResults3D(new Map([[a, clean()], [b, clean()]]) as never,
    new Map([[ab, { ...clean(), ...refusal }], [onlyA, clean()]]) as never,
    { maxAbsResults3D: { ...clean(), ...refusal } } as never);
  resultsStore.activeView = 'envelope';
  expect(resultsStore.results3D).toBeNull();
  resultsStore.activeView = 'combo';
  resultsStore.activeComboId = ab;
  expect(resultsStore.results3D).toBeNull();
  resultsStore.activeComboId = onlyA;
  expect(resultsStore.results3D).not.toBeNull();
});

it('a named envelope whose sources are not in the solve keeps the base refusal', () => {
  resultsStore.setResults3D(clean() as never);
  resultsStore.setCombinationResults3D(new Map([[a, clean()], [b, { ...clean(), ...refusal }]]) as never, new Map() as never, null);
  const env = recordEnvelopeSources({ maxAbsResults3D: clean() } as never, [clean()]);
  resultsStore.viewEnvelope3D(env, 'Unrelated');
  resultsStore.activeView = 'envelope';
  expect(resultsStore.fullEnvelope3D).toBeNull();
  expect(resultsStore.results3D).toBeNull();
});

it('a named envelope whose sources are not in a clean solve is shown', () => {
  resultsStore.setResults3D(clean() as never);
  resultsStore.setCombinationResults3D(new Map([[a, clean()], [b, clean()]]) as never, new Map() as never, null);
  const env = recordEnvelopeSources({ maxAbsResults3D: clean() } as never, [clean()]);
  resultsStore.viewEnvelope3D(env, 'Unrelated');
  resultsStore.activeView = 'envelope';
  expect(resultsStore.fullEnvelope3D).toBe(env);
});

it('an envelope shown before a re-solve whose case is refused is withheld after it', () => {
  resultsStore.setResults3D(clean() as never);
  const first = new Map([[a, clean()], [b, clean()]]);
  const combos = new Map([[ab, clean()]]);
  resultsStore.setCombinationResults3D(first as never, combos as never, recordEnvelopeSources({ maxAbsResults3D: clean() } as never, [...combos.values()]));
  resultsStore.activeView = 'envelope';
  expect(resultsStore.results3D).not.toBeNull();
  const again = new Map([[ab, clean()]]);
  resultsStore.setCombinationResults3D(new Map([[a, clean()], [b, { ...clean(), ...refusal }]]) as never, again as never, recordEnvelopeSources({ maxAbsResults3D: clean() } as never, [...again.values()]));
  resultsStore.activeView = 'envelope';
  expect(resultsStore.results3D).toBeNull();
  expect(resultsStore.fullEnvelope3D).toBeNull();
});
