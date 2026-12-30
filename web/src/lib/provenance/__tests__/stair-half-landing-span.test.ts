import { describe, expect, it } from 'vitest';
import { landingDepth, layoutCirculation } from '../../model/building/circulation';
import { modelFeatures, type FeatureSnapshot } from '../model-features';

const spec = (path: Array<{ x: number; y: number }>) => ({ path, width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 });
const TURN = [{ x: 0, y: 0 }, { x: 2.3, y: 0 }, { x: 2.3, y: 1.4 }, { x: 0, y: 1.4 }];
const LINE = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }];

describe('the results change of a stair\'s half landing', () => {
  const has = (data: unknown) => modelFeatures({ groups: [[1, { kind: 'physicalMember', data }]] } as unknown as FeatureSnapshot).has('turningStairs');

  it('concerns stairs and ramps drawn with a corner, and no other group', () => {
    expect(has({ kind: 'stair', circulation: spec(TURN) })).toBe(true);
    expect(has({ kind: 'ramp', circulation: spec(TURN) })).toBe(true);
    expect(has({ kind: 'stair', circulation: spec(TURN.slice(0, 2)) })).toBe(false);
    expect(has({ kind: 'stair', circulation: spec(LINE) })).toBe(false);
    expect(has({ kind: 'slab', circulation: spec(TURN) })).toBe(false);
    expect(has({ kind: 'stair' })).toBe(false);
    expect(has(undefined)).toBe(false);
  });

  it('leaves a landing in line with its flights at the run it had, and shortens one that turns', () => {
    const line = layoutCirculation({ ...spec(LINE) });
    expect(line.landings).toHaveLength(1);
    for (const f of line.flights) expect(landingDepth(f, line.landings[0]!)).toBeCloseTo(line.landings[0]!.run, 9);
    const turn = layoutCirculation({ ...spec(TURN) });
    expect(turn.landings).toHaveLength(1);
    for (const f of turn.flights) {
      expect(landingDepth(f, turn.landings[0]!)).toBeGreaterThan(0);
      expect(landingDepth(f, turn.landings[0]!)).toBeLessThan(turn.landings[0]!.run);
    }
  });
});
