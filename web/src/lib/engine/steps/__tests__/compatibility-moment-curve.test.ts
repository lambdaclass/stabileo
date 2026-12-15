import { beforeEach, expect, it } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { methods } from '../methods/trusses';
import { planeModel } from '../plane-model';
import { solveReference } from '../reference';

beforeEach(() => modelStore.clear());

function drawn(values: [number, number][], t: number): number {
  const after = values.findIndex(([u]) => u >= t);
  const [t1, v1] = values[after];
  if (t1 === t) return v1;
  const [t0, v0] = values[after - 1];
  return v0 + (v1 - v0) * (t - t0) / (t1 - t0);
}

it.each([false, true])('draws the parabolic moment of a uniformly loaded fixed-fixed beam at interior stations, inextensible %s', inextensible => {
  const L = 4, q = -12;
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(L, 0);
  const beam = modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'fixed');
  modelStore.addSupport(b, 'fixed');
  modelStore.addDistributedLoad(beam, q, q);
  const input = modelStore.buildSolverInput(false)!;
  const ctx = { input, pm: planeModel(input), ref: solveReference(input), options: { inextensible }, selection: { members: [], nodes: [] } };
  const compat = methods.find(m => m.id === 'compatibility')!;
  expect(compat.applies(ctx)).toEqual({ ok: true });
  const fig = compat.build!(ctx).steps.flatMap(s => s.blocks)
    .find(block => block.kind === 'fig' && block.sketch.diagram?.color === 'moment');
  const values = fig?.kind === 'fig' ? fig.sketch.diagram!.members[0].values : [];
  const exact = (t: number) => q * (t * L) * (L - t * L) / 2 - q * L * L / 12;
  const sign = Math.sign(values[0][1]) === Math.sign(exact(0)) ? 1 : -1;
  for (const t of [0, 0.25, 0.5, 0.75, 1]) expect(drawn(values, t)).toBeCloseTo(sign * exact(t), 6);
  expect(Math.abs(drawn(values, 0.25))).toBeCloseTo(Math.abs(q) * L * L / 96, 6);
});
