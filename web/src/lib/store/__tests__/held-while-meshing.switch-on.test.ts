import { describe, it, expect, afterEach } from 'vitest';
import { endMeshProgress, heldWhileMeshing, keptWhileMeshing, setMeshProgress } from '../mesh-progress.svelte';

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

  it('keeps a value read before the run without reading it again, and reads again after', () => {
    let reads = 0, value = 'before';
    const rows = keptWhileMeshing(() => { reads++; return value; });
    expect(rows()).toBe('before');
    setMeshProgress('meshing', 0, 4, 'plates');
    expect(rows()).toBe('before');
    value = 'during';
    expect(rows()).toBe('before');
    expect(reads).toBe(1);
    endMeshProgress();
    expect(rows()).toBe('during');
    expect(reads).toBe(2);
  });

  it('never keeps a value first read during a run: it follows the run, then is kept from the end', () => {
    let value = 'slice 1';
    const rows = keptWhileMeshing(() => value);
    setMeshProgress('meshing', 1, 4, 'plates');
    expect(rows()).toBe('slice 1');
    value = 'slice 2';
    expect(rows()).toBe('slice 2');
    value = 'done';
    endMeshProgress();
    expect(rows()).toBe('done');
    setMeshProgress('meshing', 0, 4, 'plates');
    value = 'next run';
    expect(rows()).toBe('done');
  });
});
