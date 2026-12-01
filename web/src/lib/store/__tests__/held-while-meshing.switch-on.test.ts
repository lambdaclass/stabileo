import { describe, it, expect, afterEach } from 'vitest';
import { endMeshProgress, heldWhileMeshing, setMeshProgress } from '../mesh-progress.svelte';

afterEach(() => endMeshProgress());

describe('a count held while a plate mesh goes in', () => {
  it('is unknown when the run starts before it was ever counted', () => {
    let reads = 0;
    const count = heldWhileMeshing(() => { reads++; return 3; });
    setMeshProgress('meshing', 1, 4, 'plates');
    expect(count()).toBeNull();
    expect(reads).toBe(0);
    endMeshProgress();
    expect(count()).toBe(3);
    expect(reads).toBe(1);
  });

  it('keeps the count read before the run, and counts again once it ends', () => {
    let errors = 2;
    const count = heldWhileMeshing(() => errors);
    expect(count()).toBe(2);
    setMeshProgress('meshing', 0, 4, 'plates');
    errors = 0;
    expect(count()).toBe(2);
    endMeshProgress();
    expect(count()).toBe(0);
  });
});
