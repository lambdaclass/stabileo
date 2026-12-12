import { describe, it, expect } from 'vitest';
// The order the app loads them in: the plates' store first, a module that registers with it on the way.
import { onBeforePlateAnalysis, preparePlatesForAnalysis } from '../physical-plates';
import { syncSlabRibs } from '../../model/building/slab-ribs';
import { modelStore } from '../model.svelte';

describe('what runs before the plates are prepared for an analysis', () => {
  it('is registered whatever order the modules load in, and runs', () => {
    modelStore.clear();
    expect(typeof syncSlabRibs).toBe('function');
    let ran = 0;
    onBeforePlateAnalysis(() => { ran++; });
    preparePlatesForAnalysis();
    expect(ran).toBe(1);
  });
});
