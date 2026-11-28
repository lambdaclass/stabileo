import { beforeAll, beforeEach, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { defaultRegulations } from '../../../lib/codes/roles';
import { initSolver } from '../../../lib/engine/wasm-solver';
import { buildLoadPlan } from '../../../lib/engine/loads/load-plan';
import { columns } from '../../../lib/engine/loads/__tests__/wind-integration-fixture';
import { modelStore, regulationsStore } from '../../../lib/store';
import { generateSavedLoads } from '../../../lib/store/saved-loads';
import { autoLoadsDefaults, typedDeadRows } from '../auto-loads-memory';
import { planInputOf } from '../auto-loads-plan';
import ProDeadLoadBuilder from '../ProDeadLoadBuilder.svelte';

const unknown = { entryKey: 'retired-catalogue-row', q: 0, thickness: 0, isPartition: true, onBattens: false };
const custom = { ...unknown, entryKey: null, q: 1.5 };
const reason = { key: 'loadPlan.blocked.unknownDeadEntry', params: { key: unknown.entryKey } };
beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); });

it.skip.each([false, true])('known wrong result: #2670 unresolved pressure blocks generation after conversion %s', convert => {
  const roles = defaultRegulations();
  const memory = autoLoadsDefaults(roles);
  memory.deadRows = convert ? typedDeadRows([unknown]) : [unknown];
  const result = buildLoadPlan(planInputOf(memory, { roles, model: columns([0, 3]) }));
  expect(result.blockedKeys).toContainEqual(reason);
  expect(result.outcome).toBe('BLOCKED');
  expect(result.cases).toEqual([]);
  expect(memory.deadRows).toEqual([unknown]);
});

it.skip('known wrong result: #2670 saved generator keeps the model untouched for an unresolved entry', () => {
  regulationsStore.configureRole('loads', { dialog: { deadRows: [unknown] } }, true);
  const before = modelStore.loads.slice();
  expect(generateSavedLoads()).toContainEqual(reason);
  expect(modelStore.loads).toEqual(before);
});

it.skip('known wrong result: #2670 known table rows retain full pressure and partition designation', () => {
  const thickness = 0.123456789;
  const [converted] = typedDeadRows([{ ...unknown, entryKey: 'horm_armado', thickness }]);
  expect(converted).toEqual({ ...unknown, entryKey: null, thickness, q: 25 * thickness });
});

it.skip.each([true, false])('known wrong result: #2670 active assumed pressure is disclosed with catalogue %s', catalogue => {
  const body = render(ProDeadLoadBuilder, { props: { rows: [custom], catalogue, liveLo: 0, liveAllowance: 0 } }).body;
  expect(body).toContain('data-testid="dead-assumed"');
});

it.skip('known wrong result: #2670 custom pressure and a genuine zero retain their magnitude', () => {
  const roles = defaultRegulations();
  for (const q of [1.5, 0]) {
    const m = autoLoadsDefaults(roles);
    m.deadRows = [{ ...custom, q }];
    const plan = planInputOf(m, { roles, model: columns([0, 3]) });
    expect(plan.dead).toEqual([{ labelKey: 'loads.dead.custom', q }]);
    expect(buildLoadPlan(plan).blockedKeys).not.toContainEqual(reason);
  }
});
