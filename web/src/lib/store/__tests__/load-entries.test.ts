import { describe, it, expect, beforeEach } from 'vitest';
import { historyStore, modelStore } from '..';
import type { Load } from '../model.svelte';

describe('loads added at once', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('take the ids and the form one by one would, in one undo step, without copying the list per load', () => {
    const a = modelStore.addNode(0, 0, 0);
    const mk = (fz: number) => ({ type: 'nodal3d', data: { nodeId: a, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0, caseId: 1 } }) as unknown as Load;
    modelStore.addLoadEntry(mk(-1));
    const before = modelStore.loads.length;
    const ids = modelStore.addLoadEntries([mk(-2), mk(-3), mk(-4)]);
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe(ids[0]! + 1);
    expect(modelStore.loads.map((l) => (l.data as { id: number }).id).slice(before)).toEqual(ids);
    expect(modelStore.loads.slice(before).map((l) => (l.data as { fz: number }).fz)).toEqual([-2, -3, -4]);
    historyStore.undo();
    expect(modelStore.loads).toHaveLength(before);
    expect(modelStore.addLoadEntries([])).toEqual([]);
  });
});
