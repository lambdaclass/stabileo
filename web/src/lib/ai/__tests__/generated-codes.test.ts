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
import { AiActionError } from '../capabilities/limits';

const SHED = { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 }, interpretation: 'x' };

beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); });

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

  it('a basis the project has not made usable stops the loads before the model is replaced, and nothing stands in for it', () => {
    modelStore.addNode(0, 0, 0);
    regulationsStore.requestStack({ basis: null });
    regulationsStore.applyPending('loadRegulation');
    expect(regulationsStore.usable('basis')).toBe(false);
    expect(() => placeGenerated(parseShed(SHED).spec, '2026-12-17T10:00:00Z')).toThrow(AiActionError);
    expect(modelStore.nodes.size).toBe(1);
    expect(modelStore.elements.size).toBe(0);
  });
});
