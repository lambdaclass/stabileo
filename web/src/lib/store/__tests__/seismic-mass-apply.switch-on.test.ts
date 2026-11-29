import { beforeEach, expect, it } from 'vitest';
import '../index';
import { modelStore } from '../model.svelte';
import { applyLoadPlan } from '../apply-load-plan';
import { loadPlanModel } from '../load-plan-model';
import { frame, planInput, SEISMIC_ON } from '../../codes/__tests__/family-plan-helpers';
import { buildLoadPlan } from '../../engine/loads/load-plan';

function plan() {
  return buildLoadPlan(planInput('eurocode', {
    model: loadPlanModel(), seismic: SEISMIC_ON(false), codeInputs: { 'en1998-1': { agR: 0.12, groundType: 'C', q: 3 } },
  }));
}

const apply = (p: ReturnType<typeof plan>, clearExisting = true, alsoUnmarked = false) =>
  applyLoadPlan(p, { nameOf: k => k, bothSenses: true, clearExisting, alsoUnmarked });

beforeEach(() => {
  modelStore.clear();
  const m = frame(1);
  const ids = new Map([...m.nodes.values()].map(n => [n.id, modelStore.addNode(n.x, n.y, n.z)]));
  for (const e of m.elements.values()) modelStore.addElement(ids.get(e.nodeI)!, ids.get(e.nodeJ)!);
  const p = plan();
  expect(p.outcome).toBe('READY');
  expect(apply(p)).toBeUndefined();
});

it('preserves a retained nodal weight, refuses removing it, and rejects a stale preview after moving it', () => {
  const c = modelStore.loadCases.find(c => c.type === 'D')!;
  const level = [...modelStore.nodes.values()].filter(n => n.z === 3);
  const id = modelStore.addNodalLoad3D(level[0]!.id, 0, 0, -100, 0, 0, 0, c.id);
  const p = plan();
  expect(p.levels.at(-1)!.centreOfMass!.x).toBeLessThan(3);
  expect(apply(p, true, true)?.key).toBe('loadPlan.blocked.seismicMassLocation');
  expect(apply(p, false)?.key).toBe('loadPlan.blocked.seismicMassLocation');
  expect(apply(p)).toBeUndefined();
  expect(modelStore.loads.some(l => l.data.id === id)).toBe(true);
  const preview = plan();
  expect(modelStore.removeLoad(id)).toBe(true);
  modelStore.addNodalLoad3D(level[2]!.id, 0, 0, -100, 0, 0, 0, c.id);
  const before = [...modelStore.loads];
  expect(apply(preview)?.key).toBe('loadPlan.blocked.seismicMassLocation');
  expect(modelStore.loads).toEqual(before);
  expect(plan().levels.at(-1)!.centreOfMass!.x).toBeGreaterThan(3);
});
