import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { uiStore } from '../../../store/ui.svelte';
import { mergeCollinear } from '../merge-collinear';

beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = '3d'; });

const line = (y: number) => {
  const n = [0, 2, 5].map((x) => modelStore.addNode(x, y, 3));
  return [modelStore.addElement(n[0]!, n[1]!, 'frame'), modelStore.addElement(n[1]!, n[2]!, 'frame')] as const;
};
const shown = (): Array<Record<string, unknown>> => modelStore.loads.map((l) => {
  const { id, ...d } = l.data as unknown as Record<string, unknown>;
  return { id, type: l.type, ...d };
});

describe('merging collinear members with loads on some of them', () => {
  it('re-measures the loads of a chain in list order, keeps the others, and leaves the list alone for a chain without loads', () => {
    const [a1, a2] = line(0);
    const [b1, b2] = line(4);
    const other = modelStore.addElement(modelStore.addNode(0, 8, 3), modelStore.addNode(5, 8, 3), 'frame');
    modelStore.addDistributedLoad3D(b2, 0, 0, -4, -4);
    modelStore.addDistributedLoad3D(other, 0, 0, -9, -9);
    modelStore.addDistributedLoad3D(b1, 0, 0, -2, -2, 0.5, 1.5);
    const end = modelStore.elements.get(b2)!.nodeJ;
    modelStore.addNodalLoad3D(end, 0, 0, -7, 0, 0, 0);
    modelStore.addDistributedLoad3D(b2, 0, 0, -1, -3, 1, 2);

    const before = modelStore.loads;
    const copied = JSON.parse(JSON.stringify(before)) as typeof before;
    const r = mergeCollinear([a1, a2]);
    expect(r.merged).toEqual([{ elementId: a1, absorbed: 1 }]);
    expect(modelStore.loads).toBe(before);

    const kept = shown().filter((l) => l.elementId !== b1 && l.elementId !== b2);
    expect(mergeCollinear([b1, b2]).merged).toEqual([{ elementId: b1, absorbed: 1 }]);
    const after = shown();
    expect(after.slice(0, kept.length)).toEqual(kept);
    const moved = after.slice(kept.length).map(({ id: _id, ...d }) => d);
    expect(moved).toEqual([
      { type: 'distributed3d', ...pick(copied, 0), elementId: b1, a: 2 },
      { type: 'distributed3d', ...pick(copied, 2), elementId: b1, a: 0.5, b: 1.5 },
      { type: 'distributed3d', ...pick(copied, 4), elementId: b1, a: 3, b: 4 },
    ]);
    expect(after).toHaveLength(5);
  });

  it('refuses the node a nodal load stands on, and members whose thermal loads differ', () => {
    const [a1, a2] = line(0);
    modelStore.addNodalLoad3D(modelStore.elements.get(a1)!.nodeJ, 0, 0, -5, 0, 0, 0);
    expect(mergeCollinear([a1, a2]).refused).toEqual({ nodeBusy: 1 });
    const [b1, b2] = line(4);
    modelStore.addThermalLoad(b1, 10, 0);
    expect(mergeCollinear([b1, b2]).refused).toEqual({ thermal: 1 });
    modelStore.addThermalLoad(b2, 10, 0);
    expect(mergeCollinear([b1, b2]).merged).toEqual([{ elementId: b1, absorbed: 1 }]);
    expect(modelStore.elements.has(b2)).toBe(false);
    expect(modelStore.loads.filter((l) => l.type === 'thermal').map(({ type, data: { id: _id, ...d } }) => ({ type, ...d })))
      .toEqual([{ type: 'thermal', elementId: b1, dtUniform: 10, dtGradient: 0 }]);
  });

  it('refuses a chain with a tendon on the member it would absorb, or on the one it keeps, and leaves the tendon on its member', () => {
    const tendon = (elementId: number) => modelStore.addLoadEntry({ type: 'prestress3d', data: { id: 0, elementId, force: 500, eI: 0, eM: -0.1, eJ: 0 } });
    const [a1, a2] = line(0);
    tendon(a2);
    const [b1, b2] = line(4);
    tendon(b1);
    const before = JSON.parse(JSON.stringify(modelStore.loads));
    expect(mergeCollinear([a1, a2, b1, b2])).toMatchObject({ merged: [], refused: { prestress: 2 } });
    expect([a1, a2, b1, b2].every((id) => modelStore.elements.has(id))).toBe(true);
    expect(JSON.parse(JSON.stringify(modelStore.loads))).toEqual(before);
    expect(modelStore.loads.map((l) => l.type === 'prestress3d' && l.data.elementId)).toEqual([a2, b1]);
  });
});

function pick(list: readonly { type: string; data: unknown }[], k: number): Record<string, unknown> {
  const { id: _id, elementId: _e, a: _a, b: _b, ...d } = list[k]!.data as Record<string, unknown>;
  return d;
}
