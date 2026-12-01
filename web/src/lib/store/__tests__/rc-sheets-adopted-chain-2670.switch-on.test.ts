import { describe, expect, it } from 'vitest';
import { withAdoptedCombined } from '../rc-sheets-footings';
import type { FootingDemand } from '../../rc-sheets/footing-types';

const demand = (key: string, nodeId: number) => ({ key, name: key, nodeId, at: { x: nodeId, y: 0, z: 0 }, column: null } as unknown as FootingDemand);
const all = () => [demand('A', 1), demand('B', 2), demand('C', 3)];
const covered = (out: FootingDemand[]) => out.flatMap((d) => [d.key, ...(d.carried ? [d.carried.key] : [])]).sort();
const pairs = (out: FootingDemand[]) => out.map((d) => (d.carried ? `${d.key}+${d.carried.key}` : d.key)).sort();

describe('#2670 c60 rc-sheets-footings.ts:243: adopting combined footings keeps every column once', () => {
  it.skip('known wrong result: #2670: A–B then B–C keeps C', () => {
    const out = withAdoptedCombined(all(), { A: { with: 'B' }, B: { with: 'C' } } as never);
    expect(covered(out)).toEqual(['A', 'B', 'C']);
    expect(pairs(out)).toEqual(['A+B', 'C']);
  });

  it.skip('known wrong result: #2670: B–C then A–B, in the other order, keeps every column', () => {
    const out = withAdoptedCombined(all(), { B: { with: 'C' }, A: { with: 'B' } } as never);
    expect(covered(out)).toEqual(['A', 'B', 'C']);
  });

  it.skip('known wrong result: #2670: C–B with A–B gives B to one footing only', () => {
    const out = withAdoptedCombined(all(), { A: { with: 'B' }, C: { with: 'B' } } as never);
    expect(covered(out)).toEqual(['A', 'B', 'C']);
    expect(pairs(out)).toEqual(['A+B', 'C']);
  });

  it('A–B adopted alone still combines A and B', () => {
    const out = withAdoptedCombined(all(), { A: { with: 'B' } } as never);
    expect(pairs(out)).toEqual(['A+B', 'C']);
  });

  it('A–B and B–A combine once', () => {
    const out = withAdoptedCombined(all(), { A: { with: 'B' }, B: { with: 'A' } } as never);
    expect(pairs(out)).toEqual(['A+B', 'C']);
  });
});
