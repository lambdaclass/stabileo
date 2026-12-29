import { describe, expect, it } from 'vitest';
import { planReading } from '../store.svelte';
import { addItem } from '../ops';
import type { PlanReading } from '../types';

const base = (): PlanReading => ({
  version: 1, stage: 'review', levels: [],
  sheets: [{ id: 's1', name: 'PB', role: 'plan', source: { kind: 'image', fileName: 'pb.png', image: 'data:x', widthPx: 10, heightPx: 10 }, scale: { metresPerUnit: null, by: null }, items: [], flags: [] }],
});

describe('the plan reading store', () => {
  it('undoes and redoes edits, and a new reading starts with no history', () => {
    planReading.start(base());
    expect(planReading.sheetId).toBe('s1');
    planReading.apply(addItem(planReading.reading!, 's1', { id: 'w1', kind: 'wall', a: [0, 0], b: [1, 0], bearing: 'unknown', certainty: 'read', source: 'user' }));
    expect(planReading.sheet!.items).toHaveLength(1);
    planReading.undo();
    expect(planReading.sheet!.items).toHaveLength(0);
    expect(planReading.canRedo).toBe(true);
    planReading.redo();
    expect(planReading.sheet!.items).toHaveLength(1);
    planReading.start(base());
    expect(planReading.canUndo).toBe(false);
  });

  it('captures a plain copy and restores it; anything else clears', () => {
    planReading.start(base());
    const copy = planReading.capture()!;
    expect(JSON.parse(JSON.stringify(copy))).toEqual(base());
    planReading.clear();
    planReading.restore(copy);
    expect(planReading.reading?.sheets[0]?.name).toBe('PB');
    planReading.restore({ version: 2 } as unknown as PlanReading);
    expect(planReading.reading).toBeNull();
  });

  it('hands queued drawings to the workspace once', () => {
    const f = new File(['x'], 'a.pdf', { type: 'application/pdf' });
    planReading.openWith([f]);
    expect(planReading.open).toBe(true);
    expect(planReading.takeQueued()).toEqual([f]);
    expect(planReading.takeQueued()).toEqual([]);
    planReading.clear();
  });
});
