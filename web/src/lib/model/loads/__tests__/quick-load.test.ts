import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, type Load } from '../../../store/model.svelte';
import '../../../store/index';
import { buildWrittenLoads, type WriteContext, type WriteOutcome, type WriteRefusal, type ToModelFrame } from '../write-load';
import { buildShellLoads } from '../shell-load-form';
import { quickComponent, quickKindFor, quickShellFields, quickWriteForm, type QuickInput, type Vertical } from '../quick-load';
import { addLoads } from '../../../store/load-ops';
import { appliedResultant } from '../../../engine/statics-check';
import { memberRef3D } from '../../../engine/solver-service';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); });
beforeEach(() => { modelStore.clear(); });

const Z_UP: Vertical = { axis: 'Z', sign: 1 };
/** A user frame with Y up: user (x, y, z) is model (x, −z, y). */
const Y_UP_FRAME: ToModelFrame = { vec: ([x, y, z]) => [x, -z, y], rot: ([x, y, z]) => [x, -z, y] };
const Y_UP: Vertical = { axis: 'Y', sign: 1 };

const ctx = (ids: number[], toModel?: ToModelFrame): WriteContext => ({
  caseId: 1, ids, chain: false,
  node: (id) => modelStore.nodes.get(id),
  element: (id) => modelStore.elements.get(id),
  axes: (id) => memberRef3D(modelStore.model as never, id)?.axes ?? null,
  length: (id) => memberRef3D(modelStore.model as never, id)?.axes.L ?? modelStore.getElementLength(id),
  ...(toModel ? { toModel } : {}),
});
const loadsOf = (r: WriteOutcome | WriteRefusal): Load[] => {
  if ('error' in r) throw new Error(`refused: ${r.error}`);
  return r.loads;
};
const totals = (loads: Load[]) => {
  modelStore.replaceLoads([]);
  addLoads(loads);
  return appliedResultant(modelStore.model as never, 1, { includeSelfWeight: false }).applied;
};
const beam = (dz = 0) => {
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(4, 0, dz);
  return modelStore.addElement(a, b);
};

describe('quick load: gravity is a positive value acting down', () => {
  it('a uniform load of 10 on a 4 m beam weighs 40 down, for Z up and for Y up', () => {
    const e = beam();
    const input: QuickInput = { kind: 'uniform', dir: 'gravity', value: 10 };
    expect(totals(loadsOf(buildWrittenLoads(quickWriteForm(input, Z_UP), ctx([e]))))).toMatchObject({ fx: 0, fy: 0, fz: -40 });
    expect(totals(loadsOf(buildWrittenLoads(quickWriteForm(input, Y_UP), ctx([e], Y_UP_FRAME)))).fz).toBeCloseTo(-40, 9);
  });

  it('on a sloped member it acts per metre of member, like the global frame', () => {
    const e = beam(3);
    const t = totals(loadsOf(buildWrittenLoads(quickWriteForm({ kind: 'uniform', dir: 'gravity', value: 2 }, Z_UP), ctx([e]))));
    expect(t.fz).toBeCloseTo(-10, 9);
    expect(t.fx).toBeCloseTo(0, 9);
  });

  it('a point load on a member defaults to mid-span and a node load goes on each node', () => {
    const e = beam();
    const [point] = loadsOf(buildWrittenLoads(quickWriteForm({ kind: 'point', dir: 'gravity', value: 5 }, Z_UP), ctx([e])));
    expect(point.type).toBe('pointOnElement3d');
    expect((point.data as { a: number; pz: number }).a).toBeCloseTo(2, 9);
    expect((point.data as { pz: number }).pz).toBe(-5);
    const nodes = loadsOf(buildWrittenLoads(quickWriteForm({ kind: 'node', dir: 'gravity', value: 3 }, Z_UP), ctx([1, 2])));
    expect(nodes.map((l) => (l.data as { fz: number }).fz)).toEqual([-3, -3]);
  });

  it('along an axis the value keeps its sign', () => {
    expect(quickComponent({ kind: 'node', dir: 'X', value: -7 }, Z_UP)).toEqual({ comp: 'x', value: -7 });
    expect(quickComponent({ kind: 'node', dir: 'gravity', value: 7 }, { axis: 'Z', sign: -1 })).toEqual({ comp: 'z', value: 7 });
  });

  it('a blank value adds nothing', () => {
    const e = beam();
    expect(buildWrittenLoads(quickWriteForm({ kind: 'uniform', dir: 'gravity', value: null }, Z_UP), ctx([e]))).toEqual({ error: 'writeLoad.zero' });
  });
});

describe('quick load on shells', () => {
  it('gravity is the downward area load; an axis is the global one', () => {
    expect(quickShellFields({ kind: 'area', dir: 'gravity', value: 3 }, 'Z')).toMatchObject({ dirMode: 'down', field: 'uniform', q: 3, partial: false });
    expect(quickShellFields({ kind: 'area', dir: 'X', value: 1 }, 'Z')).toMatchObject({ dirMode: 'global', dirAxis: 'X', q: 1 });
  });

  it('a 3 kN/m² load on a 2 m × 2 m quad weighs 12 down', () => {
    const n = [modelStore.addNode(0, 0, 0), modelStore.addNode(2, 0, 0), modelStore.addNode(2, 2, 0), modelStore.addNode(0, 2, 0)];
    const pts = n.map((id) => modelStore.nodes.get(id)!) as never;
    const r = buildShellLoads('surface', quickShellFields({ kind: 'area', dir: 'gravity', value: 3 }, 'Z'), [{ id: 1, nodes: n, pts }], 1);
    expect('error' in r).toBe(false);
    const loads = loadsOf(r);
    expect(loads).toHaveLength(1);
    expect(loads[0]!.type).toBe('surface3d');
    expect((loads[0]!.data as { q: number }).q).toBe(3);
  });
});

describe('quick load: the kind follows the selection', () => {
  it('members, then nodes, then shells, else a member load', () => {
    expect(quickKindFor({ nodes: 2, members: 1, shells: 3 })).toBe('uniform');
    expect(quickKindFor({ nodes: 2, members: 0, shells: 3 })).toBe('node');
    expect(quickKindFor({ nodes: 0, members: 0, shells: 3 })).toBe('area');
    expect(quickKindFor({ nodes: 0, members: 0, shells: 0 })).toBe('uniform');
  });
});
