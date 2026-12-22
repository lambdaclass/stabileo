import { describe, expect, it } from 'vitest';
import { evidenceOf, isWhole, meshFactors, meshSize, meshStudyInputs, quantityOf, type QuantityStudy } from '../verification';
import type { FeCaseResult, FeJointInput } from '../../connection/fe/types';

const input = { cases: [{ id: 'a', forces: [] }, { id: 'b', forces: [] }], options: { meshFactor: 1.2, control: { tolerance: 1e-4 } } } as unknown as FeJointInput;

/** A plate of `n` × `n` unit squares, its elements `n²`, and the rest of a result. */
function result(over: Partial<{ n: number; utilization: number; loadFactor: number; balance: object | undefined; residuals: number[]; checks: object[]; limit: object | null; rotation: number }> = {}): FeCaseResult {
  const n = over.n ?? 2;
  const nodes: [number, number, number][] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) nodes.push([i, j, 0]);
  const quads: [number, number, number, number][] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) quads.push([j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i]);
  return {
    id: 'a', utilization: over.utilization ?? 0.8, checks: over.checks ?? [], limit: over.limit ?? null, passes: true, detailingPasses: true, unbalancedForce: [0, 0, 0], unbalancedMoment: [0, 0, 0],
    analysis: {
      loadFactor: over.loadFactor ?? 1, plates: [{ nodes, quads }], ends: [{ rotation: [0, over.rotation ?? 0.01, 0] }],
      steps: (over.residuals ?? [1e-6, 2e-5]).map((residual) => ({ loadFactor: 1, iterations: 3, stiffness: 1, positiveDefinite: true, residual })),
      balance: 'balance' in over ? over.balance : { forceError: 1e-10, momentError: 1e-10, turn: 0.01, passes: true },
    },
  } as unknown as FeCaseResult;
}

describe('the meshes of a joint’s mesh study', () => {
  it('start from the mesh in use and refine it by 1.5, or by what keeps the finest at the engine’s 0.25', () => {
    expect(meshFactors(input).map((f) => +f.toFixed(4))).toEqual([1.2, 0.8, 0.5333, 0.3556]);
    const fine = meshFactors({ ...input, options: { meshFactor: 0.7 } } as FeJointInput);
    expect(fine[3]).toBeCloseTo(0.25, 12);
    expect(fine[0]! / fine[1]!).toBeGreaterThan(1.3);
    expect(fine[1]! / fine[2]!).toBeCloseTo(fine[0]! / fine[1]!, 12);
    expect(meshFactors({ ...input, options: {} } as FeJointInput)[0]).toBe(1);
    const jobs = meshStudyInputs(input, 'b');
    expect(jobs).toHaveLength(3);
    expect(jobs.every((j) => j.cases.length === 1 && j.cases[0]!.id === 'b')).toBe(true);
    expect(jobs.map((j) => +j.options!.meshFactor!.toFixed(4))).toEqual([0.8, 0.5333, 0.3556]);
    expect(jobs.map((j) => j.options!.control)).toEqual([input.options!.control, input.options!.control, input.options!.control]);
  });

  it('are sized by the root of the plates’ area over their elements', () => {
    expect(meshSize(result({ n: 2 }))).toBeCloseTo(1, 12);
    expect(meshSize(result({ n: 4 }))).toBeCloseTo(1, 12);
    const half = result({ n: 4 });
    half.analysis.plates[0]!.nodes = half.analysis.plates[0]!.nodes.map(([x, y, z]) => [x / 2, y / 2, z]);
    expect(meshSize(half)).toBeCloseTo(0.5, 12);
  });
});

describe('the quantities read on each mesh', () => {
  it('are the utilization, the limit reached, the turn of the ends, and the worst decisive check of each group', () => {
    const r = result({
      utilization: 0.9, rotation: 0.02, limit: { factor: 1.7, reached: true },
      checks: [{ kind: 'boltTension', ratio: 0.6, decides: true }, { kind: 'boltShear', ratio: 0.7, decides: true }, { kind: 'weldStress', ratio: 0.95, decides: false }, { kind: 'plateStrain', ratio: 0.4, decides: true }],
    });
    expect(quantityOf(r, 'utilization')).toBe(0.9);
    expect(quantityOf(r, 'limit')).toBe(1.7);
    expect(quantityOf(r, 'turn')).toBeCloseTo(0.02, 12);
    expect(quantityOf(r, 'bolts')).toBe(0.7);
    expect(quantityOf(r, 'plates')).toBe(0.4);
    expect(quantityOf(r, 'platePeak')).toBeNull();
    const peaked = result();
    (peaked.analysis.plates[0] as { maxPlasticStrain?: number }).maxPlasticStrain = 0.07;
    expect(quantityOf(peaked, 'platePeak')).toBe(0.07);
    expect(quantityOf(r, 'welds')).toBeNull();
    expect(quantityOf(result({ limit: { factor: 4, reached: false } }), 'limit')).toBeNull();
    expect(quantityOf(result({ limit: { factor: 4, reached: true, lost: true } }), 'limit')).toBeNull();
  });
});

describe('the evidence of a result', () => {
  const settled = { key: 'utilization' as const, grids: [], study: { verdict: 'verified' }, inUseError: 0.01 } as unknown as QuantityStudy;
  it('is verified only when it balances, every step met the tolerance, it carried its forces and its utilization stopped depending on the mesh', () => {
    expect(evidenceOf(result(), 1e-4, false, settled).state).toBe('verified');
    expect(evidenceOf(result(), 1e-4, false, null).concerns).toEqual(['meshNotStudied']);
    expect(evidenceOf(result(), 1e-4, false, { ...settled, study: { verdict: 'coarse' } } as unknown as QuantityStudy).concerns).toEqual(['mesh']);
    expect(evidenceOf(result(), 1e-4, false, { ...settled, study: null } as unknown as QuantityStudy).concerns).toEqual(['mesh']);
    expect(evidenceOf(result({ balance: { forceError: 1e-2, momentError: 0, turn: 0, passes: false } }), 1e-4, false, settled).concerns).toEqual(['balance']);
    expect(evidenceOf(result({ balance: undefined }), 1e-4, false, settled).concerns).toEqual(['balance']);
    expect(evidenceOf(result(), 1e-4, false, settled, false).concerns).toEqual(['leftOut']);
    expect(isWhole({ members: [{ section: {} }, { section: {} }] }, [])).toBe(true);
    expect(isWhole({ members: [{ section: {} }, { section: null }] }, [])).toBe(false);
    expect(isWhole({ members: [{ section: {} }, { section: {} }] }, [2])).toBe(false);
    expect(evidenceOf(result({ residuals: [1e-6, 3e-4] }), 1e-4, false, settled).concerns).toEqual(['residual']);
    expect(evidenceOf(result({ residuals: [] }), 1e-4, false, settled).concerns).toEqual(['residual']);
    expect(evidenceOf(result({ loadFactor: 0.8 }), 1e-4, false, settled).concerns).toEqual(['short']);
    for (const verdict of ['bounded', 'insensitive']) expect(evidenceOf(result(), 1e-4, false, { ...settled, study: { verdict } } as unknown as QuantityStudy).state).toBe('verified');
    expect(evidenceOf(result(), 1e-4, false, { ...settled, inUseError: 0.05 } as unknown as QuantityStudy).concerns).toEqual(['mesh']);
    expect(evidenceOf(result(), 1e-4, false, { ...settled, inUseError: null } as unknown as QuantityStudy).concerns).toEqual(['mesh']);
  });

  it('flags turns beyond the reach of moderate rotations when the plates follow their deflection', () => {
    const turned = result({ balance: { forceError: 1e-10, momentError: 0.04, turn: 0.06, passes: true } });
    expect(evidenceOf(turned, 1e-4, true, settled).concerns).toEqual(['turn']);
    expect(evidenceOf(turned, 1e-4, false, settled).concerns).toEqual([]);
  });
});
