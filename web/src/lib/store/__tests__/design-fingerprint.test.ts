import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { historyStore, modelStore } from '..';
import { designFingerprint, fingerprintOf } from '../design-fingerprint';
import { patchDesignData, patchOwnDesignData } from '../design-data';
import { exportRecordStore } from '../export-record.svelte';
import { buildProjectFile, deserializeProject } from '../file';
import { recordSheetsExport, sheetsExports } from '../rc-sheets-exports';
import { wholeStateFingerprint } from '../rc-sheets-state';
import { downloadRcSheets, setSheetCode, type SheetRows } from '../rc-sheets.svelte';
import { FAMILY_STACKS } from '../../codes/families/stacks';
import { regulationsStore } from '../regulations.svelte';

const written = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock('../../export/excel', async (real) => ({ ...(await real<object>()), exportToExcel: written }));
vi.mock('../rc-sheets-workbook', () => ({ sheetsWorkbook: () => [] }));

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
    ['one combination in place of another', () => { modelStore.removeCombination(combo); modelStore.addCombination('1.4D', [{ caseId: dead, factor: 1.4 }]); }],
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

describe('a file drawn from the sheets', () => {
  const current = () => sheetsExports()[0]?.current;
  const reopen = () => {
    const text = JSON.stringify(buildProjectFile());
    modelStore.clear();
    exportRecordStore.reset();
    expect(deserializeProject(text)).toBe(true);
  };

  it.each<[string, () => unknown, boolean]>([
    ['nothing', () => {}, true],
    ['the name of a load case', () => modelStore.updateLoadCase(live, 'Office'), true],
    ['the name of a combination', () => modelStore.updateCombination(combo, { name: 'Strength' }), true],
    ['the budget', () => patchOwnDesignData({ budget: { bases: [], activeBaseId: 'x' } }), true],
    ['a cover', () => patchDesignData({ covers: { column: 0.05 } }), false],
    ['the factors of a combination', heavier, false],
  ])('says the same before and after its project is saved and opened again: %s', (_, edit, holds) => {
    recordSheetsExport('rcWorkbook', 'sheets.xlsx', 'all');
    edit();
    expect(current()).toBe(holds);
    reopen();
    expect(current()).toBe(holds);
  });

  it('is out of date under the codes of another country or another concrete code, and holds again once they are back', () => {
    recordSheetsExport('rcWorkbook', 'sheets.xlsx', 'all');
    for (const [away, back] of [
      [() => regulationsStore.requestStack(FAMILY_STACKS.brazil), () => regulationsStore.requestStack(FAMILY_STACKS.cirsoc)],
      [() => setSheetCode('aci318-19'), () => setSheetCode('cirsoc201-2025')],
    ]) {
      expect(current()).toBe(true);
      away!();
      expect(current()).toBe(false);
      back!();
    }
    expect(current()).toBe(true);
  });

  it('recorded by an earlier version still matches the model it was drawn from, and no other', () => {
    patchOwnDesignData({ budget: { bases: [], activeBaseId: 'x' } });
    recordSheetsExport('rcWorkbook', 'sheets.xlsx', 'all', undefined, wholeStateFingerprint());
    reopen();
    expect(current()).toBe(true);
    heavier();
    expect(current()).toBe(false);
  });

  const rows = { beam: [], column: [], slab: [], wall: [], punching: [], footing: [], stair: [] } as unknown as SheetRows;

  it('is of the model it was asked on when that changes while it is written', async () => {
    written.mockImplementation(async () => { heavier(); return true; });
    await downloadRcSheets(rows, (k) => k);
    expect(current()).toBe(false);
  });

  it('is not recorded when it was not written', async () => {
    written.mockResolvedValue(false);
    await downloadRcSheets(rows, (k) => k);
    expect(sheetsExports()).toEqual([]);
  });
});
