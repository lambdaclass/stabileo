import { it, expect } from 'vitest';
import { buildLoadPlan, type PlanSink } from '../../../engine/loads/load-plan';
import { loadCodeFor } from '../../families';
import { planInput } from '../../__tests__/family-plan-helpers';
import { mesh } from '../../../engine/loads/__tests__/snow-surface-round2-fixture';

for (const family of ['eurocode', 'uk'] as const) {
  for (const mode of ['width', 'panels'] as const) {
    it.each([false, true])('known wrong result: #2670 ' + family + ' ' + mode + ' refuses an automatic shell roof, separate member present=%s', beam => {
      const model = mesh([]);
      for (const [i, [x, y]] of [[0, 0], [4, 0], [4, 4], [0, 4], [10, 0], [14, 0]].entries()) {
        model.nodes.set(i + 1, { id: i + 1, x: x!, y: y!, z: 4 });
      }
      if (beam) model.elements.set(1, { id: 1, nodeI: 5, nodeJ: 6, sectionId: 1, materialId: 1 });
      model.quads = new Map([[1, { id: 1, nodes: [1, 2, 3, 4], thickness: 0.2, materialId: 1 }]]);
      const code = family === 'uk' ? 'en1991-1-3-uk' : 'en1991-1-3';
      const i = planInput(family, { model, gravity: { mode }, tributaryWidth: 1,
        snow: { enabled: true, pg: 0, source: 'site', terrain: 'C', exposure: 'partial', thermal: 'normal', category: 'II', roofKind: 'mono', slippery: false },
        codeInputs: { [code]: { sk: 1, zone: 2, altitude: 100, roof: 'monopitch' } } });
      const p = buildLoadPlan(i);
      expect(p.outcome).toBe('BLOCKED');
      expect(p.blockedKeys).toContainEqual({ key: 'loads.ec.blocked.shellSnow' });
      expect(p.cases.filter(c => c.type === 'S')).toEqual([]);
      const adapter = loadCodeFor(code);
      if (adapter?.role !== 'snow') throw Error(code);
      const sink: PlanSink = { cases: [], nodal: [], distributed: [], refs: [], assumptions: [], derivation: [], unsupportedKeys: [], blockedKeys: [] };
      expect(adapter.plan(i, sink)).toBe(false);
      expect(sink.blockedKeys).toContainEqual({ key: 'loads.ec.blocked.shellSnow' });
      expect(sink.distributed).toEqual([]);
      if (beam) {
        i.snow!.roof = [1];
        const selected = buildLoadPlan(i);
        expect(selected.outcome).toBe('READY');
        const snow = selected.distributed.filter(d => d.caseType === 'S');
        expect(snow.map(d => d.elementId)).toEqual([1]);
        expect(snow[0]!.q).toBeCloseTo(family === 'uk' ? -0.32 : -0.8, 12);
        model.quads.clear();
        i.snow!.roof = undefined;
        expect(buildLoadPlan(i).distributed.filter(d => d.caseType === 'S')).toEqual(snow);
      }
    });
  }
}

it('recognizes an exposed shell roof with saved Eurocode snow settings', async () => {
  const { modelFeatures } = await import('../../../provenance/model-features');
  const base = mesh([[[0, 0, 3], [4, 0, 3], [4, 4, 3], [0, 4, 3]]]);
  const geometry = { nodes: [...base.nodes], elements: [...base.elements], quads: [[1, { id: 1, nodes: [1, 2, 3, 4] }]] as Array<[number, {id: number; nodes: number[]}]> };
  for (const code of ['en1991-1-3', 'en1991-1-3-uk', 'ts498-1997-snow']) {
    for (const enabled of [true, false]) {
      const regulations = { roles: { snow: { adapterId: code, settings: { enabled } } } };
      expect(modelFeatures({ ...geometry, regulations }).has('ecShellRoofSnow')).toBe(enabled && code.startsWith('en'));
      expect(modelFeatures({ ...geometry, regulations, quads: [] }).has('ecShellRoofSnow')).toBe(false);
    }
  }
});
