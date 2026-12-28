import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readQuery, writeQuery, type Schema } from '../kit/query';
import { UrlState } from '../kit/url-state.svelte';
import * as arch from '../arch/state';
import * as beam from '../beam/state';
import * as truss from '../truss/state';
import * as rc from '../rc/state';
import { RC, RC_CODES, strengths, type RcCode } from '../rc/codes';
import { PARTS } from '../rc/forces';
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

  const maybe = <T,>(value: fc.Arbitrary<T>) => fc.option(value, { nil: null });
  const materials = (code: RcCode) => ({
    code: fc.constant(code), fc: fc.constantFrom(0, ...strengths(code).map(c => c.fc)), fy: fc.constantFrom(0, ...RC[code].steels.map(s => s.fy)), cover: fc.constantFrom(0, 0.02, 0.035, 0.07), parity: between(rc.SHARED_LIMITS.parity),
  });

  it('a concrete beam comes back the same', () => {
    const states = fc.constantFrom(...RC_CODES).chain(code => {
      const bars = maybe(fc.record({ count: fc.integer({ min: 2, max: rc.FACE }), dia: fc.constantFrom(...RC[code].bars.filter(d => d <= 25)) })), L = rc.BEAM_LIMITS;
      return fc.record({
        ...materials(code), from: fc.constantFrom('span' as const, 'section' as const), ends: fc.constantFrom('simple' as const, 'oneEnd' as const, 'both' as const, 'cantilever' as const), span: between(L.span), dead: between(L.dead), live: between(L.live), point: between(L.point),
        at: fc.integer({ min: 0, max: PARTS }).map(k => k / PARTS), moment: between(L.moment), shear: between(L.shear), up: fc.boolean(), b: between(L.b), h: between(L.h), bottom: bars, top: bars,
        stirrups: maybe(fc.record({ dia: fc.constantFrom(...RC[code].ties), spacing: fc.constantFrom(...rc.SPACINGS) })),
      });
    });
    fc.assert(fc.property(states, state => { expect(rc.settleBeam(through(rc.BEAM_SCHEMA, rc.beamDefaults(state.code), state))).toEqual(state); }), { numRuns: 300, seed: 7 });
  });

  it('a concrete column comes back the same', () => {
    const states = fc.constantFrom(...RC_CODES).chain(code => {
      const L = rc.COLUMN_LIMITS, inner = fc.integer({ min: 0, max: rc.FACE - 2 });
      return fc.record({ ...materials(code), n: between(L.n), m: between(L.m), height: between(L.height), b: between(L.b), h: between(L.h), bars: maybe(fc.record({ dia: fc.constantFrom(...RC[code].bars.filter(d => d >= 12)), nx: inner, ny: inner })) });
    });
    fc.assert(fc.property(states, state => { expect(rc.settleColumn(through(rc.COLUMN_SCHEMA, rc.columnDefaults(state.code), state))).toEqual(state); }), { numRuns: 300, seed: 7 });
  });

  it('bars, steels and strengths another code sells go back to the usual ones when the code changes', () => {
    const beam = rc.settleBeam({ ...rc.beamDefaults('nbr6118-2023'), code: 'cirsoc201-2025', bottom: { count: 3, dia: 12.5 }, top: { count: 2, dia: 16 }, stirrups: { dia: 6.3, spacing: 0.15 }, fy: 415, fc: 27.6 });
    expect(beam).toMatchObject({ bottom: null, top: { count: 2, dia: 16 }, stirrups: null, fy: 0, fc: 0 });
    expect(rc.materialsOf(beam, 0)).toEqual({ fc: 25, fy: 420, cover: 0.03 });
  });

  it('whatever a link says about concrete, the state stays within its limits', () => {
    const junk = fc.oneof(fc.string({ maxLength: 12 }), fc.double({ noNaN: false }).map(String), fc.constantFrom('', '-1', '1e9', '3x16', '3x16x2', '9x99', 'x', 'NaNx16', '2x-16', 'cantilever', 'is456-2000'));
    const within = (s: Record<string, unknown>, limits: Record<string, readonly [number, number, number]>) => { for (const [key, [min, max]] of Object.entries(limits)) { expect(s[key], key).toBeGreaterThanOrEqual(min); expect(s[key], key).toBeLessThanOrEqual(max); } };
    fc.assert(fc.property(fc.dictionary(fc.constantFrom(...Object.keys(rc.BEAM_SCHEMA), ...Object.keys(rc.COLUMN_SCHEMA)), junk), query => {
      const search = `?${new URLSearchParams(query)}`;
      const beam = rc.settleBeam(readQuery(rc.BEAM_SCHEMA, rc.beamDefaults('en1992-1-1'), search)), column = rc.settleColumn(readQuery(rc.COLUMN_SCHEMA, rc.columnDefaults('en1992-1-1'), search));
      within(beam, rc.BEAM_LIMITS); within(column, rc.COLUMN_LIMITS);
      for (const g of [beam.bottom, beam.top]) if (g) { expect(RC[beam.code].bars).toContain(g.dia); expect(g.count).toBeGreaterThanOrEqual(2); expect(g.count).toBeLessThanOrEqual(rc.FACE); }
      if (beam.stirrups) expect(beam.stirrups.spacing).toBeGreaterThanOrEqual(0.05);
      if (column.bars) expect(RC[column.code].bars).toContain(column.bars.dia);
      for (const m of [rc.materialsOf(beam, 0), rc.materialsOf(column, 1)]) { expect(m.fc).toBeGreaterThanOrEqual(16); expect(m.fy).toBeGreaterThanOrEqual(400); expect(m.cover).toBeGreaterThanOrEqual(0.02); }
    }), { numRuns: 300, seed: 7 });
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
