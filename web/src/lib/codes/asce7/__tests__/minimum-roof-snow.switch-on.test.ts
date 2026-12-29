import { expect, it } from 'vitest';
import { planInput } from '../../__tests__/family-plan-helpers';
import { gravityLayout } from '../../../engine/loads/plan-gravity';
import type { LoadModelData, LoadPlanInput, PlanSink } from '../../../engine/loads/load-plan';
import { ADAPTER } from '../inputs';
import { planAsce7Snow, roofSnow7 } from '../snow';

function snowPlan(kind: NonNullable<LoadPlanInput['snow']>['roofKind'], profile: number[], typed?: number) {
  const model: LoadModelData = { nodes: new Map(), elements: new Map(), sections: new Map([[1, { id: 1, a: 0.01 }]]), materials: new Map([[1, { id: 1, rho: 78.5 }]]), loadCases: [] };
  for (const [x, z] of profile.entries()) {
    model.nodes.set(x, { id: x, x, y: 0, z: 3 + z });
    if (x) model.elements.set(x, { id: x, nodeI: x - 1, nodeJ: x, sectionId: 1, materialId: 1 });
  }
  const ids = [...model.elements.keys()];
  const input = planInput('us', {
    model, tributaryWidth: 1, snow: { enabled: true, pg: 1, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: kind, slippery: false, roof: ids },
    codeInputs: { [ADAPTER.snow]: { pg: 1, ct: 1, cs: 0.5, roofSlopeDeg: typed } },
  });
  const sink: PlanSink = { cases: [], distributed: [], nodal: [], refs: [], derivation: [], assumptions: [], blockedKeys: [], unsupportedKeys: [] };
  const layout = gravityLayout(model, { mode: 'width', tributaryWidth: 1 });
  planAsce7Snow(input, sink, layout);
  return sink;
}

const rise = (degrees: number) => Math.tan(degrees * Math.PI / 180);

it.each([[14.996, -1], [15.004, -0.35]])('known wrong result: #2670 unrounded %f degree roof surface receives its own minimum', (degrees, expected) => {
  const sink = snowPlan('gable', [0, rise(degrees), rise(degrees) - rise(25)]);
  expect(sink.distributed.find(l => l.elementId === 1)?.q).toBeCloseTo(expected, 12);
});

it.each([[9.996, -1], [10.004, -0.35]])('known wrong result: #2670 %f degree curved eave-to-crown chord determines the minimum on every facet', (degrees, expected) => {
  const z = 2 * rise(degrees);
  const sink = snowPlan('curved', [0, 0.8 * z, z, 0.8 * z, 0], 3);
  expect(sink.distributed).toHaveLength(4);
  for (const l of sink.distributed) expect(l.q).toBeCloseTo(expected, 12);
});

it.each(['curved', 'multiple', 'dome'] as const)('known wrong result: #2670 %s roof without a supported snow profile yields a blocking reason', kind => {
  const sink = snowPlan(kind, [0, 0, 0], 3);
  expect(sink.blockedKeys.map(m => m.key)).toContain('loads.asce7.snow.blocked.roofProfile');
  expect(sink.cases).toHaveLength(0);
  expect(sink.distributed).toHaveLength(0);
});

it.each(['mono', 'hip', 'gable'] as const)('the planar %s minimum excludes precisely 15 degrees', roofKind => {
  const input = { roofKind, pg: 1, ce: 1, ct: 1, riskCategory: 'II' as const, slippery: false };
  expect(roofSnow7({ ...input, slopeDeg: 14.999 }).pm).toBe(1);
  expect(roofSnow7({ ...input, slopeDeg: 15 }).pm).toBeNull();
});

it('a curved profile with opposite minimum eligibility at its eaves is withheld', () => {
  const sink = snowPlan('curved', [0, 0.25, 0.3, 0], 3);
  expect(sink.blockedKeys.map(m => m.key)).toContain('loads.asce7.snow.blocked.roofProfile');
  expect(sink.distributed).toHaveLength(0);
});
