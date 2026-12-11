import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/gilbert-2003/reference-results/ground_structures.json';
import { fullVolume, memberAdding, nativeRuns, threePoint } from '../case';
import { ground } from '../../michell1904/case';

describe('Gilbert 2003 case', () => {
  it('builds ground structures of the size the reference script counts', () => {
    expect(ground(8).bars).toHaveLength(reference.potentialBars['8']);
    expect(ground(8).bars).toHaveLength(nativeRuns[0].potentialBars);
  });

  it('reaches the native member-adding result and the full ground structure’s optimum at 1/8', () => {
    const p = threePoint(8);
    const out = memberAdding(p, 8)!;
    const native = nativeRuns.find((r) => r.divisionsPerUnit === 8)!;
    expect(out.active).toHaveLength(native.activeBars);
    expect(out.rounds).toHaveLength(native.rounds);
    expect(Math.abs(out.volume - fullVolume(8)!) / fullVolume(8)!).toBeLessThan(1e-7);
    expect(out.rounds.at(-1)!.worst).toBeLessThanOrEqual(1 + 1e-4);
  });
});
