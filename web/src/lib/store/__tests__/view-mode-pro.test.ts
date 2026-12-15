/**
 * Basic's rule that a Model data tab on screen puts the diagram away reads Basic's panel, which
 * stays 'data' on the Nodes tab when the app opens straight in PRO, where that panel is never drawn.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { resultsStore } from '..';
import { syncModelTabWithResults } from '../view-mode';

afterEach(() => { resultsStore.diagramType = 'none'; });

describe('the model-tab rule', () => {
  it('puts the diagram away in Basic with a Model data tab open', () => {
    resultsStore.diagramType = 'momentY';
    syncModelTabWithResults('basico', 'data', 'nodes');
    expect(resultsStore.diagramType).toBe('none');
  });

  it('leaves the diagram in PRO, whatever Basic\'s panel was left on', () => {
    resultsStore.diagramType = 'momentY';
    syncModelTabWithResults('pro', 'data', 'nodes');
    expect(resultsStore.diagramType).toBe('momentY');
  });
});
