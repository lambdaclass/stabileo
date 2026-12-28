import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readQuery, writeQuery, type Schema } from '../kit/query';
import { UrlState } from '../kit/url-state.svelte';
import * as arch from '../arch/state';
import * as beam from '../beam/state';
import * as truss from '../truss/state';
import { SHAPES } from '../truss/shapes';
import { CODES } from '../kit/catalog';

const between = ([min, max, step]: readonly [number, number, number]) => fc.integer({ min: 0, max: Math.round((max - min) / step) }).map(k => Number((min + k * step).toPrecision(6)));
const through = <S extends object>(schema: Schema<S>, defaults: S, state: S) => readQuery(schema, defaults, writeQuery(schema, defaults, state, ''));

describe('a state in a link', () => {
  it('a truss comes back the same, drawn by hand or not', () => {
    const states = fc.record({
      shape: fc.constantFrom(...SHAPES), span: between(truss.LIMITS.span), height: between(truss.LIMITS.height), panels: fc.integer({ min: 1, max: 10 }).map(k => 2 * k),
      deck: fc.constantFrom('top' as const, 'bottom' as const), dead: between(truss.LIMITS.dead), live: between(truss.LIMITS.live), hang: between(truss.LIMITS.hang), hangAt: fc.constantFrom(0, 0.25, 1),
      code: fc.constantFrom(...CODES), form: fc.constantFrom('round' as const, 'square' as const), auto: fc.boolean(), byHand: fc.boolean(),
    });
    fc.assert(fc.property(states, ({ byHand, ...s }) => {
      const plain = { ...truss.defaultState('ec3'), ...s };
      const state = byHand ? { ...plain, drawn: truss.drawnFrom(truss.geometryOf(plain), s.span, s.height) } : plain;
      const back = through(truss.SCHEMA, truss.defaultState('aisc360'), state);
      expect({ ...back, drawn: null }).toEqual({ ...state, drawn: null, code: state.code === 'aisc360' ? 'aisc360' : state.code });
      const [now, then] = [truss.geometryOf(back), truss.geometryOf(state)];
      expect(now.bars).toEqual(then.bars);
      expect(now.supports).toEqual(then.supports);
      now.nodes.forEach((n, k) => { expect(n.x).toBeCloseTo(then.nodes[k].x, 2); expect(n.z).toBeCloseTo(then.nodes[k].z, 2); });
    }), { numRuns: 200, seed: 7 });
  });

  it('a beam comes back the same', () => {
    const states = fc.record({
      length: between(beam.LIMITS.length), at: fc.uniqueArray(fc.integer({ min: 0, max: 10 }), { minLength: 2, maxLength: 6 }), left: fc.constantFrom('simple' as const, 'fixed' as const), right: fc.constantFrom('simple' as const, 'fixed' as const),
      dead: between(beam.LIMITS.load), live: between(beam.LIMITS.load), switches: fc.array(fc.boolean(), { minLength: 7, maxLength: 7 }), points: fc.array(fc.record({ x: fc.integer({ min: 0, max: 10 }), p: between(beam.LIMITS.point) }), { maxLength: 4 }), code: fc.constantFrom(...CODES),
    });
    fc.assert(fc.property(states, ({ at, switches, points, ...s }) => {
      const state = beam.settle({ ...s, supports: at.map(k => k * s.length / 10), on: switches.slice(0, at.length + 1), points: points.map(p => ({ x: p.x * s.length / 10, p: p.p })), section: 'IPE 300' });
      const back = beam.settle(through(beam.SCHEMA, beam.defaultState(false, 'ec3'), state));
      state.supports.forEach((x, k) => expect(back.supports[k]).toBeCloseTo(x, 3));
      state.points.forEach((p, k) => { expect(back.points[k].x).toBeCloseTo(p.x, 3); expect(back.points[k].p).toBe(p.p); });
      expect({ ...back, supports: [], points: [] }).toEqual({ ...state, supports: [], points: [] });
    }), { numRuns: 200, seed: 7 });
  });

  it('an arch comes back the same', () => {
    const states = fc.record({
      span: between(arch.LIMITS.span), share: between(arch.LIMITS.rise), curve: fc.constantFrom(...arch.CURVES), ends: fc.constantFrom(...arch.ENDS), load: between(arch.LIMITS.load), half: between(arch.LIMITS.half),
      point: between(arch.LIMITS.point), at: fc.constantFrom(0, 0.5, 0.75, 1), build: fc.constantFrom('steel' as const, 'masonry' as const), code: fc.constantFrom(...CODES), thickness: between(arch.LIMITS.thickness),
    });
    fc.assert(fc.property(states, ({ share, ...s }) => {
      const state = arch.settle({ ...s, rise: Number((share * s.span).toPrecision(6)), section: '' });
      const back = arch.settle(through(arch.SCHEMA, arch.defaultState('ec3'), state));
      expect(back.rise).toBeCloseTo(state.rise, 4);
      expect({ ...back, rise: 0 }).toEqual({ ...state, rise: 0 });
    }), { numRuns: 200, seed: 7 });
  });

  it('whatever a link says, the state stays within its limits', () => {
    const junk = fc.oneof(fc.string({ maxLength: 30 }), fc.constantFrom('1e999', '-5', 'NaN', '0,0,0', '9,9', '1.2.3_4', 't0_0,b1_1;0t1;0p', ';;', '1_1;1_1', '000', '1111111111'), fc.double().map(String));
    fc.assert(fc.property(fc.dictionary(fc.constantFrom(...Object.keys(truss.SCHEMA), ...Object.keys(beam.SCHEMA), ...Object.keys(arch.SCHEMA)), junk), (query) => {
      const search = `?${new URLSearchParams(query)}`;
      const t = readQuery(truss.SCHEMA, truss.defaultState('ec3'), search), b = beam.settle(readQuery(beam.SCHEMA, beam.defaultState(true, 'ec3'), search)), a = arch.settle(readQuery(arch.SCHEMA, arch.defaultState('ec3'), search));
      expect(truss.LIMITS.span[0] <= t.span && t.span <= truss.LIMITS.span[1] && t.panels % 2 === 0 && t.height >= truss.LIMITS.height[0]).toBe(true);
      for (const { a: i, b: j } of truss.geometryOf(t).bars) expect(Math.max(i, j)).toBeLessThan(truss.geometryOf(t).nodes.length);
      expect(b.supports.every((x, k) => x >= -1e-9 && x <= b.length + 1e-9 && (k === 0 || x - b.supports[k - 1] >= beam.MIN_GAP * b.length * (1 - 1e-6)))).toBe(true);
      expect(b.on).toHaveLength(b.supports.length + 1);
      expect(a.rise).toBeGreaterThanOrEqual(0.05 * a.span * (1 - 1e-9));
      expect(a.rise).toBeLessThanOrEqual(0.5 * a.span * (1 + 1e-9));
      expect([a.load, a.half, a.point, b.dead, b.live, t.dead, t.live].every(v => Number.isFinite(v) && v >= 0)).toBe(true);
    }), { numRuns: 400, seed: 7 });
  });
});

describe('the address follows the state', () => {
  const place = { origin: 'https://stabileo.com', pathname: '/es/tools/arch/', search: '?utm_source=x', hash: '' };
  beforeEach(() => {
    vi.useFakeTimers();
    place.search = '?utm_source=x';
    vi.stubGlobal('location', place);
    vi.stubGlobal('history', { state: null, replaceState: (_: unknown, __: string, url: string) => { place.search = url.includes('?') ? url.slice(url.indexOf('?')) : ''; } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const open = () => new UrlState(arch.SCHEMA, arch.defaultState('ec3'), { settle: arch.settle, always: ['code'] });

  it('writes what differs from the start once the hand rests, and keeps what belongs to others', () => {
    const state = open();
    state.set({ span: 30 });
    expect(place.search).toBe('?utm_source=x');
    vi.advanceTimersByTime(300);
    expect(place.search).toBe('?utm_source=x&span=30&code=ec3');
    state.reset();
    expect(place.search).toBe('?utm_source=x');
  });

  it('one drag is one step back, however many moves it takes', () => {
    const state = open();
    state.hold();
    for (let k = 1; k <= 50; k++) { state.set({ rise: 5 + k / 20 }); vi.advanceTimersByTime(100); }
    state.commit();
    expect(state.now.rise).toBe(7.5);
    state.undo();
    expect(state.now.rise).toBe(5);
    expect(state.canUndo).toBe(false);
    expect(place.search).toBe('?utm_source=x');
  });

  it('undoes in order, and a change that comes to nothing is not a step', () => {
    const state = open();
    for (const load of [12, 14, 14]) { state.set({ load }); state.commit(); }
    state.undo();
    expect(state.now.load).toBe(12);
    state.undo();
    expect(state.now.load).toBe(10);
    expect(state.canUndo).toBe(false);
    state.undo();
    expect(state.now.load).toBe(10);
  });

  it('the link to share says the code of the one who shares it, even at the start', () => {
    expect(open().link).toBe('https://stabileo.com/es/tools/arch/?utm_source=x&code=ec3');
  });

  it('opens on what the link says, put in order', () => {
    place.search = '?span=10&rise=30';
    expect(open().now.rise).toBe(5);
  });
});
