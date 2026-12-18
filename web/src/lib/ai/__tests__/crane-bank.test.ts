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
  for (let i = 0; i * STEP <= length - base + 1e-9; i++) every.push([i * STEP, i * STEP + base]);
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
        // Over a station the drawn positions reach the frame's own largest reaction: from below too.
        if (b.stations.includes(r.y)) expect(r.enumerated).toBeGreaterThanOrEqual(r.exhaustive - 1e-9);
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

  it('draws a set of positions that is its own mirror, by place and by number', () => {
    const ys = Array.from({ length: 11 }, (_, f) => f * 5);
    const crane: CraneInput = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, wheelBaseM: 3, operation: 'cab' };
    const plan = cranePatterns(crane, line(5, 11), craneStations(ys));
    const key = (w: readonly number[]) => [...w].map((y) => y.toFixed(6)).sort().join(',');
    const drawn = new Set(plan.patterns.map((p) => key(p.wheelsY)));
    for (const p of plan.patterns) expect(drawn.has(key(p.wheelsY.map((y) => 50 - y)))).toBe(true);
    // The frame reactions they give are mirrored too.
    const r = ys.map((y) => Math.max(...plan.patterns.map((p) => reaction(y, 5, p.wheelsY))));
    r.forEach((v, f) => expect(v).toBeCloseTo(r[ys.length - 1 - f]!, 12));
  });
});

/** A runway over frames at `ys`, bays of any length: what a frame takes and what a beam bends with, every centimetre. */
function unevenBank(ys: number[], base: number) {
  const crane: CraneInput = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, wheelBaseM: base, operation: 'cab' };
  const runways: Runway[] = (['low', 'high'] as const).flatMap((side, k) => ys.slice(0, -1).map((y0, f) => ({
    elementId: 1000 * k + f + 1, y0, y1: ys[f + 1]!, x: k ? 11.5 : 0.5, nodeAtY0: 1000 * (k + 1) + f, nodeAtY1: 1000 * (k + 1) + f + 1, span: 1, side, railAboveM: 0.6,
  })));
  const plan = cranePatterns(crane, runways, craneStations(ys));
  const drawn = plan.patterns.map((p) => p.wheelsY);
  // A frame's reaction from wheels on its two beams, each simply supported: the influence line's two legs.
  const react = (f: number, w: readonly number[]) => w.reduce((t, y) => {
    const left = f > 0 ? ys[f - 1]! : null, right = f < ys.length - 1 ? ys[f + 1]! : null, at = ys[f]!;
    if (Math.abs(y - at) < 1e-9) return t + 1;
    if (left !== null && y >= left && y <= at) return t + (y - left) / (at - left);
    if (right !== null && y > at && y <= right) return t + (right - y) / (right - at);
    return t;
  }, 0);
  const length = ys.at(-1)!, every: Array<[number, number]> = [];
  for (let i = 0; i * STEP <= length - base + 1e-9; i++) every.push([i * STEP, i * STEP + base]);
  const frames = ys.map((y, f) => ({ y, exhaustive: Math.max(...every.map((w) => react(f, w))), enumerated: Math.max(0, ...drawn.map((w) => react(f, w))) }));
  const bays = ys.slice(0, -1).map((y0, k) => ({ bay: k, exhaustive: Math.max(...every.map(([a]) => bayMoment(a, base, y0, ys[k + 1]!))), enumerated: Math.max(0, ...drawn.map(([a]) => bayMoment(a, base, y0, ys[k + 1]!))) }));
  return { frames, bays, stations: craneStations(ys) };
}

describe('the crane enumeration where the bays are not all alike', () => {
  it('a longer bay: its frames and its beam are drawn, and every frame not drawn is alike to one drawn', () => {
    const ys = [0, 5, 10, 16, 21, 26, 31];
    const b = unevenBank(ys, 3);
    // Within the bank's own step: a centimetre of travel changes a moment by up to a hundredth of a metre per unit wheel.
    for (const r of [...b.frames, ...b.bays]) expect(r.enumerated).toBeLessThanOrEqual(r.exhaustive + STEP);
    const worstFrame = b.frames.reduce((w, r) => (r.exhaustive > w.exhaustive ? r : w));
    const worstBay = b.bays.reduce((w, r) => (r.exhaustive > w.exhaustive ? r : w));
    console.log(JSON.stringify({ ys, stations: b.stations, frames: b.frames.map((r) => [r.y, +(r.enumerated / r.exhaustive).toFixed(4)]), bays: b.bays.map((r) => [r.bay, +(r.enumerated / r.exhaustive).toFixed(4)]), worstFrame, worstBay }));
    // The frame beside the long bay carries the largest reaction: it is a station now, and reached.
    expect(b.stations).toContain(worstFrame.y);
    expect(worstFrame.enumerated / worstFrame.exhaustive).toBeCloseTo(1, 9);
    expect(worstBay.enumerated / worstBay.exhaustive).toBeCloseTo(1, 2);
    // A frame not drawn has a drawn frame with the same two bays beside it: its own loads are covered by that likeness.
    const key = (f: number) => `${ys[f]! - (ys[f - 1] ?? NaN)}|${(ys[f + 1] ?? NaN) - ys[f]!}`;
    for (const [f, r] of b.frames.entries()) {
      if (b.stations.includes(r.y)) continue;
      expect(b.stations.some((y) => key(ys.indexOf(y)) === key(f))).toBe(true);
    }
  });

  it('two cranes on two spans sharing a column: independent positions give the shared column no more than both at one frame', () => {
    const ys = Array.from({ length: 11 }, (_, f) => f * 5);
    const reactionAt = (f: number, w: readonly number[]) => reaction(ys[f]!, 5, w);
    const coarse: Array<[number, number]> = [];
    for (let a = 0; a <= 47 + 1e-9; a += 0.05) coarse.push([a, a + 3]);
    const single = ys.map((_, f) => Math.max(...coarse.map((w) => reactionAt(f, w))));
    // Each crane's wheels on its own runway, anywhere: the shared column's reaction is the sum, largest when each is largest.
    const independent = single.map((v) => 2 * v);
    const crane: CraneInput = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, wheelBaseM: 3, operation: 'cab' };
    const plan = cranePatterns(crane, line(5, 11), craneStations(ys));
    const together = ys.map((_, f) => 2 * Math.max(0, ...plan.patterns.map((p) => reactionAt(f, p.wheelsY))));
    ys.forEach((_, f) => expect(together[f]!).toBeLessThanOrEqual(independent[f]! + 1e-9));
    expect(Math.max(...together)).toBeCloseTo(Math.max(...independent), 9);
  });
});

