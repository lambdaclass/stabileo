import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { BUILDINGS } from '../../../../scripts/pro-examples/buildings';
import { codeToModel } from '../../model/code/format';
import { initSolver } from '../../engine/wasm-solver';
import { buildLoadPlan } from '../../engine/loads/load-plan';
import { findOccupancy } from '../../codes/cirsoc101/live-loads';
import { historyStore, modelStore, uiStore } from '..';
import { regulationsStore } from '../regulations.svelte';
import { applyPlateMeshes, createPlate, plateEntry, planPlateMesh } from '../physical-plates';
import { loadPlanModel } from '../load-plan-model';
import { applyLoadPlan } from '../apply-load-plan';
import { tp } from '../../i18n';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear();
  historyStore.clear();
  uiStore.analysisMode = 'pro';
  for (const role of ['basis', 'loads', 'wind', 'snow', 'seismic'] as const) regulationsStore.configureRole(role, {}, true);
});

it.each(['generator', 'file'])('known wrong result: #2670 every flight and landing carries its own occupancy in the %s', source => {
  const text = source === 'generator' ? BUILDINGS['pro-rc-party-wall']!() : readFileSync(new URL('../../templates/examples/pro-rc-party-wall.stabileo.txt', import.meta.url), 'utf8');
  const parsed = codeToModel(text);
  expect(parsed.errors).toEqual([]);
  const groups = parsed.snapshot!.groups!.map(([, group]) => group);
  for (const name of ['Tramo 1', 'Tramo 2', 'Descanso', 'Descanso de piso']) {
    const stair = groups.filter(g => g.name.startsWith(name + ' ·'));
    expect(stair).toHaveLength(6);
    expect(stair.every(g => g.data?.liveOccupancy === 'escalera_otros')).toBe(true);
  }
  expect(groups.filter(g => g.data?.liveOccupancy !== undefined)).toHaveLength(24);
});

it.each([false, true])('known wrong result: #2670 common stairs use projected live pressure and require tread actions, meshed %s', meshed => {
  const add = (x: number, rise: number, stair: boolean) => {
    const outline = [[0, 0, 0], [2, 0, 0], [2, 2, rise], [0, 2, rise]].map(([dx, y, z]) => modelStore.addNode(x + dx!, y!, 3 + z!));
    const made = createPlate({ outline, materialId: 1, thickness: 0.15 });
    if ('problem' in made) throw Error(made.problem);
    if (stair) modelStore.setGroupData(made.id, { ...plateEntry(made.id)!.group.data, liveOccupancy: 'escalera_otros' });
    if (meshed) applyPlateMeshes([planPlateMesh(made.id, { size: 1 })!]);
    return meshed ? plateEntry(made.id)!.group.members.quads! : [-made.id];
  };
  const plan = () => buildLoadPlan({ regulations: regulationsStore.roles, model: loadPlanModel(),
    gravity: { mode: 'panels', slab: 'twoWay', loadEveryPanel: true }, dead: [], occupancyKey: 'vivienda', tributaryWidth: 1,
    reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true });
  const dwelling = add(0, 0, false);
  const original = plan();
  expect(original.outcome).toBe('READY');
  const flight = add(5, 1, true), landing = add(10, 0, true);
  expect(applyLoadPlan(original, { clearExisting: false, bothSenses: true, nameOf: tp })?.key).toBe('autoLoad.previewStale');
  const result = plan();
  const pressure = (id: number) => result.surface.filter(s => s.quadId === id && s.caseType === 'L').reduce((sum, s) => sum + s.q, 0);
  for (const [keys, target] of [[dwelling, findOccupancy('vivienda')!.uniformKNm2!], [flight, 5 * 2 / Math.hypot(2, 1)], [landing, 5]] as const) {
    expect(keys.length).toBeGreaterThan(0);
    for (const id of keys) expect(pressure(id)).toBeCloseTo(target, 10);
  }
  expect(result.blockedKeys.map(m => m.key)).toContain('loadPlan.blocked.concentratedRule');
  expect(result.outcome).toBe('BLOCKED');
  expect(applyLoadPlan(result, { clearExisting: false, bothSenses: true, nameOf: tp })).toBeDefined();
  expect(modelStore.loads).toHaveLength(0);
});

it('requires an occupancy decision on an older stair file before generating loads', () => {
  const outline = [[0, 0, 3], [2, 0, 3], [2, 2, 4], [0, 2, 4]].map(([x, y, z]) => modelStore.addNode(x!, y!, z!));
  const made = createPlate({ outline, materialId: 1, thickness: 0.15 });
  if ('problem' in made) throw Error(made.problem);
  modelStore.setGroupData(made.id, { ...plateEntry(made.id)!.group.data, stair: { steps: 6 } });
  const p = buildLoadPlan({ regulations: regulationsStore.roles, model: loadPlanModel(), dead: [], occupancyKey: 'vivienda', tributaryWidth: 1,
    reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true });
  expect(p.blockedKeys).toEqual([{ key: 'loadPlan.blocked.stairOccupancy', params: { id: made.id } }]);
  expect(p.surface).toEqual([]);
});
