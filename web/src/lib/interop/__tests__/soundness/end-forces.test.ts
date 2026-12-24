import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { endActions } from '../../revit/changes';
import { modelStore, resultsStore } from '../../../store';
import { loadFixture } from '../../../templates/load-fixture';
import { toJSONModel } from '../../to-json-model';
import { buildPortal, portalSpec } from './arbitraries';

/**
 * The end actions sent to Revit and Tekla, from the engine's internal forces: on a member with
 * nothing on its span they hold it in equilibrium, ΣF = 0 and ΣM about its start = 0, in its
 * own axes. A sign taken the wrong way at either end breaks one of the six equations.
 */
describe('end actions hold every unloaded member in equilibrium', () => {
  it('for any frame, any rotation, any pins, under joint loads only', () => {
    fc.assert(fc.property(portalSpec, (spec) => {
      const x = buildPortal({ ...spec, lineLoads: [], pointLoads: [], nodalLoads: spec.nodalLoads.length ? spec.nodalLoads : [{ node: 0, f: [10, 5, -20], m: [1, 2, 3], wind: true }] }).oracle;
      x.loadCases = x.loadCases.map((c) => ({ ...c, selfWeight: undefined }));
      x.loads = x.loads.map((l) => ({ ...l, case: 'W' }));
      x.combinations = [{ id: 'C', name: 'C', factors: [{ case: 'W', factor: 1 }] }];
      modelStore.clear(); resultsStore.clear();
      loadFixture(toJSONModel(x).json, modelStore.fixtureApi() as never);
      modelStore.refreshCanonicalSections();
      const b = modelStore.solveCombinations3D(false, false, true);
      if (!b || typeof b === 'string') throw new Error(String(b));
      const r = [...b.perCombo.values()][0]!;
      const scale = Math.max(1, ...r.elementForces.flatMap((e) => [e.nStart, e.vyStart, e.vzStart, e.myStart, e.mzStart].map(Math.abs)));
      for (const e of r.elementForces) {
        const { start, end } = endActions(e);
        const L = e.length;
        for (let k = 0; k < 3; k++) expect(Math.abs(start.f[k]! + end.f[k]!), `F${k} member ${e.elementId}`).toBeLessThan(1e-7 * scale);
        expect(Math.abs(start.m[0] + end.m[0]), `Mx member ${e.elementId}`).toBeLessThan(1e-7 * scale);
        expect(Math.abs(start.m[1] + end.m[1] - L * end.f[2]), `My member ${e.elementId}`).toBeLessThan(1e-6 * scale * Math.max(1, L));
        expect(Math.abs(start.m[2] + end.m[2] + L * end.f[1]), `Mz member ${e.elementId}`).toBeLessThan(1e-6 * scale * Math.max(1, L));
      }
    }), { numRuns: 100, seed: 41 });
  }, 120_000);
});
