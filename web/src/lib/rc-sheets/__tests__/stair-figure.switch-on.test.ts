import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { StairDesignSpec } from '../../engine/design/slabs/stairs';
import { crosses, placed, stairFigure, stairFlights, stairForces, type Box, type FigureText } from '../stair-figure';
import { stairBearings } from '../stair-bearings';
import { stairRow, type StairRow } from '../stair-row';

const fmt = makeFmt('.'), cm = (m: number) => fmt(m * 100, Math.abs(m * 100 - Math.round(m * 100)) < 0.05 ? 0 : 1);
const text: FigureText = { len: cm, bar: (b) => `Ø${b.dia} c/${cm(b.spacing)}`, level: (z) => `+${fmt(z, 2)}`, steps: (n, s) => `${n} × ${cm(s)}` };
const base: StairDesignSpec = { riser: 0.17, tread: 0.28, steps: 9, waist: 0.15, width: 1.2, landingBottom: 0, landingTop: 1.2, ends: 'monolithic', finishes: 1, live: 5 };
const flight = (key: string, z: number, dir: { x: number; y: number }, spec: Partial<StairDesignSpec> = {}, x = z > 0 ? 8 * 0.28 : 0, y = 0, group: number | undefined = 7): StairRow => stairRow(
  { key, name: key, source: 'model', spec: { ...base, ...spec }, place: { x, y, z, dir }, quads: [], presumed: [], ...(group ? { group } : {}) },
  { fc: 25, fy: 420, cover: 0.02, diameters: [8, 10, 12, 16] }, undefined, fmt, 'cirsoc201-2025');
const up = { x: 1, y: 0 }, back = { x: -1, y: 0 }, turn = { x: 0, y: 1 };
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

describe('a stair drawn with the flights it goes on to', () => {
  const a = flight('a', 0, up), b = flight('b', 9 * 0.17, back, { landingBottom: 1.2, landingTop: 0 });

  it('a flight that turns back shares the landing and climbs the other way', () => {
    const f = stairFlights([b, a], b), end = a.section.run + 1.2;
    expect(f.map((x) => [x.row.key, x.side])).toEqual([['a', 1], ['b', -1]]);
    expect(placed(f[1]!, [0, 0])).toEqual([expect.closeTo(end, 9), expect.closeTo(9 * 0.17, 9)]);
    expect(placed(f[1]!, [1.2, 0])[0], 'its first riser stands where the first flight ends').toBeCloseTo(a.section.run, 9);
  });

  it('one that goes on, or turns a corner, is unfolded past the landing', () => {
    for (const dir of [up, turn]) {
      const c = flight('c', 9 * 0.17, dir, { landingBottom: 1.2, landingTop: 0 }), f = stairFlights([a, c], a);
      expect(f[1]!.side).toBe(1);
      expect(placed(f[1]!, [1.2, 0])[0]).toBeCloseTo(a.section.run + 1.2, 9);
    }
  });

  it('flights read from the model\'s slabs, which name no stair, go on where one stands on the other\'s landing', () => {
    const p = flight('p', 0, up, {}, 0, 0, 0), q = flight('q', 9 * 0.17, back, { landingBottom: 1.2, landingTop: 0 }, 8 * 0.28, 1.4, 0), far = flight('r', 9 * 0.17, back, { landingBottom: 1.2, landingTop: 0 }, 8 * 0.28, 9, 0);
    expect(stairFlights([far, q, p], p).map((f) => f.row.key)).toEqual(['p', 'q']);
  });

  it('is drawn alone when nothing follows on: another level, another landing, another stair or none in the model', () => {
    expect(stairFlights([a, flight('d', 3, back, { landingBottom: 1.2 })], a)).toHaveLength(1);
    expect(stairFlights([a, flight('d', 9 * 0.17, back, { landingBottom: 1.6 })], a)).toHaveLength(1);
    expect(stairFlights([a, { ...b, demand: { ...b.demand, group: 8 } }], a)).toHaveLength(1);
    expect(stairFlights([a, b], { ...a, demand: { ...a.demand, place: null } })).toHaveLength(1);
  });
});

describe('the moment and shear drawn are those the flight is designed for', () => {
  it.each([{}, { landingBottom: 1.1 }, { landingTop: 0 }, { landingBottom: 1.4, landingTop: 0.9, landingThickness: 0.2 }, { ends: 'simple' as const }])('%o', (spec) => {
    const r = flight('a', 0, up, spec), f = stairForces(r)!;
    expect(Math.max(...f.points.map((p) => p.m))).toBeCloseTo(r.design!.mu, 2);
    expect(Math.max(...f.points.map((p) => Math.abs(p.v)))).toBeCloseTo(r.design!.vu, 2);
    expect(f.points[0]!.m).toBeCloseTo(0, 9); expect(f.points.at(-1)!.m).toBeCloseTo(0, 6);
    for (let i = 1; i < f.points.length; i++) {
      const p = f.points[i - 1]!, q = f.points[i]!;
      expect(q.m - p.m, 'the moment grows by the area of the shear').toBeCloseTo(((p.v + q.v) / 2) * (q.s - p.s), 6);
    }
    const flexure = r.verifications.find((v) => v.label === 'rcSheets.v.stairFlexure')!;
    expect(r.design!.mu / r.strength!.bottom).toBeCloseTo(flexure.ratio!, 6);
  });
});

describe('a drawing that reads: no mark on another, none on the concrete', () => {
  const SPECS: Array<Partial<StairDesignSpec>> = [
    {}, { landingBottom: 1.2, landingTop: 1.2 }, { landingBottom: 1.2, landingTop: 0 }, { landingTop: 0 }, { steps: 4 }, { steps: 18, landingBottom: 1, landingTop: 1 },
    { ends: 'simple' }, { waist: 0.22, landingThickness: 0.15 }, { riser: 0.19, tread: 0.25 }, { riser: 0.15, tread: 0.33, landingTop: 2.4 }, { ramp: true, steps: 2, riser: 0.4, tread: 5 },
  ];
  const bearings = { foot: { kind: 'beam', b: 0.25, h: 0.5 }, head: { kind: 'wall', b: 0.2, h: 0 } } as const;
  it.each(SPECS.flatMap((s) => [640, 900, 1180].map((w) => [w, s] as const)))('%i wide, %o', (width, spec) => {
    for (const bear of [undefined, bearings]) {
      const r = flight('a', 0, up, spec), fig = stairFigure(stairFlights([r], r), r, { width, text, ...(bear ? { bearings: bear } : {}) });
      const boxes = [...fig.dims.map((d) => ({ what: `dim ${d.text}`, box: d.box })), ...fig.marks.map((m) => ({ what: `mark ${m.bar.mark}`, box: m.box })), ...fig.levels.map((l) => ({ what: `level ${l.text}`, box: l.box }))];
      for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) expect(hit(boxes[i]!.box, boxes[j]!.box), `${boxes[i]!.what} on ${boxes[j]!.what}`).toBe(false);
      for (const x of boxes) {
        expect(x.box[0], x.what).toBeGreaterThanOrEqual(0); expect(x.box[2], x.what).toBeLessThanOrEqual(width); expect(x.box[3], x.what).toBeLessThanOrEqual(fig.height);
        const o = fig.flights[0]!.outline;
        expect(o.some((p, i) => crosses(o[(i + o.length - 1) % o.length]!, p, x.box)), `${x.what} on the concrete`).toBe(false);
      }
      expect(fig.marks.map((m) => m.bar.mark).sort(), 'every position is named').toEqual(r.bars.map((b) => b.mark).sort());
    }
  });

  it('no dimension line runs over the concrete, the one along the steps included', () => {
    const r = flight('a', 0, up, { landingBottom: 1.2, landingTop: 1.2 }), fig = stairFigure(stairFlights([r], r), r, { width: 1000, text }), o = fig.flights[0]!.outline;
    const slanted = fig.dims.filter((d) => d.angle !== 0 && Math.abs(d.angle) < 89 && d.text !== '15');
    expect(slanted.length).toBeGreaterThan(0);
    for (const d of slanted) for (let i = 1; i <= o.length; i++) {
      const a = o[i - 1]!, b = o[i % o.length]!, side = (p: readonly number[], q: readonly number[], x: readonly number[]) => Math.sign((q[0]! - p[0]!) * (x[1]! - p[1]!) - (q[1]! - p[1]!) * (x[0]! - p[0]!));
      expect(side(a, b, d.a) !== side(a, b, d.b) && side(d.a, d.b, a) !== side(d.a, d.b, b), d.text).toBe(false);
    }
  });

  it('dimensions the run, the rise and each anchorage at its true length', () => {
    const r = flight('a', 0, up, { landingBottom: 1.2, landingTop: 1.2 }), fig = stairFigure(stairFlights([r], r), r, { width: 1000, text });
    const texts = fig.dims.map((d) => d.text);
    expect(texts).toEqual(expect.arrayContaining(['8 × 28', '9 × 17', '120', cm(2.4 + 8 * 0.28), '15']));
    for (const d of fig.dims.filter((x) => /^[\d.]+$/.test(x.text))) expect(Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) / fig.scale * 100, d.text).toBeCloseTo(Number(d.text), 0);
  });
});

describe('what a flight bears on, read from the model', () => {
  const d = flight('a', 0, up).demand, run = 8 * 0.28, rise = 9 * 0.17;
  const beam = (x: number, z: number, y0 = -2, y1 = 2) => ({ a: { x, y: y0, z }, b: { x, y: y1, z }, width: 0.25, depth: 0.5 });
  it('takes the beam across each end, and the nearest of two', () => {
    expect(stairBearings(d, run, rise, [beam(-0.1, 0), { ...beam(-0.3, 0), depth: 0.9 }, beam(run + 1.2, rise)], [])).toEqual({ foot: { kind: 'beam', b: 0.25, h: 0.5 }, head: { kind: 'beam', b: 0.25, h: 0.5 } });
  });
  it('leaves out one along the flight, off to a side, on another level or in the middle of the run', () => {
    const along = { a: { x: -1, y: 0, z: 0 }, b: { x: 5, y: 0, z: 0 }, width: 0.25, depth: 0.5 };
    expect(stairBearings(d, run, rise, [along, beam(0, 0, 3, 6), beam(0, 3), beam(1.2, 0)], [])).toEqual({});
  });
  it('takes a wall that stands there', () => {
    const x = run + 1.2, wall = { thickness: 0.2, points: [{ x, y: -1, z: 0 }, { x, y: 1, z: 0 }, { x, y: 1, z: 3 }, { x, y: -1, z: 3 }] };
    expect(stairBearings(d, run, rise, [], [wall])).toEqual({ head: { kind: 'wall', b: 0.2, h: 0 } });
  });
});
