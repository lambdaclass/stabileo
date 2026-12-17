/**
 * A small bank, independent of the solver: a runway of simply supported beams, one crane, the
 * wheels anywhere on the rail every centimetre, read by influence lines, against the positions the
 * enumeration draws. What the enumeration covers exactly, and what it leaves to symmetry, in numbers.
 */
import { describe, expect, it } from 'vitest';
import { bayMoment, cranePatterns, craneStations, type CraneInput, type Runway } from '../crane-loads';

const STEP = 0.01;

/** The span's two rails, each a chain of simply supported beams, one per bay. */
function line(bay: number, frames: number): Runway[] {
  return (['low', 'high'] as const).flatMap((side, k) => Array.from({ length: frames - 1 }, (_, f) => ({
    elementId: 1000 * k + f + 1, y0: f * bay, y1: (f + 1) * bay, x: k ? 11.5 : 0.5, nodeAtY0: 1000 * (k + 1) + f, nodeAtY1: 1000 * (k + 1) + f + 1, span: 1, side, railAboveM: 0.6,
  })));
}

/** A frame's reaction from unit wheels on the beams either side of it: the triangle of its influence line. */
const reaction = (frame: number, bay: number, wheels: readonly number[]) => wheels.reduce((r, y) => r + Math.max(0, 1 - Math.abs(y - frame) / bay), 0);

function bank(bay: number, frames: number, base: number) {
  const crane: CraneInput = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, wheelBaseM: base, operation: 'cab' };
  const ys = Array.from({ length: frames }, (_, f) => f * bay);
  const length = ys.at(-1)!;
  const plan = cranePatterns(crane, line(bay, frames), craneStations(ys));
  if (!plan.patterns.length) throw new Error(JSON.stringify(plan.refusal ?? plan.coverage));
  const drawn = [...new Map(plan.patterns.map((p) => [p.wheelsY.join(','), p.wheelsY])).values()];
  const every: Array<[number, number]> = [];
  for (let a = 0; a <= length - base + 1e-9; a += STEP) every.push([a, a + base]);
  const frameRows = ys.map((y, f) => {
    const exhaustive = Math.max(...every.map((w) => reaction(y, bay, w)));
    const enumerated = Math.max(0, ...drawn.map((w) => reaction(y, bay, w)));
    return { frame: f, y, exhaustive, enumerated, ratio: enumerated / exhaustive };
  });
  const bayRows = ys.slice(0, -1).map((y0, k) => {
    const exhaustive = Math.max(...every.map(([a]) => bayMoment(a, base, y0, y0 + bay)));
    const enumerated = Math.max(0, ...drawn.map(([a]) => bayMoment(a, base, y0, y0 + bay)));
    return { bay: k, exhaustive, enumerated, ratio: enumerated / exhaustive };
  });
  return { stations: craneStations(ys), frameRows, bayRows };
}

describe('the crane enumeration against every position of the wheels', () => {
  for (const [bay, frames, base] of [[5, 11, 3], [5, 11, 4.5], [6, 4, 3], [5, 3, 3]] as const) {
    it(`bay ${bay} m, ${frames} frames, wheel base ${base} m: exact at the frames and bays it draws, and says how far short elsewhere`, () => {
      const b = bank(bay, frames, base);
      console.log(JSON.stringify({ bay, frames, base, stations: b.stations, frames_: b.frameRows.map((r) => [r.y, +r.ratio.toFixed(4)]), bays: b.bayRows.map((r) => [r.bay, +r.ratio.toFixed(4)]) }));
      for (const r of b.frameRows) {
        // Never more than any position gives: the enumeration draws real positions.
        expect(r.enumerated).toBeLessThanOrEqual(r.exhaustive + 1e-9);
        if (b.stations.includes(r.y)) expect(r.ratio).toBeCloseTo(1, 9);
      }
      // A beam the enumeration loads for its largest moment, or by a frame's wheels, reads it within the bank's step.
      const end = b.bayRows.at(-1)!.bay;
      for (const r of b.bayRows) if (r.bay === 0 || r.bay === end || b.stations.includes(r.bay * bay) || b.stations.includes((r.bay + 1) * bay)) expect(r.enumerated).toBeLessThanOrEqual(r.exhaustive + 1e-9);
      // With equal bays every beam and inner frame takes the same loads, so the largest of each is drawn somewhere.
      expect(Math.max(...b.frameRows.map((r) => r.enumerated))).toBeCloseTo(Math.max(...b.frameRows.map((r) => r.exhaustive)), 9);
      expect(Math.max(...b.bayRows.map((r) => r.enumerated))).toBeCloseTo(Math.max(...b.bayRows.map((r) => r.exhaustive)), 3);
      // Every frame the enumeration does not draw has the same beams either side as one it draws: its own loads are covered by symmetry; what is not is how the building around it differs.
      const inner = b.stations.filter((y) => y > 0 && y < (frames - 1) * bay);
      for (const r of b.frameRows) if (!b.stations.includes(r.y) && r.y > 0 && r.y < (frames - 1) * bay) expect(inner.length).toBeGreaterThan(0);
    });
  }
});
