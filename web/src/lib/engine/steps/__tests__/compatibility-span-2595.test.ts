import { beforeEach, expect, it } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { methods } from '../methods/trusses';
import { planeModel } from '../plane-model';
import { solveReference } from '../reference';

beforeEach(() => modelStore.clear());

it.skip.each([false, true])('known wrong result: #2595 — accept zero axial spans and refuse lost span actions, inextensible %s', inextensible => {
  const base = modelStore.addNode(0, 0), tip = modelStore.addNode(4, 0);
  const bar = modelStore.addElement(base, tip, 'frame');
  modelStore.addSupport(base, 'fixed');
  modelStore.addNodalLoad(tip, 1, 0);
  const input = modelStore.buildSolverInput(false)!;
  for (const material of input.materials.values()) material.e = 4.096;
  for (const section of input.sections.values()) section.a = 1;
  const compat = methods.find(m => m.id === 'compatibility')!;
  for (const [qI, qJ] of [[0, 0], [1, 1], [-1, 1], [0, -1e-12]]) {
    input.loads = input.loads.filter(load => load.type !== 'axialDistributed');
    input.loads.push({ type: 'axialDistributed', data: { elementId: bar, qI, qJ } });
    const ctx = { input, pm: planeModel(input), ref: solveReference(input), options: { inextensible }, selection: { members: [], nodes: [] } };
    const result = compat.applies(ctx);
    if (qI || qJ) expect(result).toMatchObject({ ok: false, reason: { key: 'steps.trusses.req.axialDistributedCompat' } });
    else {
      expect(result).toEqual({ ok: true });
      const compare = compat.build!(ctx).steps.flatMap(s => s.blocks).find(b => b.kind === 'compare');
      expect(compare?.kind === 'compare' && compare.rows.some(r => r.unit === 'kN' && r.method === 1 && r.matrix === 1)).toBe(true);
    }
  }
});
