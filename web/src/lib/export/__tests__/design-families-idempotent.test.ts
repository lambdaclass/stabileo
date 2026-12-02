/**
 * Running the design command twice does not duplicate steel. Split from
 * design-families.test.ts so it runs on its own worker — see design-families-fixture.ts.
 */

import { describe, it, expect } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { verificationStore } from '../../store/verification.svelte';
import { ready, designFamiliesWithWorkerYields } from './design-families-fixture';

describe('the global command is the individual commands', () => {
  it('running it twice does not duplicate steel', async () => {
    await ready('pro-edificio-7p');
    // Two runs of ~20 s each, with a turn between them: back to back they were one 43 s
    // synchronous stretch, past the worker's 60 s RPC budget on a CI runner.
    const ids = () => (modelStore.model.detailing?.assemblies ?? []).flatMap((a) => a.bars.map((b) => b.id)).sort();
    expect((await designFamiliesWithWorkerYields(['column', 'beam', 'slab', 'wall'], { maxRunMs: 180_000 })).ok).toBe(true);
    expect(verificationStore.runSummary).toMatchObject({ aborted: false, notReached: 0 });
    const first = ids();
    expect((await designFamiliesWithWorkerYields(['column', 'beam', 'slab', 'wall'], { maxRunMs: 180_000 })).ok).toBe(true);
    expect(verificationStore.runSummary).toMatchObject({ aborted: false, notReached: 0 });
    const second = ids();

    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBe(first.length);
    // Ids are stable, so a repeat cannot append a second copy under new names either.
    expect(second).toEqual(first);
  }, 600_000);
});
