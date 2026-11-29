import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadModelData } from '../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON, stack } from './family-plan-helpers';

const codeInputs = {
  'asce7-22-seismic': { sds: 1, sd1: 0.6, s1: 0.5, tl: 8, systemKey: 'steelSMF', periodKey: 'steelMRF', torsion: true, orthogonal: true },
  'en1998-1': { agR: 0.12, groundType: 'C', q: 3 },
  tbdy2018: { ss: 1, s1: 0.3, soil: 'ZC', bks: 3, system: 'A11' },
};
type Family = 'us' | 'eurocode' | 'uk' | 'turkey';
function plan(family: Family, model: LoadModelData) {
  const input = planInput(family, { model, codeInputs, seismic: SEISMIC_ON(false) });
  if (family === 'uk') input.regulations.seismic = stack('eurocode').seismic;
  return buildLoadPlan(input);
}

const equipment = (nodeId: number, weight: number) => ({
  type: 'nodal3d' as const, data: { id: nodeId, caseId: 1, nodeId, fz: -weight, fx: 0, fy: 0, mx: 0, my: 0, mz: 0 },
});

describe.each(['us', 'eurocode', 'uk', 'turkey'] as const)('%s physical centre of seismic mass', family => {
  const model = { ...frame(1), loadCases: [{ id: 1, name: 'Permanent plant', type: 'D' }] };
  const weight = 100;
  const generate = (points: Array<[number, number]>) => plan(family, { ...model, loads: points.map(([id, w]) => equipment(id, w)) } as LoadModelData);
  it.skip('known wrong result: #2670 moving permanent equipment changes the torque of every horizontal resultant', () => {
    const centred = generate([[5, weight / 2], [7, weight / 2]]), bare = generate([]);
    const total = bare.factors.seismicWeight!.value + weight;
    expect(centred.factors.seismicWeight!.value).toBeCloseTo(total, 9);
    const actions = (p: typeof centred) => p.cases.flatMap((c, i) => {
      if (c.type !== 'E') return [];
      const loads = p.nodal.filter(n => n.caseIndex === i);
      return [loads.reduce((a, n) => {
        const pt = model.nodes.get(n.nodeId)!;
        return { x: a.x + n.fx, y: a.y + n.fy, m: a.m + (pt.x - 3) * n.fy - (pt.y - 3) * n.fx + (n.mz ?? 0) };
      }, { x: 0, y: 0, m: 0 })];
    });
    const ref = actions(centred);
    expect(ref.some(c => c.x > 0)).toBe(true);
    expect(ref.some(c => c.y > 0)).toBe(true);
    for (const [node, sign] of [[5, -1], [7, 1]] as const) {
      const shifted = actions(generate([[node, weight]]));
      expect(shifted).toHaveLength(ref.length);
      shifted.forEach((r, i) => {
        expect(r.x).toBeCloseTo(ref[i]!.x, 8);
        expect(r.y).toBeCloseTo(ref[i]!.y, 8);
        expect(r.m - ref[i]!.m).toBeCloseTo(sign * 3 * weight / total * (r.y - r.x), 8);
      });
    }
  });

  it.skip('known wrong result: #2670 unsupported regional equipment weights withhold the earthquake and its combinations', () => {
    const massSource = { kind: 'custom' as const, factors: [], weights: [{ on: 'floor', region: { nodeIds: [5, 6] }, w: 2 }] };
    const p = plan(family, { ...model, massSource } as LoadModelData);
    expect(p.blockedKeys.map(m => m.key)).toContain('loadPlan.blocked.seismicMassLocation');
    expect(p.cases.filter(c => c.type === 'E')).toEqual([]);
    expect(p.combinations).toEqual([]);
  });
});
