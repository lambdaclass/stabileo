import { describe, expect, it } from 'vitest';
import {
  bayMoment, craneCaseCount, craneSelfWeightKn, cranePatterns, craneStations, leastWheelLoadKn, stationPositions, WHEEL_PATCH,
  type CraneInput, type CranePattern, type Runway,
} from '../crane-loads';

const G = 9.81;
const CRANE: CraneInput = { capacityT: 10, wheelLoadKn: 80, trolleyT: 2, wheelBaseM: 3, operation: 'cab' };
const HEAVY = 80 * 1.25;
const LIGHT = 80 - ((10 + 2) * G) / 2;
const LATERAL = 0.2 * (10 + 2) * G;
const E = 0.6;

/** Runway lines, one per (span, side, x), each beam one bay of `bay` m over `frames` frames, nodes numbered per line and frame. */
function runways(lines: Array<{ span: number; side: 'low' | 'high'; x: number }>, bay: number, frames: number, railAboveM = E): Runway[] {
  let id = 1;
  const out: Runway[] = [];
  lines.forEach((l, k) => {
    for (let f = 0; f + 1 < frames; f++) out.push({ elementId: id++, y0: f * bay, y1: (f + 1) * bay, x: l.x, nodeAtY0: 1000 * (k + 1) + f, nodeAtY1: 1000 * (k + 1) + f + 1, span: l.span, side: l.side, railAboveM });
  });
  return out;
}
const oneSpan = (bay: number, frames: number) => runways([{ span: 1, side: 'low', x: 0.5 }, { span: 1, side: 'high', x: 11.5 }], bay, frames);
const twoSpans = (bay: number, frames: number) => runways([{ span: 1, side: 'low', x: 0.5 }, { span: 1, side: 'high', x: 11.5 }, { span: 2, side: 'low', x: 12.5 }, { span: 2, side: 'high', x: 23.5 }], bay, frames);
const nodeY = (rs: Runway[], node: number) => rs.flatMap((r) => [[r.nodeAtY0, r.y0], [r.nodeAtY1, r.y1]] as const).find(([n]) => n === node)![1];
const nodeX = (rs: Runway[], node: number) => rs.find((r) => r.nodeAtY0 === node || r.nodeAtY1 === node)!.x;

/** A pattern's forces and its moment about the origin, as the loads apply them (forces at the beam's axis, z = 0). */
function statics(p: CranePattern, rs: Runway[]) {
  const f = { x: 0, y: 0, z: 0 }, m = { x: 0, y: 0, z: 0 };
  const add = (x: number, y: number, fx: number, fy: number, fz: number) => {
    f.x += fx; f.y += fy; f.z += fz;
    m.x += y * fz; m.y += -x * fz; m.z += x * fy - y * fx;
  };
  for (const d of p.distributed) {
    const r = rs.find((x) => x.elementId === d.elementId)!;
    const len = d.b! - d.a!;
    add(r.x, r.y0 + (d.a! + d.b!) / 2, (d.qX ?? 0) * len, (d.qY ?? 0) * len, d.q * len);
  }
  for (const n of p.nodal) {
    add(nodeX(rs, n.nodeId), nodeY(rs, n.nodeId), n.fx, n.fy, n.fz);
    m.x += n.mx ?? 0; m.y += n.my ?? 0;
  }
  return { f, m };
}

/** The same pattern by hand: each wheel a point where it stands, its horizontal forces at the rail's top, E above the axis. */
function byHand(p: CranePattern, rs: Runway[]) {
  const f = { x: 0, y: 0, z: 0 }, m = { x: 0, y: 0, z: 0 };
  for (const c of p.cranes) {
    for (const side of ['low', 'high'] as const) {
      const x = rs.find((r) => r.span === c.span && r.side === side)!.x;
      const fz = -(side === c.heavy ? HEAVY : LIGHT), fx = (c.lateral * LATERAL) / 4, fy = c.along * 8;
      for (const y of p.wheelsY) {
        f.x += fx; f.y += fy; f.z += fz;
        m.x += y * fz - E * fy; m.y += E * fx - x * fz; m.z += x * fy - y * fx;
      }
    }
  }
  return { f, m };
}

describe('an overhead crane\'s positions', () => {
  it('are every state of each crane, trolley side, lateral sense and braking sense independent, and every group of cranes at each station', () => {
    const rs = twoSpans(5, 5);
    const plan = cranePatterns(CRANE, rs, craneStations([0, 5, 10, 15, 20]));
    expect(plan.refusal).toBeUndefined();
    // Four wheel positions: inwards at each end, and either side of the middle frame.
    expect(plan.coverage).toEqual({ cranes: [1, 2], states: 8, stations: [0, 10, 20], column: 4 * 80, runway: 2 * 16 });
    expect(plan.patterns).toHaveLength(4 * 80 + 2 * 16);
    expect(craneCaseCount(2, stationPositions(5))).toEqual({ column: 320, runway: 32 });
    const column = plan.patterns.filter((p) => p.key === 'column' && p.at === 10 && p.wheelsY[0] === 10);
    const key = (p: CranePattern) => p.cranes.map((c) => `${c.span}${c.heavy}${c.lateral}${c.along}`).join('|');
    expect(new Set(column.map(key)).size).toBe(80);
    expect(column.filter((p) => p.cranes.length === 1)).toHaveLength(16);
    // Two cranes pushing towards each other, and braking in opposite senses, are positions of their own.
    expect(column.some((p) => p.cranes.length === 2 && p.cranes[0]!.lateral === 1 && p.cranes[1]!.lateral === -1)).toBe(true);
    expect(column.some((p) => p.cranes.length === 2 && p.cranes[0]!.along === 1 && p.cranes[1]!.along === -1)).toBe(true);
    // For the runway beam each crane alone, its lateral and braking senses not tied to each other.
    const runway = plan.patterns.filter((p) => p.key === 'runway');
    expect(runway.every((p) => p.cranes.length === 1)).toBe(true);
    expect(new Set(runway.map((p) => `${p.at}${key(p)}`)).size).toBe(32);
    expect(new Set(runway.filter((p) => p.cranes[0]!.lateral === 1).map((p) => p.cranes[0]!.along))).toEqual(new Set([1, -1]));
  });

  it('keep the forces, their moments and where each wheel stands, the horizontal forces at the rail\'s top', () => {
    const rs = twoSpans(5, 5);
    for (const p of cranePatterns(CRANE, rs, craneStations([0, 5, 10, 15, 20])).patterns) {
      const got = statics(p, rs), want = byHand(p, rs);
      for (const k of ['x', 'y', 'z'] as const) {
        expect(got.f[k]).toBeCloseTo(want.f[k], 6);
        expect(got.m[k]).toBeCloseTo(want.m[k], 6);
      }
    }
  });

  it('stand over the runway\'s two ends and its middle frame, a set that is its own mirror image', () => {
    expect(craneStations([0, 5, 10, 15, 20])).toEqual([0, 10, 20]);
    expect(craneStations([0, 5, 10, 15])).toEqual([0, 5, 10, 15]);
    expect(craneStations([0, 6])).toEqual([0, 6]);
    const rs = oneSpan(5, 5);
    const plan = cranePatterns(CRANE, rs, [0, 10, 20]);
    expect(plan.patterns.find((p) => p.key === 'column' && p.at === 0)!.wheelsY).toEqual([0, 3]);
    expect(plan.patterns.find((p) => p.key === 'column' && p.at === 20)!.wheelsY).toEqual([17, 20]);
    // A wheel over a frame, the runway's end included, is a load at its seat node, not a patch moved inwards.
    const end = plan.patterns.find((p) => p.key === 'column' && p.at === 0)!;
    expect(end.nodal.some((n) => n.fz !== 0 && nodeY(rs, n.nodeId) === 0)).toBe(true);
    // 3 m is more than 0.586 of the 5 m bay: one wheel at the middle bay's middle, and the same position mirrored about the runway's middle.
    const runway = plan.patterns.filter((p) => p.key === 'runway');
    expect(new Set(runway.map((p) => p.wheelsY.join(',')))).toEqual(new Set(['12.5,15.5', '4.5,7.5']));
    // The positions over frames are their own mirror image about the runway's middle: wind from −Y may stand for +Y.
    const over = new Set(plan.patterns.filter((p) => p.key === 'column').map((p) => p.wheelsY.join(',')));
    expect(over).toEqual(new Set(['0,3', '10,13', '7,10', '17,20']));
    for (const w of over) { const [a, b] = w.split(',').map(Number); expect(over.has(`${20 - b!},${20 - a!}`)).toBe(true); }
    expect(stationPositions(5)).toBe(4);
    expect(stationPositions(4)).toBe(6);
    expect(stationPositions(2)).toBe(2);
  });

  it('on a single 5 m bay with a 3 m wheel base reach the largest moment the rail allows, and say it is short of the ideal', () => {
    const rs = oneSpan(5, 2);
    const plan = cranePatterns(CRANE, rs, craneStations([0, 5]));
    expect(plan.refusal).toBeUndefined();
    const runway = plan.patterns.filter((p) => p.key === 'runway');
    expect(runway.length).toBeGreaterThan(0);
    // A load at the middle would give PL/4 = 1,25 P, with the other wheel past a rail that ends there.
    expect(plan.runwayReach!.ideal).toBeCloseTo(1.25, 9);
    expect(plan.runwayReach!.reached).toBeCloseTo(1.225, 3);
    for (const p of runway) {
      expect(p.wheelsY[0]).toBeGreaterThanOrEqual(0);
      expect(p.wheelsY[1]).toBeLessThanOrEqual(5);
      expect(p.wheelsY[1]! - p.wheelsY[0]!).toBeCloseTo(3, 9);
      expect(statics(p, rs).f.z).toBeCloseTo(-2 * HEAVY - 2 * LIGHT, 6);
    }
    expect(bayMoment(1.75, 3, 0, 5)).toBeCloseTo(1.225, 9);
    // A crane whose wheel base is longer than the whole runway does not fit: refused, not placed.
    expect(cranePatterns({ ...CRANE, wheelBaseM: 6 }, rs, [0, 5]).refusal?.key).toBe('ai.crane.refused.runway');
  });

  it('reach the ideal position where the rail lets them, astride the middle or with one wheel at it', () => {
    const rs = oneSpan(6, 4);
    expect(cranePatterns({ ...CRANE, wheelBaseM: 2 }, rs, [0, 6, 12, 18]).runwayReach).toBeUndefined();
    expect(cranePatterns({ ...CRANE, wheelBaseM: 2 }, rs, [0, 6, 12, 18]).patterns.find((p) => p.key === 'runway')!.wheelsY).toEqual([8.5, 10.5]);
    expect(cranePatterns({ ...CRANE, wheelBaseM: 4.5 }, rs, [0, 6, 12, 18]).patterns.find((p) => p.key === 'runway')!.wheelsY[0]).toBeCloseTo(9, 9);
  });

  it('carry the trolley at one rail: that rail\'s wheels the largest loads with impact, the other\'s the least', () => {
    const rs = oneSpan(5, 4);
    for (const p of cranePatterns(CRANE, rs, [0, 5, 10, 15]).patterns) {
      const onLine = (x: number) => statics({ ...p, distributed: p.distributed.filter((d) => rs.find((r) => r.elementId === d.elementId)!.x === x), nodal: p.nodal.filter((n) => nodeX(rs, n.nodeId) === x) }, rs).f.z;
      const heavy = p.cranes[0]!.heavy;
      expect(onLine(heavy === 'low' ? 0.5 : 11.5)).toBeCloseTo(-2 * HEAVY, 6);
      expect(onLine(heavy === 'low' ? 11.5 : 0.5)).toBeCloseTo(-2 * LIGHT, 6);
    }
  });

  it('keep each span\'s number when a span between has no crane: cranes in spans 1 and 3 of three', () => {
    const rs = runways([{ span: 1, side: 'low', x: 0.5 }, { span: 1, side: 'high', x: 11.5 }, { span: 3, side: 'low', x: 24.5 }, { span: 3, side: 'high', x: 35.5 }], 5, 3);
    const plan = cranePatterns(CRANE, rs, [0, 5, 10]);
    expect(plan.coverage?.cranes).toEqual([1, 3]);
    const alone3 = plan.patterns.find((p) => p.key === 'column' && p.cranes.length === 1 && p.cranes[0]!.span === 3)!;
    const xs = new Set([...alone3.distributed.map((d) => rs.find((r) => r.elementId === d.elementId)!.x), ...alone3.nodal.map((n) => nodeX(rs, n.nodeId))]);
    expect(xs).toEqual(new Set([24.5, 35.5]));
    expect(cranePatterns(CRANE, rs, [0, 5, 10], [3]).coverage?.cranes).toEqual([3]);
    expect(cranePatterns(CRANE, rs, [0, 5, 10], [2]).refusal).toMatchObject({ key: 'ai.crane.refused.spans', params: { spans: '2', served: '1, 3' } });
  });

  it('refuse a span with one runway line, and a wheel base no longer than a wheel\'s patch', () => {
    const rs = runways([{ span: 1, side: 'low', x: 0.5 }, { span: 1, side: 'high', x: 11.5 }, { span: 2, side: 'low', x: 12.5 }], 5, 3);
    expect(cranePatterns(CRANE, rs, [0, 5, 10]).refusal).toMatchObject({ key: 'ai.crane.refused.lines', params: { spans: '2' } });
    expect(cranePatterns({ ...CRANE, wheelBaseM: WHEEL_PATCH }, oneSpan(5, 3), [0, 5, 10]).refusal?.key).toBe('ai.crane.refused.wheelBase');
  });

  it('take the maker\'s least wheel load when given and estimate it otherwise, and the crane\'s own weight from the wheel loads', () => {
    expect(leastWheelLoadKn({ ...CRANE, leastWheelLoadKn: 25 })).toBe(25);
    expect(leastWheelLoadKn(CRANE)).toBeCloseTo(LIGHT, 9);
    expect(craneSelfWeightKn({ ...CRANE, leastWheelLoadKn: 25 })).toEqual({ kn: 2 * (80 + 25) - 10 * G, estimated: false });
    expect(craneSelfWeightKn(CRANE).estimated).toBe(true);
    // An unknown trolley is not a weightless one for the draft: the plan says its 20 % is missing from the lateral force.
    const rs = oneSpan(5, 3);
    const lateral = (c: CraneInput) => Math.abs(statics(cranePatterns(c, rs, [0, 5, 10]).patterns[0]!, rs).f.x);
    expect(lateral({ ...CRANE, trolleyT: undefined })).toBeCloseTo(0.2 * 10 * G, 6);
    expect(lateral(CRANE)).toBeCloseTo(LATERAL, 6);
  });
});
