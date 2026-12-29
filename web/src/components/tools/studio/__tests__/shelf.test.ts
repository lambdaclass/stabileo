import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalog from '../kit/catalog';
import { Shelf } from '../kit/shelf.svelte';

const row = (name: string, mass: number) => ({ name, mass }) as catalog.Section;

describe('the shelf of sections', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('asks again by itself after a download fails', async () => {
    const load = vi.spyOn(catalog, 'loadSections').mockRejectedValueOnce(new Error('offline')).mockResolvedValue([row('B', 20), row('A', 10)]);
    const shelf = new Shelf();
    shelf.ask('ec3', 'beam');
    await vi.advanceTimersByTimeAsync(0);
    expect(shelf.of('ec3', 'beam')).toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    expect(load).toHaveBeenCalledTimes(2);
    expect(shelf.of('ec3', 'beam')!.map((s) => s.name)).toEqual(['A', 'B']);
  });

  it('stops asking in the end, and drops the retry once another code is asked for', async () => {
    const load = vi.spyOn(catalog, 'loadSections').mockRejectedValue(new Error('offline'));
    const shelf = new Shelf();
    shelf.ask('ec3', 'beam');
    await vi.advanceTimersByTimeAsync(60000);
    expect(load).toHaveBeenCalledTimes(6);
    load.mockReset().mockRejectedValueOnce(new Error('offline')).mockResolvedValue([row('A', 10)]);
    const other = new Shelf();
    other.ask('ec3', 'beam');
    await vi.advanceTimersByTimeAsync(0);
    other.ask('aisc360', 'beam');
    await vi.advanceTimersByTimeAsync(10000);
    expect(load.mock.calls.map(([code]) => code)).toEqual(['ec3', 'aisc360']);
  });
});
