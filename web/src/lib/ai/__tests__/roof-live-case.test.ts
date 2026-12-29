import { beforeEach, describe, expect, it } from 'vitest';
import { parseTruss } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store';
import '../../store/index';

beforeEach(() => { modelStore.clear(); });

describe('a roof truss drafted with its roof loads', () => {
  for (const mode of ['pro', '3d'] as const) {
    it(`${mode}: puts the roof live load in a case typed Lr, named as the roof's, the dead load in D`, () => {
      uiStore.analysisMode = mode;
      placeGenerated(parseTruss({ span_m: 18, kind: 'trapezoidal', web: 'pratt', rise_m: 1.8, spacing_m: 6, interpretation: 'x' }).spec, '2026-12-18T00:00:00Z');
      const loaded = modelStore.model.loadCases.filter((c) => modelStore.model.loads.some((l) => (l.data as { caseId?: number }).caseId === c.id));
      expect(loaded.map((c) => c.type).sort()).toEqual(['D', 'Lr']);
      expect(loaded.find((c) => c.type === 'Lr')?.name).toMatch(/roof|techo|cubierta/i);
    });
  }
});
