import { afterEach, describe, expect, it, vi } from 'vitest';
import { declaredTestDemands } from './helpers/declared-demands';
import { verifyByFlange, verifyFlangeCases, type SteelDesignParams } from '../codes/argentina/cirsoc301';
import { distinctCases } from '../codes/argentina/cirsoc301-cases';
import { engineGateSteelCases, type SteelDemandSet } from '../codes/argentina/cirsoc301-engine-gate';
import * as kernel from '../codes/argentina/cirsoc301-kernel';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';

const section = profileToSectionFull(profileByName('IPE 300')!);
const params: SteelDesignParams = { Fy: 250, Fu: 400, E: 200000, A: section.a!, Iz: section.iy!, Iy: section.iz!,
  h: section.h!, b: section.b!, tw: section.tw!, tf: section.tf!, J: section.j!, shape: 'I', builtUp: false, L: 6, Lb: 2, loadPosition: 'web' };
let seed = 7;
const next = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(next() * xs.length)]!;
/** Combinations that repeat forces and data, as a truss under sixty of them does. */
const inputs = (n: number) => Array.from({ length: n }, (_, i) => ({
  elementId: pick([4, 9]), combinedShear: next() < 0.5, params: { ...params, Cb: pick([1, 1.3]), Lb: pick([2, 6]) },
  demand: declaredTestDemands([{ comboId: i + 1, comboName: `C${i + 1}`, forces: {
    t: 0.5, x: 3, n: pick([-80, 0, 120]), my: pick([-40, 0, 40]), mz: pick([0, 2]), vy: pick([0, 3]), vz: pick([0, 25]), torsion: 0,
  } }])[0]!.section('My'),
}));
afterEach(() => vi.restoreAllMocks());

describe('the same question asked of the engine many times', () => {
  it('is asked once, and every one asked reads the answer it would have had alone', () => {
    for (const trace of [false, true]) for (const n of [1, 40, 300]) {
      const data = inputs(n), alone = data.map((d) => verifyFlangeCases([d], { trace })[0]!);
      const call = vi.spyOn(kernel, 'engineCheckMembers');
      const together = verifyFlangeCases(data, { trace });
      expect(together).toEqual(alone);
      const asked = call.mock.calls.reduce((s, [, forces]) => s + forces.length, 0);
      expect(asked).toBeLessThanOrEqual(Math.min(n, 2 * 2 * 3 * 3 * 2 * 3));
      call.mockRestore();
      expect(alone.map((c) => c.verification)).toEqual(data.map((d) => verifyByFlange(d, { trace })));
    }
  });

  it('keeps apart data that differ in anything, and forces that differ in anything', () => {
    const f = { Nu: 1, Muz: 2, Muy: 3, Vu: 4 }, id = (k: number, p: SteelDesignParams) => ({ ...p, elementId: k });
    const same = distinctCases([{ params, forces: f }, { params: { ...params }, forces: { ...f } }], id);
    expect([same.members.length, same.forces.length, same.at]).toEqual([1, 1, [0, 0]]);
    const apart = distinctCases([{ params, forces: f }, { params: { ...params, Lb: 2.0001 }, forces: f }, ...(['Nu', 'Muz', 'Muy', 'Vu'] as const).map((k) => ({ params, forces: { ...f, [k]: 9 } }))], id, 1);
    expect(apart.members).toHaveLength(2);
    expect(apart.at).toEqual([0, 1, 2, 3, 4, 5]);
    expect(apart.forces.map((x) => x.elementId)).toEqual([1, 2, 1, 1, 1, 1]);
  });

  it('certifies as one case at a time does: a pass stands only if every case passes, with the widest bounds', () => {
    const force = (Muz: number): SteelDemandSet => ({ Nu: 0, Muz, Muy: 0, Vu: 5 });
    const v = verifyFlangeCases(inputs(1), { trace: false })[0]!.verification, passing = { ...v, overallStatus: 'ok' as const };
    for (const moments of [[10, 20, 20, 10], [10, 400, 10], [10, 5000], [30]]) for (const Lb of [[2], [2, 6]]) {
      const cases = Lb.flatMap((l) => moments.map((m) => ({ params: { ...params, Lb: l }, demands: [force(m)] })));
      const all = engineGateSteelCases(passing, cases).engineRecheck, each = cases.map((c) => engineGateSteelCases(passing, [c]).engineRecheck);
      expect(all.certifiedOk).toBe(each.every((r) => r.certifiedOk));
      expect(all.disagrees).toBe(!all.certifiedOk);
      const known = each.every((r) => r.certified);
      expect(all.certified).toBe(known);
      expect(all.utilizationUpper).toBe(known ? Math.max(...each.map((r) => r.utilizationUpper!)) : undefined);
      expect(all.utilizationLower).toBe(known ? Math.max(...each.map((r) => r.utilizationLower!)) : undefined);
    }
  });

  it('certifies nothing without a demand, nor with an answer missing', () => {
    const v = { ...verifyFlangeCases(inputs(1), { trace: false })[0]!.verification, overallStatus: 'ok' as const };
    expect(engineGateSteelCases(v, [{ params, demands: [] }]).overallStatus).toBe('fail');
    const real = kernel.engineCertifyMembers;
    vi.spyOn(kernel, 'engineCertifyMembers').mockImplementation((...a) => real(...a)!.slice(1));
    expect(engineGateSteelCases(v, [{ params, demands: [{ Nu: 0, Muz: 1, Muy: 0, Vu: 0 }] }, { params: { ...params, Lb: 3 }, demands: [{ Nu: 0, Muz: 1, Muy: 0, Vu: 0 }] }]).overallStatus).toBe('fail');
  });
});
