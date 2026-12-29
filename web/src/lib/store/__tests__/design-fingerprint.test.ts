import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore } from '..';
import { designFingerprint, fingerprintOf } from '../design-fingerprint';
import { exportRecordStore } from '../export-record.svelte';
import { recordSheetsExport, sheetsExports } from '../rc-sheets-exports';

let dead: number, live: number, combo: number;

beforeEach(() => {
  modelStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  const [a, b] = [modelStore.addNode(0, 0, 0), modelStore.addNode(5, 0, 0)];
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed3d');
  dead = modelStore.addLoadCase('Dead', 'D');
  live = modelStore.addLoadCase('Live', 'L');
  modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, live);
  combo = modelStore.addCombination('1.2D + 1.6L', [{ caseId: dead, factor: 1.2 }, { caseId: live, factor: 1.6 }]);
  historyStore.clear();
});
afterEach(() => { exportRecordStore.reset(); modelStore.clear(); historyStore.clear(); });

const heavier = () => modelStore.updateCombination(combo, { factors: [{ caseId: dead, factor: 1.2 }, { caseId: live, factor: 2 }] });

describe('the fingerprint kept for the model is the one of the model as it is', () => {
  it.each<[string, () => unknown]>([
    ['the factors of a combination', heavier],
    ['how a combination adds its cases', () => modelStore.updateCombination(combo, { method: 'srss' })],
    ['a combination added', () => modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }])],
    ['a combination removed', () => modelStore.removeCombination(combo)],
    ['the type of a load case', () => modelStore.updateLoadCaseType(live, 'W')],
    ['a load case added', () => modelStore.addLoadCase('Snow', 'S')],
    ['a load case removed', () => modelStore.removeLoadCase(live)],
  ])('%s', (_, edit) => {
    const before = designFingerprint();
    edit();
    expect(designFingerprint()).toBe(fingerprintOf(modelStore.model));
    expect(designFingerprint()).not.toBe(before);
  });

  it('a file drawn before a combination changed does not match the model', () => {
    recordSheetsExport('rcWorkbook', 'sheets.xlsx', 'all');
    expect(sheetsExports()[0]!.current).toBe(true);
    heavier();
    expect(sheetsExports()[0]!.current).toBe(false);
  });
});
