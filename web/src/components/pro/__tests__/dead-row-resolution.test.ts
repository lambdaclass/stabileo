import { beforeAll, beforeEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { regulations } from '../../../lib/engine/loads/__tests__/snow-roof-plane-fixture';
import { initSolver } from '../../../lib/engine/wasm-solver';
import { buildLoadPlan } from '../../../lib/engine/loads/load-plan';
import { frame } from '../../../lib/codes/__tests__/family-plan-helpers';
import { modelStore } from '../../../lib/store';
import { regulationsStore } from '../../../lib/store/regulations.svelte';
import { generateSavedLoads } from '../../../lib/store/saved-loads';
import { autoLoadsDefaults, typedDeadRows } from '../auto-loads-memory';
import { planInputOf } from '../auto-loads-plan';
import ProDeadLoadBuilder from '../ProDeadLoadBuilder.svelte';

const unknown = { entryKey: 'retired-catalogue-row', q: 0, thickness: 0, isPartition: true, onBattens: false };
const custom = { ...unknown, entryKey: null, q: 1.5 };
const reason = { key: 'loadPlan.blocked.unknownDeadEntry', params: { key: unknown.entryKey } };
beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

function generator() {
  const roles = regulations();
  const memory = autoLoadsDefaults(roles);
  memory.roofCfg.enabled = false;
  memory.selectedOccupancy = 'vivienda_dormitorio';
  return { roles, memory };
}

it.each([false, true])('known wrong result: #2670 unresolved pressure blocks generation after conversion %s', convert => {
  const { roles, memory } = generator();
  memory.deadRows = convert ? typedDeadRows([unknown]) : [unknown];
  const result = buildLoadPlan(planInputOf(memory, { roles, model: frame(2) }));
  expect(result.blockedKeys).toContainEqual(reason);
  expect(result.outcome).toBe('BLOCKED');
  expect(result.cases).toEqual([]);
  expect(memory.deadRows).toEqual([unknown]);
});

it('known wrong result: #2670 saved generator keeps the model untouched for an unresolved entry', () => {
  const { memory } = generator();
  const model = frame(2);
  const nodes = new Map([...model.nodes].map(([id, n]) => [id, modelStore.addNode(n.x, n.y, n.z ?? 0)]));
  for (const member of model.elements.values()) modelStore.addElement(nodes.get(member.nodeI)!, nodes.get(member.nodeJ)!, 'frame');
  regulationsStore.configureRole('loads', { occupancyKey: memory.selectedOccupancy, dialog: { deadRows: [unknown], roofCfg: memory.roofCfg } }, true);
  const before = modelStore.loads.slice();
  expect(generateSavedLoads()).toContainEqual(reason);
  expect(modelStore.loads).toEqual(before);
});

it('known wrong result: #2670 known table rows retain full pressure and partition designation', () => {
  const thickness = 0.123456789;
  const [converted] = typedDeadRows([{ ...unknown, entryKey: 'horm_armado', thickness }]);
  expect(converted).toEqual({ ...unknown, entryKey: null, thickness, q: 25 * thickness });
});

it.each([true, false])('known wrong result: #2670 active assumed pressure is disclosed with catalogue %s', catalogue => {
  const body = render(ProDeadLoadBuilder, { props: { rows: [custom], catalogue, liveLo: 0, liveAllowance: 0 } }).body;
  expect(body).toContain('data-testid="dead-assumed"');
});

it('known wrong result: #2670 custom pressure and a genuine zero retain their magnitude', () => {
  const { roles, memory: m } = generator();
  for (const q of [1.5, 0]) {
    m.deadRows = [{ ...custom, q }];
    const plan = planInputOf(m, { roles, model: frame(2) });
    expect(plan.dead).toEqual([{ labelKey: 'loads.dead.custom', q }]);
    expect(buildLoadPlan(plan).outcome).toBe('READY');
  }
});

it.each([-0.1, 0, 0.1])('known wrong result: #2670 retain the specified volumetric row at thickness %s', thickness => {
  const { roles, memory } = generator();
  const row = { ...unknown, entryKey: 'horm_armado', thickness };
  memory.deadRows = typedDeadRows([row]);
  const plan = buildLoadPlan(planInputOf(memory, { roles, model: frame(2) }));
  if (thickness > 0) {
    expect(memory.deadRows[0]?.q).toBe(25 * thickness);
    expect(plan.outcome).toBe('READY');
  } else {
    expect(memory.deadRows).toEqual([row]);
    expect(plan.blockedKeys).toContainEqual({ key: 'loads.cirsoc101.dead.thicknessRequired' });
    expect(plan.cases).toEqual([]);
  }
});
