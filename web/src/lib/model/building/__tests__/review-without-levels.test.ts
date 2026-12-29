import { describe, it, expect } from 'vitest';
import { parseShed } from '../../../ai/capabilities/parametric';
import { placeGenerated } from '../../../ai/generated-place';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store';
import '../../../store/index';
import { buildingIssues } from '../review';
import { physicalGroups } from '../../../store/physical';
import { recognizeAndApply } from '../../../store/physical-recognition';

describe('the building review on a model without levels', () => {
  it('does not take every column of a shed for one that falls short of a level', () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear();
    const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    recognizeAndApply();
    expect(physicalGroups().some((g) => g.physical.kind === 'column')).toBe(true);
    expect(buildingIssues().filter((i) => i.kind === 'columnShort')).toEqual([]);
  });
});
