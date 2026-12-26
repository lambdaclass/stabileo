import { describe, it, expect } from 'vitest';
import { planHandoff } from '../handoff.svelte';
import type { ConfirmedReading } from '../stair-study';

describe('the confirmed reading handed to the AI panel', () => {
  it('goes with its request and is taken with it once: nothing is left behind for a later build', () => {
    const reading: ConfirmedReading = { id: 'r1', flights: [], top: [], unlaid: [], storeys: [{ name: 'PB', elevationM: 0, heightM: 3 }], roofM: 3 };
    planHandoff.send('tab-1', 'shown', 'prompt', reading);
    expect(planHandoff.take()).toEqual({ tab: 'tab-1', shown: 'shown', prompt: 'prompt', reading });
    expect(planHandoff.take()).toBeNull();
    expect(planHandoff.pending).toBeNull();
    expect(Object.keys(planHandoff)).not.toContain('stairs');
  });
});
