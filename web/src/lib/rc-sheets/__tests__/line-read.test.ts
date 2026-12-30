import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { LineBar } from '../beam-line';
import { heaviestAt, readLine, valueAt, type ReadableLine } from '../line-read';

const bar = (mark: string, face: 'top' | 'bottom', from: number, to: number, count: number, dia: number) =>
  ({ mark, face, from, to, runs: [{ face, from, to }], bars: { count, dia } }) as unknown as LineBar;
const face = (withMin: number) => ({ provided: 0, strength: 0, withMin });

const line: ReadableLine = {
  length: 10,
  spans: [{ name: 'V1', x0: 0, x1: 6, b: 0.2, h: 0.5 }, { name: 'V2', x0: 6, x1: 10, b: 0.2, h: 0.5 }],
  bars: [bar('1', 'bottom', 0, 10, 2, 16), bar('2', 'bottom', 1, 5, 1, 20), bar('3', 'top', 0, 10, 2, 12)],
  envelope: [
    { x: 0, pos: 0, neg: 40, phiPos: 60, phiNeg: 50 }, { x: 3, pos: 90, neg: 0, phiPos: 100, phiNeg: 50 },
    { x: 6, pos: 0, neg: 70, phiPos: 60, phiNeg: 80 }, { x: 10, pos: 0, neg: 20, phiPos: 60, phiNeg: 50 },
  ],
  shear: [
    { x: 0, v: 60, vPos: 60, vNeg: 0, phiVn: 120 }, { x: 6, v: -80, vPos: 0, vNeg: 80, phiVn: 120 },
    { x: 6, v: 50, vPos: 50, vNeg: 0, phiVn: 90 }, { x: 10, v: -30, vPos: 0, vNeg: 30, phiVn: 90 },
  ],
  steel: [{ x: 0, top: face(3), bottom: face(1) }, { x: 10, top: face(1), bottom: face(5) }],
};

describe('reading a beam line at a point', () => {
  it('gives demand and strength between stations, measured from the support of its span', () => {
    const r = readLine(line, 7)!;
    expect(r.span).toBe('V2');
    expect(r.fromSupport).toBeCloseTo(1, 9);
    expect(r.moment!.neg).toBeCloseTo(70 - 50 / 4, 9);
    expect(r.moment!.phiNeg).toBeCloseTo(80 - 30 / 4, 9);
    expect(r.shear!.vu).toBeCloseTo(37.5, 9);
    expect(r.steel.top.needed).toBeCloseTo(1.6, 9);
  });

  it('reads the greater demand and the lower strength at a step', () => {
    expect(readLine(line, 6)!.shear).toEqual({ vu: 80, phiVn: 90 });
  });

  it('counts the bars that pass through the point', () => {
    const area = (n: number, d: number) => (n * Math.PI * d * d) / 400;
    expect(readLine(line, 3)!.steel.bottom.provided).toBeCloseTo(area(2, 16) + area(1, 20), 2);
    expect(readLine(line, 8)!.steel.bottom.provided).toBeCloseTo(area(2, 16), 2);
    expect(readLine(line, 0)!.steel.top.provided).toBeCloseTo(area(2, 12), 2);
    expect(readLine(line, 10)!.steel.top.provided).toBeCloseTo(area(2, 12), 2);
  });

  it('starts at the heaviest moment', () => {
    expect(heaviestAt(line)).toBe(3);
    expect(heaviestAt({ ...line, envelope: [] })).toBe(5);
  });

  it('leaves out what the line has no diagram for, and never reads outside the beam', () => {
    const bare = readLine({ ...line, envelope: [], shear: [], steel: undefined }, 3)!;
    expect(bare.moment).toBeUndefined();
    expect(bare.shear).toBeUndefined();
    expect(bare.steel.top.needed).toBeUndefined();
    expect(readLine(line, -5)!.x).toBe(0);
    expect(readLine(line, 50)!.x).toBe(10);
    expect(readLine({ ...line, spans: [] }, 1)).toBeNull();
  });

  it('keeps an unbounded strength unbounded only where both sides are, and never gives a value that is not a number', () => {
    const s = [{ x: 0, v: Infinity }, { x: 1, v: Infinity }, { x: 2, v: 10 }];
    expect(valueAt(s, 0.5, (e) => e.v, 'low')).toBe(Infinity);
    expect(valueAt(s, 1.5, (e) => e.v, 'low')).toBe(10);
  });

  it('stays between the two stations around it', () => {
    const stations = fc.array(fc.record({ dx: fc.double({ min: 0, max: 2, noNaN: true }), v: fc.double({ min: -500, max: 500, noNaN: true }) }), { minLength: 2, maxLength: 12 })
      .map((ds) => { let x = 0; return ds.map((d) => ({ x: (x += d.dx), v: d.v })); });
    fc.assert(fc.property(stations, fc.double({ min: 0, max: 1, noNaN: true }), fc.constantFrom('high' as const, 'low' as const), (ss, t, side) => {
      const x = ss[0]!.x + t * (ss[ss.length - 1]!.x - ss[0]!.x);
      const v = valueAt(ss, x, (e) => e.v, side)!;
      const before = Math.max(...ss.filter((s) => s.x <= x).map((s) => s.x)), after = Math.min(...ss.filter((s) => s.x >= x).map((s) => s.x));
      const around = ss.filter((s) => s.x >= before - 2e-6 && s.x <= after + 2e-6).map((s) => s.v);
      expect(v).toBeGreaterThanOrEqual(Math.min(...around) - 1e-6);
      expect(v).toBeLessThanOrEqual(Math.max(...around) + 1e-6);
    }));
  });
});
