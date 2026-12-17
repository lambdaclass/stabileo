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
    // One span: over a column, trolley at either rail × four combinations of senses; for the runway, each rail heavy × two senses.
    expect(ps.filter((p) => p.key === 'column')).toHaveLength(8);
    expect(ps.filter((p) => p.key === 'runway')).toHaveLength(4);
    for (const p of ps) {
      const w = wheels(p, rs);
      const heavy = p.trolleys[0]!.heavy;
      const low = sum(w.filter((x) => x.r.x === 0).map((x) => x.fz)), high = sum(w.filter((x) => x.r.x === 12).map((x) => x.fz));
      expect(heavy === 'low' ? low : high).toBeCloseTo(-2 * HEAVY, 6);
      expect(heavy === 'low' ? high : low).toBeCloseTo(-2 * LIGHT, 6);
    }
  });

  it('push sideways 20 % of the lifted load and trolley and brake along the runway 10 % of the largest wheels, in independent senses', () => {
    const rs = runways([0, 12], 5, 4);
    const ps = cranePatterns(CRANE, rs, 5).patterns;
    for (const heavy of ['low', 'high'] as const) {
      const signs = ps.filter((p) => p.key === 'column' && p.trolleys[0]!.heavy === heavy).map((p) => `${p.sense}${p.along}`).sort();
      expect(signs).toEqual(['-1-1', '-11', '1-1', '11']);
    }
    for (const p of ps) {
      const w = wheels(p, rs);
      expect(sum(w.map((x) => x.fx))).toBeCloseTo(p.sense * 0.2 * 12 * 9.81, 6);
      expect(sum(w.map((x) => x.fy))).toBeCloseTo(p.along * 4 * 0.1 * 80, 6);
      for (const wy of p.wheelsY) for (const x of [0, 12]) {
        const at = w.filter((e) => e.r.x === x && Math.abs(e.y - wy) <= WHEEL_PATCH);
        expect(sum(at.map((e) => e.fx))).toBeCloseTo((p.sense * 0.2 * 12 * 9.81) / 4, 6);
        expect(sum(at.map((e) => e.fy))).toBeCloseTo(p.along * 0.1 * 80, 6);
      }
      // The vertical loads' centroid is the wheels'; the moment about the vertical axis is the forces' where the wheels are.
      const zy = sum(w.map((x) => x.fz * x.y)) / sum(w.map((x) => x.fz));
      expect(zy).toBeCloseTo((p.wheelsY[0] + p.wheelsY[1]) / 2, 9);
      const mz = sum(w.map((x) => x.r.x * x.fy - x.y * x.fx));
      const expected = 12 * p.along * 2 * 0.1 * 80 - ((p.wheelsY[0] + p.wheelsY[1]) / 2) * p.sense * 0.2 * 12 * 9.81;
      expect(mz).toBeCloseTo(expected, 6);
      const mxz = sum(w.map((x) => x.r.x * x.fz));
      const heavyX = p.trolleys[0]!.heavy === 'low' ? 0 : 12, lightX = 12 - heavyX;
      expect(mxz).toBeCloseTo(-(heavyX * 2 * HEAVY + lightX * 2 * LIGHT), 6);
    }
  });

  it('on two spans gives each span its own crane, with every combination of trolley sides and each crane alone', () => {
    const rs = runways([0.5, 29.5, 30.5, 59.5], 5, 4);
    const ps = cranePatterns(CRANE, rs, 5).patterns;
    const column = ps.filter((p) => p.key === 'column');
    // Four sets of both cranes and two sides of each crane alone, each in four combinations of senses.
    expect(column).toHaveLength((4 + 4) * 4);
    const rails = (p: CranePattern) => { const w = wheels(p, rs); return (xs: number[]) => sum(w.filter((x) => xs.includes(x.r.x)).map((x) => -x.fz)); };
    const set = (p: CranePattern) => p.trolleys.map((t) => `${t.span}${t.heavy}`).join(' ');
    const center = column.find((p) => set(p) === '1high 2low')!;
    const ends = column.find((p) => set(p) === '1low 2high')!;
    // Both trolleys towards the central column: its two rails take the largest wheels of both cranes.
    expect(rails(center)([29.5, 30.5])).toBeCloseTo(4 * HEAVY, 6);
    expect(rails(center)([0.5, 59.5])).toBeCloseTo(4 * LIGHT, 6);
    expect(rails(ends)([29.5, 30.5])).toBeCloseTo(4 * LIGHT, 6);
    const alone = column.filter((p) => p.trolleys.length === 1);
    expect(alone).toHaveLength(16);
    for (const p of alone) expect(rails(p)(p.trolleys[0]!.span === 1 ? [30.5, 59.5] : [0.5, 29.5])).toBe(0);
    for (const p of column.filter((x) => x.trolleys.length === 2)) expect(sum(wheels(p, rs).map((x) => x.fz))).toBeCloseTo(-2 * (2 * HEAVY + 2 * LIGHT), 6);
    const runway = ps.filter((p) => p.key === 'runway');
    expect(runway).toHaveLength(4);
    expect(new Set(runway.map(set))).toEqual(new Set(['1low 2low', '1high 2high']));
  });

  it('loads only the spans said to have a crane, and refuses spans the shed does not have or lines that do not pair', () => {
    const rs = runways([0.5, 29.5, 30.5, 59.5], 5, 4);
    const ps = cranePatterns(CRANE, rs, 5, [2]).patterns;
    expect(ps.length).toBe(8 + 4);
    expect(ps.every((p) => p.trolleys.every((t) => t.span === 2))).toBe(true);
    expect(cranePatterns(CRANE, rs, 5, [3]).refusal?.key).toBe('ai.crane.refused.spans');
    expect(cranePatterns(CRANE, runways([0, 12, 24], 5, 4), 5).refusal?.key).toBe('ai.crane.refused.lines');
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
