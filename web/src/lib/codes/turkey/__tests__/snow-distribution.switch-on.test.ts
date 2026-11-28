import { expect, it } from 'vitest';
import { TS498_SNOW } from '../family';
import { planInput } from '../../__tests__/family-plan-helpers';
import { gravityLayout, type GravityLayout } from '../../../engine/loads/plan-gravity';
import { buildLoadPlan, type PlanSink } from '../../../engine/loads/load-plan';
import { mesh } from '../../../engine/loads/__tests__/snow-surface-round2-fixture';

function roof(mixed = false) {
  const model = mesh([[[0, 0, 3], [8, 0, 3], [12, 2, 5], [4, 2, 5]],
    ...(mixed ? [[[20, 0, 4], [24, 0, 4], [24, 4, 4], [20, 4, 4]] as Array<[number, number, number]>] : [])]);
  return planInput('turkey', { model, tributaryWidth: 1, gravity: { mode: 'width' },
    snow: { enabled: true, pg: 0, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'mono', slippery: false },
    codeInputs: { 'ts498-1997-snow': { zone: 'II', altitudeM: 900 } } });
}

function applied(i: ReturnType<typeof roof>, layout?: GravityLayout) {
  const sink: PlanSink = { cases: [], nodal: [], distributed: [], refs: [], assumptions: [], derivation: [], unsupportedKeys: [], blockedKeys: [] };
  expect(TS498_SNOW.plan(i, sink, layout)).toBe(true);
  return sink;
}

it.skip('known wrong result: #2670 a selected shared roof carrier receives no snow from a floor point', () => {
  const input = roof();
  const layout = gravityLayout(input.model, { mode: 'width', tributaryWidth: 1 });
  const carrier = [...layout.roof][0]!;
  const {nodeI, nodeJ} = input.model.elements.get(carrier)!;
  input.snow!.roof = [carrier];
  layout.widthMembers = [];
  layout.points = [{ elementId: carrier, nodeId: nodeI, w: 2, roof: true, panel: 0 }, { elementId: carrier, nodeId: nodeJ, w: 3, roof: false, panel: 1 }];
  input.codeInputs = { 'ts498-1997-snow': { zone: 'II', altitudeM: 900, roofSlopeDeg: 45 } };
  for (const selected of [true, false]) {
    input.snow!.roof = selected ? [carrier] : undefined;
    const result = applied(input, layout);
    expect(result.nodal.map(n => n.nodeId)).toEqual([nodeI]);
    expect(result.nodal[0]!.fz).toBeCloseTo(-0.589 * 2, 12);
  }
  layout.roof.delete(carrier);
  input.snow!.roof = [carrier];
  expect(applied(input, layout).nodal.map(n => n.nodeId)).toEqual([nodeI, nodeJ]);
});

it.skip.each([false, true])('known wrong result: #2670 names snow using only applied geometry-derived pressures, mixed=%s', mixed => {
  const input = roof(mixed);
  const plan = buildLoadPlan(input);
  expect(plan.blockedKeys).toEqual([]);
  const direct = applied(input);
  for (const result of [plan, direct]) {
    const snow = result.cases.find(c => c.type === 'S');
    expect(snow).toBeDefined();
    const loads = result.distributed.filter(d => d.caseType === 'S');
    expect(loads.length).toBeGreaterThan(0);
    const pressures = [...new Set(loads.map(d => Math.round(-d.q * 1000) / 1000))].sort();
    expect(pressures).toEqual(mixed ? [0.589, 0.95] : [0.589]);
    if (mixed) expect(snow!.nameParams?.pk).toBeUndefined();
    else expect(snow!.nameParams?.pk).toBe(0.589);
  }
});
