import { describe, expect, it } from 'vitest';
import { cranePatterns, leastWheelLoadKn, WHEEL_PATCH, type CraneInput, type CranePattern, type Runway } from '../crane-loads';

const CRANE: CraneInput = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, wheelBaseM: 3, operation: 'cab' };
const HEAVY = 80 * 1.25;
const LIGHT = 80 - ((10 + 2) * 9.81) / 2;

/** Runway lines at the x given, each beam one bay of `bay` m over `frames` frames. */
function runways(xs: number[], bay: number, frames: number): Runway[] {
  let id = 1, node = 1;
  const out: Runway[] = [];
  for (const x of xs) for (let f = 0; f + 1 < frames; f++) out.push({ elementId: id++, y0: f * bay, y1: (f + 1) * bay, x, nodeAtY0: node++, nodeAtY1: node++ });
  return out;
}

/** Each wheel of a pattern: its beam, its position along Y and its loads. */
function wheels(p: CranePattern, rs: Runway[]) {
  return p.distributed.map((d) => {
    const r = rs.find((x) => x.elementId === d.elementId)!;
    const len = d.b! - d.a!;
    return { r, y: r.y0 + (d.a! + d.b!) / 2, fz: d.q * len, fx: (d.qX ?? 0) * len, fy: (d.qY ?? 0) * len };
  });
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('an overhead crane\'s wheels', () => {
  it('on a 4 m bay with a 3 m wheel base load the whole crane: the wheel the bay does not hold goes on the next beam', () => {
    const rs = runways([0, 12], 4, 5);
    const plan = cranePatterns(CRANE, rs, 4);
    expect(plan.refusal).toBeUndefined();
    const runway = plan.patterns.filter((p) => p.key === 'runway');
    expect(runway).toHaveLength(4);
    for (const p of runway) {
      const w = wheels(p, rs);
      expect(w).toHaveLength(4);
      expect(sum(w.map((x) => x.fz))).toBeCloseTo(-2 * HEAVY - 2 * LIGHT, 6);
      // 3 m is more than 0.586 of 4 m: one wheel at the bay's middle, the other 3 m on, on the next beam.
      expect(p.wheelsY).toEqual([6, 9]);
      expect(new Set(w.map((x) => x.r.y0))).toEqual(new Set([4, 8]));
    }
  });

  it('astride the middle when the wheel base is short against the bay, one at the middle otherwise', () => {
    const rs = runways([0, 12], 6, 4);
    expect(cranePatterns({ ...CRANE, wheelBaseM: 2 }, rs, 6).patterns.find((p) => p.key === 'runway')!.wheelsY).toEqual([6 + 3 - 0.5, 6 + 3 + 1.5]);
    expect(cranePatterns({ ...CRANE, wheelBaseM: 4.5 }, rs, 6).patterns.find((p) => p.key === 'runway')!.wheelsY).toEqual([9, 13.5]);
  });

  it('over a column puts one wheel on the frame and the other a wheel base away, back towards the runway when the end is near', () => {
    const rs = runways([0, 12], 5, 4);
    expect(cranePatterns(CRANE, rs, 5).patterns.find((p) => p.key === 'column')!.wheelsY).toEqual([5, 8]);
    expect(cranePatterns(CRANE, rs, 15).patterns.find((p) => p.key === 'column')!.wheelsY).toEqual([12, 15]);
    // A wheel over a frame is shared by the two beams that meet there, half on each; at the runway's end it stays on the last one.
    const mid = wheels(cranePatterns(CRANE, rs, 5).patterns.find((p) => p.key === 'column')!, rs).filter((x) => x.r.x === 0 && Math.abs(x.y - 5) <= WHEEL_PATCH);
    expect(mid.map((x) => x.r.y0).sort()).toEqual([0, 5]);
    expect(mid[0]!.fz).toBeCloseTo(mid[1]!.fz, 9);
    const end = wheels(cranePatterns(CRANE, rs, 15).patterns.find((p) => p.key === 'column')!, rs);
    expect(end.every((x) => x.y >= x.r.y0 && x.y <= x.r.y1)).toBe(true);
  });

  it('carry the trolley at one rail: that rail\'s wheels the largest loads with impact, the other\'s the least, in either order', () => {
    const rs = runways([0, 12], 5, 4);
    const ps = cranePatterns(CRANE, rs, 5).patterns;
    expect(ps).toHaveLength(8);
    for (const p of ps) {
      const w = wheels(p, rs);
      const low = sum(w.filter((x) => x.r.x === 0).map((x) => x.fz)), high = sum(w.filter((x) => x.r.x === 12).map((x) => x.fz));
      expect(p.heavy === 'low' ? low : high).toBeCloseTo(-2 * HEAVY, 6);
      expect(p.heavy === 'low' ? high : low).toBeCloseTo(-2 * LIGHT, 6);
    }
    expect(new Set(ps.map((p) => `${p.key} ${p.heavy} ${p.sense}`)).size).toBe(8);
  });

  it('push sideways 20 % of the lifted load and trolley and along the runway 10 % of the largest wheel loads, both in either sense', () => {
    const rs = runways([0, 12], 5, 4);
    for (const p of cranePatterns(CRANE, rs, 5).patterns) {
      const w = wheels(p, rs);
      expect(sum(w.map((x) => x.fx))).toBeCloseTo(p.sense * 0.2 * 12 * 9.81, 6);
      expect(sum(w.map((x) => x.fy))).toBeCloseTo(p.sense * 4 * 0.1 * 80, 6);
      for (const wy of p.wheelsY) for (const x of [0, 12]) {
        const at = w.filter((e) => e.r.x === x && Math.abs(e.y - wy) <= WHEEL_PATCH);
        expect(sum(at.map((e) => e.fx))).toBeCloseTo((p.sense * 0.2 * 12 * 9.81) / 4, 6);
        expect(sum(at.map((e) => e.fy))).toBeCloseTo(p.sense * 0.1 * 80, 6);
      }
      // The vertical loads' centroid is the wheels': the moment about the frame is the crane's.
      const zy = sum(w.map((x) => x.fz * x.y)) / sum(w.map((x) => x.fz));
      expect(zy).toBeCloseTo((p.wheelsY[0] + p.wheelsY[1]) / 2, 9);
    }
  });

  it('on two spans gives each span its own crane, the trolley at the same side of each', () => {
    const rs = runways([0.5, 29.5, 30.5, 59.5], 5, 4);
    const ps = cranePatterns(CRANE, rs, 5).patterns;
    for (const p of ps) {
      const w = wheels(p, rs);
      expect(sum(w.map((x) => x.fz))).toBeCloseTo(-2 * (2 * HEAVY + 2 * LIGHT), 6);
      const heavyLines = new Set(w.filter((x) => Math.abs(x.fz + HEAVY) < 1e-6).map((x) => x.r.x));
      expect([...heavyLines].sort((a, b) => a - b)).toEqual(p.heavy === 'low' ? [0.5, 30.5] : [29.5, 59.5]);
    }
  });

  it('take the manufacturer\'s least wheel load when given, and estimate it otherwise', () => {
    expect(leastWheelLoadKn(CRANE)).toBeCloseTo(LIGHT, 9);
    expect(leastWheelLoadKn({ ...CRANE, leastWheelLoadKn: 30 })).toBe(30);
    const rs = runways([0, 12], 5, 4);
    const p = cranePatterns({ ...CRANE, leastWheelLoadKn: 30 }, rs, 5).patterns[0]!;
    expect(sum(wheels(p, rs).map((x) => x.fz))).toBeCloseTo(-2 * HEAVY - 2 * 30, 6);
  });

  it('refuse, saying why, a wheel base the runway cannot carry or one no longer than a wheel\'s patch', () => {
    const short = cranePatterns({ ...CRANE, wheelBaseM: 12 }, runways([0, 12], 5, 2), 0);
    expect(short.patterns).toEqual([]);
    expect(short.refusal).toEqual({ key: 'ai.crane.refused.runway', params: { base: 12, length: 5 } });
    const tiny = cranePatterns({ ...CRANE, wheelBaseM: WHEEL_PATCH / 2 }, runways([0, 12], 5, 4), 5);
    expect(tiny.patterns).toEqual([]);
    expect(tiny.refusal?.key).toBe('ai.crane.refused.wheelBase');
  });
});
