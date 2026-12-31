/** What the frame's capacity design must keep whatever the frame: its symmetry, its balance and the order of what it asks. */
import { describe, expect, it } from 'vitest';
import type { Settings103 } from '../../../codes/inpres103/basis';
import { REDUCTION_MOST } from '../../../codes/inpres103/column';
import { columnActions103 } from '../frame-actions';
import type { AxisActions103, ColumnActions103, EndActions103 } from '../types';
import { INTI, corner } from './tower';

const S: Settings103 = { edition: '2021', ductility: 'full', mechanism: 'beams', t1: 1.1 };
const EDITIONS = ['2021', '2005'] as const, DUCTILITIES = ['full', 'limited'] as const;
const run = (s: Settings103, o?: Parameters<typeof corner>[2]) => columnActions103(corner(INTI, s, o)).actions;
const every = (a: ReadonlyMap<string, ColumnActions103>, of: (x: ColumnActions103) => unknown) => [...a.values()].map(of);
/** What a storey is asked about an axis, whichever way of the axis is called the first. */
const either = (o: AxisActions103 | null) => { const x = o!, by = (e: EndActions103) => [e.omega, e.phi, [...e.by].sort((p, q) => p - q), e.points?.map((p) => [p.pu, p.mu, p.rm]).sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]!)]; return [x.frame, x.far, x.vLeast, x.shears.map((v) => [v.v, v.pu]).sort((p, q) => p[0]! - q[0]!), by(x.top), by(x.bottom)]; };
const asked = (x: ColumnActions103) => [x.pu, x.poe, either(x.x), either(x.y), x.webs, x.beams];
const near = (a: unknown, b: unknown) => expect(JSON.parse(JSON.stringify(a, (_, x) => (typeof x === 'number' ? +x.toFixed(6) || 0 : x)))).toEqual(JSON.parse(JSON.stringify(b, (_, x) => (typeof x === 'number' ? +x.toFixed(6) || 0 : x))));

describe('the frame read by capacity design', () => {
  it('asks the same of a building turned in plan, and of a column drawn the other way round', () => {
    const own = run(S);
    for (const turn of [0.3, Math.PI / 2 - 0.2, 1]) near(every(run(S, { turn }), asked), every(own, asked));
    near(every(run(S, { flip: true }), (x) => [x.pu, x.x, x.y]), every(own, (x) => [x.pu, x.x, x.y]));
  });

  it('balances: what the beams press on a storey is what those over it do, plus the ones at its head', () => {
    const a = [...run({ ...S, ductility: 'limited' }).values()];
    a.forEach((x, i) => {
      expect(x.poe.rv).toBe(1);
      expect(x.poe.tension - (a[i + 1]?.poe.tension ?? 0)).toBeCloseTo(INTI[i]!.x.v + INTI[i]!.y.v, 6);
      expect(x.poe.compression).toBeCloseTo(x.poe.tension, 6);
    });
  });

  it('takes no more than a tenth off the moments of a plane under either push, and never raises one', () => {
    for (const edition of EDITIONS) for (const x of run({ ...S, edition }).values()) for (const o of [x.x!, x.y!]) for (const e of [o.top, o.bottom]) {
      for (const p of e.points ?? []) {
        expect(p.rm).toBeGreaterThanOrEqual(1 - REDUCTION_MOST - 1e-9); expect(p.rm).toBeLessThanOrEqual(1);
        expect(p.mu).toBeCloseTo(p.rm * e.by[p.sense], 6);
      }
      expect(e.whole).toBe(Math.max(...e.by));
    }
  });

  it('brings the greater moment with the push that hogs the beams, and the least axial force with the other', () => {
    for (const x of run(S).values()) for (const o of [x.x!, x.y!]) {
      expect(o.top.by[1]).toBeGreaterThan(o.top.by[0]);
      expect(o.shears[0]!.pu).toBeLessThan(o.shears[1]!.pu);
      expect(o.shears[0]!.pu).toBeGreaterThanOrEqual(x.pu.min - 1e-9);
      expect(Math.max(...o.top.points!.map((p) => p.pu))).toBeLessThanOrEqual(x.pu.max + 1e-9);
    }
  });

  it('asks less of limited ductility, and in 2005 of the last storey', () => {
    const full = [...run(S).values()], soft = [...run({ ...S, ductility: 'limited' }).values()], old = [...run({ ...S, edition: '2005' }).values()];
    full.forEach((x, i) => {
      expect(soft[i]!.y!.shears[1]!.v).toBeLessThan(x.y!.shears[1]!.v);
      expect(old[i]!.y!.bottom.whole).toBeLessThanOrEqual(x.y!.bottom.whole + 1e-9);
    });
    expect(old[9]!.y!.bottom.omega).toBeLessThan(full[9]!.y!.bottom.omega);
  });

  it('grows with the beams\' steel and falls with nothing else of theirs', () => {
    for (const edition of EDITIONS) for (const ductility of DUCTILITIES) {
      const s = { ...S, edition, ductility }, m = corner(INTI, s), more = { ...m, spans: m.spans.map((x) => ({ ...x, mo: { start: { neg: 1.2 * x.mo.start.neg, pos: 1.2 * x.mo.start.pos }, end: { neg: 1.2 * x.mo.end.neg, pos: 1.2 * x.mo.end.pos } } })) };
      const a = [...columnActions103(m).actions.values()], b = [...columnActions103(more).actions.values()];
      a.forEach((x, i) => { expect(b[i]!.y!.top.whole).toBeCloseTo(1.2 * x.y!.top.whole, 6); expect(b[i]!.poe.tension).toBeCloseTo(1.2 * x.poe.tension, 6); });
    }
  });

  it('adds up a spectrum, whose cases carry no signs, as the beams\' moments at a joint would', () => {
    const m = corner(INTI, S), plain = { ...m, spans: m.spans.map((x) => ({ ...x, demand: { ...x.demand, inpres: { ...x.demand.inpres!, quake: { ...x.demand.inpres!.quake, start: x.demand.inpres!.quake.start.map(Math.abs), end: x.demand.inpres!.quake.end.map(Math.abs) } } } })) };
    const a = [...columnActions103(m).actions.values()], b = [...columnActions103(plain).actions.values()];
    a.forEach((x, i) => { expect(b[i]!.y!.top.phi).toBeCloseTo(x.y!.top.phi, 9); expect(b[i]!.pu).toEqual(x.pu); });
  });

  it('hinges both ends of every storey where the frame is let to, in low buildings', () => {
    const a = [...columnActions103(corner(INTI.slice(0, 2), { ...S, mechanism: 'storey', r: 2 })).actions.values()];
    expect(a.map((x) => x.hinge)).toEqual([{ top: true, bottom: true }, { top: true, bottom: true }]);
    expect(a.every((x) => x.y!.top.points === null && x.y!.bottom.points === null)).toBe(true);
  });
});
