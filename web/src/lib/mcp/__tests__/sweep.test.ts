/**
 * parametric_sweep compares variants: each row must be the variant run on its own, the order of the
 * values must not matter, and a variant that cannot be built must change neither the next one nor
 * the models of the session.
 */
import { describe, it, expect } from 'vitest';
import { session, STEEL, ROLLER_X } from './helpers';

const base = {
  kind: 'truss', params: { kind: 'parallelChord', spanM: 12, riseM: 0, panelsPerHalf: 3 },
  loads: { add_member_loads: [{ section: 2, qz: -5, case: 'D' }] },
  combinations: [{ name: 'U', factors: { D: 1.4 } }],
};
const rowOf = (r: any) => JSON.stringify({ ...r, value: undefined, values: undefined });

describe('parametric_sweep: each variant as if run alone', () => {
  it('a row equals the same value swept alone, whatever the order, and a value that cannot be built leaves the others and the session\'s models as they were', { timeout: 120_000 }, async () => {
    const { call, ws } = session();
    await call('create_model', { name: 'kept', nodes: [0, 3, 6].map((x, i) => ({ id: i + 1, x, y: 0, z: 0 })), elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }], loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: -10, qZJ: -10, caseId: 1 } })) });
    const kept = JSON.stringify([...ws.models.values()].map((m) => [m.id, m.revision, m.snapshot, m.history.length]));
    const values = [0.8, 1.2, 1.6];
    const together = await call('parametric_sweep', { ...base, vary: { param: 'depthM', values } });
    const reversed = await call('parametric_sweep', { ...base, vary: { param: 'depthM', values: [...values].reverse() } });
    const alone = await Promise.all(values.map(async (v) => (await call('parametric_sweep', { ...base, vary: { param: 'depthM', values: [v] } })).rows[0]));
    values.forEach((v, i) => {
      expect(rowOf(together.rows[i]), `depth ${v} in the sweep and alone`).toBe(rowOf(alone[i]));
      expect(rowOf(reversed.rows[values.length - 1 - i]), `depth ${v} swept the other way`).toBe(rowOf(alone[i]));
    });
    const withBad = await call('parametric_sweep', { ...base, vary: { param: 'depthM', values: [0.8, -1, 1.6] } });
    expect(withBad.rows).toHaveLength(3);
    expect(withBad.rows[1].error, 'the variant that cannot be built says why').toBeTruthy();
    expect(rowOf(withBad.rows[0])).toBe(rowOf(alone[0]));
    expect(rowOf(withBad.rows[2])).toBe(rowOf(alone[2]));
    expect(JSON.stringify([...ws.models.values()].map((m) => [m.id, m.revision, m.snapshot, m.history.length]))).toBe(kept);
    expect(ws.current).toBe('m1');
    const after = await call('solve', { self_weight: false });
    expect(after.cases[0].reactions_sum_kN.fz).toBeCloseTo(60, 6);
  });
});
