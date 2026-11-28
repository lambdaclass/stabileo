/**
 * Running the design command twice does not duplicate steel. Split from
 * design-families.test.ts so it runs on its own worker — see design-families-fixture.ts.
 */

import { describe, it, expect, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { ready, designFamiliesWithWorkerYields } from './design-families-fixture';

describe('the global command is the individual commands', () => {
  it('running it twice does not duplicate steel', async () => {
    await ready('pro-edificio-7p');
    let elapsed = 0;
    expect((await designFamiliesWithWorkerYields(['column', 'beam', 'slab', 'wall'])).ok).toBe(true);
    const ids = () => (modelStore.model.detailing?.assemblies ?? []).flatMap(a => a.bars.map(b => b.id)).sort();
    const first = ids();
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => ++elapsed);
    try {
      expect((await designFamiliesWithWorkerYields(['column', 'beam', 'slab', 'wall'])).ok).toBe(true);
      const second = ids();

      expect(first.length).toBeGreaterThan(0);
      expect(second.length).toBe(first.length);
      // Ids are stable, so a repeat cannot append a second copy under new names either.
      expect(second).toEqual(first);
    } finally { clock.mockRestore(); }
  }, 600_000);
});

