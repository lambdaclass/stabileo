import { describe, it, expect, beforeEach } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { regulationsStore } from '../../store/regulations.svelte';
import { designData, patchOwnDesignData } from '../../store/design-data';
import { steelSheetCode } from '../../store/steel-sheets.svelte';

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'x' };

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); modelStore.model.regulations = undefined; });

describe('a drafted structure and the project\'s codes', () => {
  it('replacing the model keeps the steel sheet\'s code and settings, the foreign codes and the editions the project chose, in one undo step', () => {
    modelStore.addNode(0, 0, 0);
    patchOwnDesignData({ steelSheets: { code: 'aisc360-22', cut: { waste: 7 } }, foreignCodes: { steel: 'aisc360' as never } });
    modelStore.model.codeSettings = { ...modelStore.model.codeSettings!, concreteEdition: '2005' as never };
    const before = { code: steelSheetCode(), sheets: designData().steelSheets, foreign: designData().foreignCodes, editions: modelStore.model.codeSettings };
    placeGenerated(parseShed(SHED).spec, '2026-12-17T10:00:00Z');
    expect(modelStore.elements.size).toBeGreaterThan(10);
    expect(steelSheetCode()).toBe('aisc360-22');
    expect(designData().steelSheets).toMatchObject(before.sheets!);
    expect(designData().foreignCodes).toEqual(before.foreign);
    expect(modelStore.model.codeSettings).toEqual(before.editions);
    historyStore.undo();
    expect(modelStore.nodes.size).toBe(1);
    expect(steelSheetCode()).toBe(before.code);
  });

  it('with no basis the project made usable the structure is drawn with no load at all, says so, and nothing stands in for the basis', () => {
    regulationsStore.requestStack({ basis: null });
    regulationsStore.applyPending('loadRegulation');
    expect(regulationsStore.usable('basis')).toBe(false);
    const { notes } = placeGenerated(parseShed(SHED).spec, '2026-12-17T10:00:00Z');
    expect(modelStore.elements.size).toBeGreaterThan(10);
    expect(modelStore.loads).toHaveLength(0);
    expect(notes.leftOut).toEqual([{ key: 'ai.codes.noBasis' }]);
    expect(regulationsStore.binding('basis').adapterId).toBeNull();
  });

  it('under CIRSOC 101 reads the impact from how the crane is run: 25 % from a cab, 10 % from a pendant, and the largest, said, for a hand-run crane it does not list', () => {
    const SHED_C = { ...SHED, clear_height_m: 8, crane: { rail_height_m: 6.5, capacity_t: 10, wheel_load_kn: 80, trolley_t: 2 } };
    const heaviest = () => {
      const ids = new Set(modelStore.model.loadCases.filter((c) => (c as { alternatives?: string }).alternatives === 'crane').map((c) => c.id));
      return Math.max(...modelStore.loads.filter((l) => l.type === 'nodal3d' && ids.has((l.data as unknown as { caseId: number }).caseId)).map((l) => -(l.data as unknown as { fz: number }).fz));
    };
    for (const [operation, impact] of [['cab', 0.25], ['pendant', 0.1]] as const) {
      modelStore.clear();
      placeGenerated(parseShed({ ...SHED_C, crane: { ...SHED_C.crane, operation } }).spec, '2026-12-17T10:00:00Z');
      expect(heaviest()).toBeCloseTo(80 * (1 + impact), 6);
    }
    modelStore.clear();
    const { notes } = placeGenerated(parseShed({ ...SHED_C, crane: { ...SHED_C.crane, operation: 'hand' } }).spec, '2026-12-17T10:00:00Z');
    expect(heaviest()).toBeCloseTo(80 * 1.25, 6);
    expect(notes.toCheck.map((m) => m.key)).toEqual(['ai.crane.handAssumed']);
  });
});
