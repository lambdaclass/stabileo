import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '..';
import { addFloorLoadDef, syncDefinedLoads, expandDefinitions } from '../defined-loads';
import { definitionsCurrent, type FloorLoadDef } from '../../model/loads/floor-definitions';
import type { Load } from '../model.svelte';

function bay() {
  modelStore.clear();
  historyStore.clear();
  const top = [[0, 0], [8, 0], [8, 6], [0, 6]].map(([x, y]) => modelStore.addNode(x!, y!, 3));
  top.forEach((a, i) => modelStore.addElement(a, top[(i + 1) % 4]!));
  for (const t of top) {
    const b = modelStore.addNode(modelStore.nodes.get(t)!.x, modelStore.nodes.get(t)!.y, 0);
    modelStore.addElement(b, t);
    modelStore.addSupport(b, 'fixed' as never);
  }
  const caseId = modelStore.addLoadCase('L', 'L');
  const def: FloorLoadDef = { caseId, q: 2, target: { by: 'level', z: 3 }, distribution: 'twoWay' };
  return addFloorLoadDef('L floor', def);
}
const fromDef = () => modelStore.loads.filter((l) => (l.data as { fromDef?: number }).fromDef !== undefined);
const current = () => definitionsCurrent(modelStore.loads, expandDefinitions());
const comparable = () => fromDef().map((l) => { const { id: _id, ...d } = l.data as unknown as Record<string, unknown>; return JSON.stringify([l.type, d]); }).sort();
const numericField = (l: Load) => Object.entries(l.data as unknown as Record<string, unknown>).find(([k, v]) => k !== 'id' && k !== 'fromDef' && typeof v === 'number' && v !== 0)!;

beforeEach(() => { uiStore.analysisMode = '3d'; });
afterEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = '2d'; });

describe('the check that the definitions\' loads are current', () => {
  it('sees a field of a stored load written in place, with the list left as it was, and the rewrite puts it back', () => {
    bay();
    expect(current()).toBe(true);
    const written = comparable();
    const list = modelStore.loads;
    const target = fromDef()[0]!;
    const [field, value] = numericField(target);
    (target.data as unknown as Record<string, number>)[field] = (value as number) * 3;
    expect(modelStore.loads).toBe(list);
    expect(current()).toBe(false);
    expect(syncDefinedLoads()).toBe(written.length);
    expect(comparable()).toEqual(written);
    expect(current()).toBe(true);
    expect(syncDefinedLoads()).toBeNull();
  });

  it('sees a generated load\'s magnitude changed in place with its ids kept, and the rewrite puts the magnitude back', () => {
    bay();
    expect(current()).toBe(true);
    const loaded = fromDef().filter((l) => l.type === 'distributed3d' && (l.data as { qZI?: number }).qZI);
    expect(loaded.length).toBeGreaterThan(0);
    const target = loaded[0]!.data as unknown as { id: number; elementId: number; caseId: number; fromDef: number; qZI: number; qZJ: number; a?: number; b?: number };
    const ids = { id: target.id, elementId: target.elementId, caseId: target.caseId, fromDef: target.fromDef };
    const place = (d: typeof target) => JSON.stringify([d.elementId, d.caseId, d.fromDef, d.a ?? null, d.b ?? null]);
    const at = place(target);
    const sameTarget = () => fromDef().map((l) => l.data as unknown as typeof target).filter((d) => place(d) === at);
    expect(sameTarget()).toHaveLength(1);
    const magnitude = { qZI: target.qZI, qZJ: target.qZJ };
    target.qZI = magnitude.qZI * 3;
    target.qZJ = magnitude.qZJ * 3;
    expect({ id: target.id, elementId: target.elementId, caseId: target.caseId, fromDef: target.fromDef }).toEqual(ids);
    expect(current()).toBe(false);
    expect(syncDefinedLoads()).not.toBeNull();
    const back = sameTarget();
    expect(back).toHaveLength(1);
    expect({ qZI: back[0]!.qZI, qZJ: back[0]!.qZJ }).toEqual(magnitude);
    expect(current()).toBe(true);
  });

  it('sees a field added in place to a stored load', () => {
    bay();
    (fromDef()[0]!.data as unknown as Record<string, unknown>).extra = 1;
    expect(current()).toBe(false);
  });

  it('compares the loads as a multiset: the same count with one load twice is not current', () => {
    bay();
    const have = fromDef();
    expect(have.length).toBeGreaterThan(1);
    const others = modelStore.loads.filter((l) => !have.includes(l));
    const doubled = [...others, have[0]!, ...have.slice(0, -1)];
    expect(doubled.filter((l) => (l.data as { fromDef?: number }).fromDef !== undefined)).toHaveLength(have.length);
    expect(definitionsCurrent(doubled, expandDefinitions())).toBe(false);
  });

  it('is current whatever order the loads are in, with plain loads among them, and not with one missing or one extra', () => {
    const defId = bay();
    const have = fromDef();
    const plain = { type: 'nodal3d', data: { id: 9999, nodeId: 1, fx: 1, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 } } as unknown as Load;
    expect(definitionsCurrent([plain, ...[...have].reverse()], expandDefinitions())).toBe(true);
    expect(definitionsCurrent(have.slice(1), expandDefinitions())).toBe(false);
    const stray = { ...have[0]!, data: { ...have[0]!.data, fromDef: defId } } as Load;
    expect(definitionsCurrent([...have, stray], expandDefinitions())).toBe(false);
  });
});
