import { expect, it } from 'vitest';
import { computeElementDiagram } from '../diagrams';
import { curveExtrema, distributedActionTerms, diagramLineValue, memberDiagram } from '../member-diagram';
import { computeDiagram3D, criticalDiagramStations3D, type Diagram3DKind } from '../diagrams-3d';
import type { ElementForces3D } from '../types-3d';

it('covers the dense independent maxima of variable partial loads, forces and couples', () => {
  let seed = 291557;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const length = 20;
  const gaussOffset = 1 / Math.sqrt(3);
  for (let layout = 0; layout < 10; layout++) {
    const a = 1 + random(), b = a + 0.03 + 0.09 * random();
    const distributed = [
      { a, b, qI: 2 + 4 * random(), qJ: -2 - 4 * random() },
      { a: (a + b) / 2, b: b + 0.1 * random(), qI: -random(), qJ: random() },
    ];
    const point = 2.7 + random(), gap = 0.002 + 0.02 * random(), p = random() - 0.5, couple = random() - 0.5;
    const actions = [{ a: point, p, my: couple }, { a: point + gap, p: -p, my: -couple }];
    const contribution = (x: number, right: boolean) => {
      let v = 0, m = 0, my = 0;
      for (const d of distributed) {
        const end = Math.min(d.b, x);
        if (end <= d.a) continue;
        const half = (end - d.a) / 2;
        for (const direction of [-1, 1]) {
          const position = d.a + half * (1 + direction * gaussOffset);
          const force = half * (d.qI + (d.qJ - d.qI) * (position - d.a) / (d.b - d.a));
          v += force;
          m += force * (x - position);
        }
      }
      for (const action of actions) {
        if (action.a > x || (action.a === x && !right)) continue;
        v += action.p;
        m += action.p * (x - action.a);
        my += action.my;
      }
      return { v, m, my };
    };
    const end = contribution(length, false);
    const vStart = -end.v;
    const mStart = vStart * length + end.m - end.my;
    const spaceMomentStart = -(vStart * length + end.m);
    const planar = { length, qI: 0, qJ: 0, vStart, vEnd: 0, mStart, mEnd: 0, nStart: 0, nEnd: 0,
      distributedLoads: distributed, pointLoads: actions };
    const spatial: ElementForces3D = {
      elementId: 1, length, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: vStart, vzEnd: 0,
      mxStart: 0, mxEnd: 0, myStart: spaceMomentStart, myEnd: 0, mzStart: 0, mzEnd: 0,
      qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: distributed,
      pointLoadsY: [], pointLoadsZ: actions, releaseMyStart: false, releaseMyEnd: false,
      releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
    };
    const cuts = [0, length, ...distributed.flatMap(d => [d.a, d.b]), ...actions.map(p => p.a)].sort((a, b) => a - b);
    const exact = { shear: 0, moment: 0, spaceMoment: 0 };
    const scan = (x: number, side: boolean) => {
      const { v, m, my } = contribution(x, side);
      exact.shear = Math.max(exact.shear, Math.abs(vStart + v));
      exact.moment = Math.max(exact.moment, Math.abs(mStart - vStart * x - m + my));
      exact.spaceMoment = Math.max(exact.spaceMoment, Math.abs(spaceMomentStart + vStart * x + m));
    };
    cuts.forEach(x => { scan(x, false); scan(x, true); });
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1]!, hi = cuts[i]!;
      for (let k = 1; k < 2048; k++) scan(lo + (hi - lo) * k / 2048, false);
    }
    for (const [kind, want] of [['shear', exact.shear], ['moment', exact.moment]] as const) {
      const diagram = computeElementDiagram(kind, planar, 0, 0, length, 0);
      expect.soft(Math.abs(diagram.maxAbsValue) + 1e-12, `planar ${kind}, layout ${layout}`).toBeGreaterThanOrEqual(want);
      expect.soft(Math.abs(diagram.maxAbsValue), `planar ${kind}, layout ${layout}`).toBeCloseTo(want, 5);
    }
    const expected: [Diagram3DKind, number][] = [['shearZ', exact.shear], ['momentY', exact.spaceMoment]];
    for (const [kind, want] of expected) {
      const diagram = computeDiagram3D(spatial, kind);
      expect.soft(Math.abs(diagram.maxAbsValue) + 1e-12, `spatial ${kind}, layout ${layout}`).toBeGreaterThanOrEqual(want);
      expect.soft(Math.abs(diagram.maxAbsValue), `spatial ${kind}, layout ${layout}`).toBeCloseTo(want, 5);
    }
  }
});

it('#2250 refuses an interior shear peak when the enclosing normalized cuts are adjacent', () => {
  const length = 3, a = 1.75;
  const diagram = (steps: number) => {
    const b = a + steps * Number.EPSILON;
    const qI = 2 ** 52, qJ = -qI;
    return computeElementDiagram('shear', {
      length, qI: 0, qJ: 0, nStart: 0, nEnd: 0, vStart: 0, vEnd: 0, mStart: 0, mEnd: 0,
      distributedLoads: [{ a, b, qI, qJ }],
    }, 0, 0, length, 0);
  };
  expect(() => diagram(2)).toThrow(/extrema/i);
  expect(diagram(4).maxValue).toBe(1);
});

it('known wrong result: #2250 preserves an interval-local shear peak in both dimensions and refuses an inexact tuple', () => {
  const length = 3, a = 1.75, b = a + 6 * Number.EPSILON;
  const qI = 2 ** 52, qJ = -0.75 * qI;
  const distributedLoads = [{ a, b, qI, qJ }];
  const planar = { length, qI: 0, qJ: 0, nStart: 0, nEnd: 0, vStart: 0, vEnd: (b - a) * (qI + qJ) / 2,
    mStart: 0, mEnd: 0, distributedLoads };
  const spatial: ElementForces3D = {
    elementId: 1, length, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: planar.vStart, vzEnd: planar.vEnd,
    mxStart: 0, mxEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0,
    qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: distributedLoads,
    pointLoadsY: [], pointLoadsZ: [], releaseMyStart: false, releaseMyEnd: false,
    releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  };
  const want = (b - a) * qI * (qI / (qI - qJ)) / 2;
  expect.soft(want).toBe(12 / 7);
  expect.soft(computeElementDiagram('shear', planar, 0, 0, length, 0).maxValue).toBeCloseTo(want, 14);
  expect.soft(computeDiagram3D(spatial, 'shearZ').maxValue).toBeCloseTo(want, 14);
  expect.soft(() => criticalDiagramStations3D(spatial)).toThrow(/extrema/i);
  expect(criticalDiagramStations3D({
    ...spatial, distributedLoadsZ: [{ a: 0, b: length, qI: 1, qJ: -1 }],
  })).toContainEqual({ t: 0.5 });
});

it('keeps interior extrema and detached evaluators when full-span loads share both cuts', () => {
  const curve = memberDiagram(4, -2, 0, [{ a: 0, b: 4, qI: -3, qJ: 1 }, { a: 0, b: 4, qI: 1, qJ: 1 }], []);
  const { value, polynomial } = curve;
  expect([...curve.cutDistances]).toEqual([[0, 0], [1, 4]]);
  expect(polynomial(0, 1)).toEqual([-2, -8, 8, 0]);
  expect(value({ t: 0.5 })).toBe(-4);
  expect(curveExtrema(curve, 4).map(p => [p.t, p.value])).toEqual([[0.5, -4]]);
});

it('rejects invalid lengths and additional cuts that round onto a full-span endpoint', () => {
  for (const length of [0, -1, NaN, Infinity]) {
    expect(() => memberDiagram(length, 0, 0, [], [])).toThrow(/extrema/i);
  }
  const full = { a: 0, b: 2, qI: 0, qJ: 1 };
  const point = memberDiagram(2, 0, 0, [full], [{ a: Number.MIN_VALUE, jump: 1 }]);
  const partial = memberDiagram(2, 0, 0, [full, { ...full, a: Number.MIN_VALUE }], []);
  for (const curve of [point, partial]) expect(() => curve.cuts).toThrow(/extrema/i);
});

it('keeps the original signed force sum at cuts, inside a band and in the gaps', () => {
  for (const force of [-0, 1, -3, Number.MIN_VALUE]) {
    const loads = [{ a: 0, b: 0.25, qI: force, qJ: force }, { a: 0.5, b: 1, qI: force, qJ: -force }];
    const curve = memberDiagram(1, -0, -0, loads, [], 'force', -1, -0);
    for (const t of [-0, 0, 0.125, 0.25, 0.375, 0.5, 0.75, 1]) {
      const x = curve.cutDistances.get(t) ?? t;
      const expected = loads.reduce((sum, load) => sum - distributedActionTerms(load, x)[0], diagramLineValue(-0, -0, -0, x, t));
      expect(curve.value({ t })).toBe(expected);
    }
  }
});

it('indexes disjoint forces even when unloaded intervals overlap their cuts', () => {
  let intensityReads = 0;
  const loads = Array.from({ length: 64 }, (_, i) => [
    { a: i, b: i + 1, qI: 2, qJ: 2 },
    { a: i + 0.5, b: 64, get qI() { intensityReads++; return 0; }, qJ: 0 },
  ]).flat();
  const curve = memberDiagram(64, -1, 0, loads, []);
  const cuts = curve.cuts;
  expect(cuts).toHaveLength(129);
  for (let i = 1; i < cuts.length; i++) {
    const lo = cuts[i - 1]!, hi = cuts[i]!;
    expect(curve.value({ t: hi })).toBe(128 * hi - 1);
    expect(curve.polynomial(lo, hi)).toEqual([128 * lo - 1, 1, 0, 0]);
  }
  expect(intensityReads).toBeLessThan(loads.length * 4);
});
