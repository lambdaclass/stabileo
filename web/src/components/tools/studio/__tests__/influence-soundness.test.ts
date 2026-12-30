import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { continuousInfluence, simpleInfluence } from '../../batch';
import { loadSections, type Section } from '../kit/catalog';
import { solveBeam } from '../beam/solve';
import { crossed, envelopeOf, pickCrossing } from '../influence/envelope';
import { areaOf, effectOf, influenceLine, influenceModel, valueAt, worstOf } from '../influence/line';
import { MIN_GAP, axles, defaultState, settle, stretch, track, type InfluenceState } from '../influence/state';

let sections: Section[], section: Section;
beforeAll(async () => { await engine.initSolver(); sections = [...await loadSections('ec3', 'beam')].sort((a, b) => a.mass - b.mass); section = sections[12]; });
const near = (a: number, b: number, relative: number, absolute = 1e-9) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + absolute);
const beam = (over: Partial<InfluenceState> = {}): InfluenceState => settle({ ...defaultState('ec3'), ...over });
const finish = <T,>(steps: Generator<void, T>) => { let step = steps.next(); while (!step.done) step = steps.next(); return step.value; };
const EFFECT = ['moment', 'shear', 'reaction'] as const;

let seed = 20261228;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const any = (): InfluenceState => {
  const length = 8 + 40 * random(), n = 2 + Math.floor(4 * random());
  return settle({ ...defaultState('ec3'), length, supports: Array.from({ length: n }, () => length * random()), effect: EFFECT[Math.floor(3 * random())], at: length * random(), support: Math.floor(n * random()), vehicle: (['axle', 'pair', 'truck'] as const)[Math.floor(3 * random())], base: 1 + 9 * random(), axle: 100, back: random() < 0.5, front: 60 * random() });
};

describe('influence lines', () => {
  it.each(EFFECT)('%s of a single span: the triangle of statics', (effect) => {
    for (const at of [2, 5, 9.7]) {
      const s = beam({ length: 10, supports: [0, 10], effect, at, support: 0 }), line = influenceLine(engine, s, section);
      for (const x of [0, 0.7, 1.9, 4.8, 6, 9.9, 10]) near(valueAt(line, x, x < at ? 'left' : 'right'), simpleInfluence(10, at, x, effect), 0, 1e-8);
    }
  });

  it.each(EFFECT)('%s of two equal spans: the force method', (effect) => {
    for (const at of [3, 7, 12]) {
      const s = beam({ length: 16, supports: [0, 8, 16], effect, at, support: 0 }), line = influenceLine(engine, s, section);
      for (const x of [0.4, 2.2, 5, 7.9, 8, 11, 15]) near(valueAt(line, x, x < at ? 'left' : 'right'), continuousInfluence(8, at, x, effect), 0, 1e-7);
    }
  });

  it('are the effect the engine gives for a load at any place, on any beam', () => {
    for (let k = 0; k < 40; k++) {
      const s = any(), line = influenceLine(engine, s, section), x = s.length * random();
      if (Math.abs(x - s.at) < 1e-3 * s.length) continue;
      const r = solveBeam(engine, crossed({ ...s, vehicle: 'axle', axle: 1 }, x), section);
      const { model } = influenceModel(s, section);
      if (s.effect === 'reaction') near(valueAt(line, x), r.reactions[s.support].r, 0, 1e-7);
      if (s.effect === 'moment') {
        const j = r.moment.findIndex(p => p[0] >= s.at - 1e-9), a = r.moment[Math.max(0, j - 1)], b = r.moment[j];
        near(valueAt(line, x), b[0] - a[0] < 1e-12 ? b[1] : a[1] + (b[1] - a[1]) * (s.at - a[0]) / (b[0] - a[0]), 0, 1e-6 * s.length);
      }
      expect(model.loads).toEqual([]);
    }
  });

  it('are nil off the beam, zero over the supports for a moment, and one over the support watched', () => {
    const s = beam(), line = influenceLine(engine, s, section);
    expect(valueAt(line, -0.1)).toBe(0); expect(valueAt(line, s.length + 0.1)).toBe(0);
    for (const x of s.supports) near(valueAt(line, x), 0, 0, 1e-8);
    const r = influenceLine(engine, beam({ effect: 'reaction', support: 1 }), section);
    near(valueAt(r, 12), 1, 1e-9); near(valueAt(r, 0), 0, 0, 1e-9);
  });

  it('shear jumps by one across the section', () => {
    const s = beam({ effect: 'shear', at: 5 }), line = influenceLine(engine, s, section);
    near(valueAt(line, 5, 'right') - valueAt(line, 5, 'left'), 1, 1e-8);
  });
});

describe('the lane', () => {
  it('sums the stretches of one sign: qL²/8 at the middle of a span, and with both signs the whole beam', () => {
    const single = influenceLine(engine, beam({ length: 10, supports: [0, 10], at: 5 }), section);
    near(areaOf(single, 1), 100 / 8, 1e-9); expect(areaOf(single, -1)).toBeCloseTo(0, 9);
    const s = beam({ at: 5 }), line = influenceLine(engine, s, section);
    const whole = solveBeam(engine, { ...crossed(s, -99), points: [], dead: 1 }, section), j = whole.moment.findIndex(p => p[0] >= 5), a = whole.moment[j - 1], b = whole.moment[j];
    near(areaOf(line, 1) + areaOf(line, -1), a[1] + (b[1] - a[1]) * (5 - a[0]) / (b[0] - a[0]), 5e-3);
    expect(areaOf(line, -1)).toBeLessThan(0);
  });
});

describe('the worst place', () => {
  it('is not beaten by any place on a fine grid, in either direction for a truck', () => {
    for (let k = 0; k < 40; k++) {
      const s = any(), line = influenceLine(engine, s, section), worst = worstOf(line, s);
      let most = 0;
      for (const back of s.vehicle === 'truck' ? [true, false] : [s.back]) {
        const way = { ...s, back }, [from, to] = track(way);
        for (let j = 0; j <= 3000; j++) for (const side of ['left', 'right'] as const) most = Math.max(most, Math.abs(effectOf(line, way, from + (to - from) * j / 3000, side)));
      }
      expect(Math.abs(worst.value)).toBeGreaterThanOrEqual(most * (1 - 1e-6));
      const there = { ...s, back: worst.back };
      expect(Math.max(...(['left', 'right'] as const).map(side => Math.abs(effectOf(line, there, worst.front, side))))).toBeCloseTo(Math.abs(worst.value), 6);
    }
  });

  it('a wheel at the middle gives PL/4, and the lane adds to the same side', () => {
    const s = beam({ length: 10, supports: [0, 10], at: 5, vehicle: 'axle', axle: 80 }), line = influenceLine(engine, s, section);
    const worst = worstOf(line, s), laden = worstOf(line, { ...s, lane: 6 });
    near(worst.value, 200, 1e-9); near(worst.front, 5, 1e-6); near(laden.value, 200 + 6 * 100 / 8, 1e-9);
  });
});

describe('the envelope', () => {
  it('is reached by the vehicle and never passed, on any beam', () => {
    for (let k = 0; k < 8; k++) {
      const s = any(), e = finish(envelopeOf(engine, s, section)), [from, to] = track(s);
      for (let j = 0; j <= 30; j++) {
        const r = solveBeam(engine, crossed(s, from + (to - from) * j / 30), section);
        expect(r.sagging.v).toBeLessThanOrEqual(e.high.v * 1.01 + 1e-6); expect(r.hogging.v).toBeGreaterThanOrEqual(e.low.v * 1.01 - 1e-6);
      }
      expect(e.points.every(([, high, low]) => high >= 0 && low <= 0 && high <= e.high.v + 1e-6 && low >= e.low.v - 1e-6)).toBe(true);
    }
  });

  it('two wheels on one span: Barré, P(L − c/2)²/2L with the middle halfway between the wheel and their resultant', () => {
    const s = beam({ length: 12, supports: [0, 12], vehicle: 'pair', axle: 50, base: 3 }), e = finish(envelopeOf(engine, s, section));
    near(e.high.v, 50 * (12 - 1.5) ** 2 / (2 * 12), 2e-3);
  });

  it('the profile it picks carries the crossing, and the lighter one does not', () => {
    const s = beam({ length: 10, supports: [0, 10], vehicle: 'axle', axle: 60 }), by = sections[0], e = finish(envelopeOf(engine, s, by)), pick = pickCrossing(s, e, by, sections)!;
    const holds = (c: Section) => pickCrossing(s, finish(envelopeOf(engine, s, c)), c, [c]) !== null;
    expect(holds(pick)).toBe(true); expect(holds(sections[sections.indexOf(pick) - 1])).toBe(false);
  });
});

describe('state', () => {
  it('puts in order what a link brings out of order', () => {
    const s = settle({ ...defaultState('ec3'), length: 20, supports: [30, 3, 3], at: 50, support: 9, front: 400 });
    expect(s.supports).toHaveLength(3);
    s.supports.forEach((x, k) => { expect(x).toBeLessThanOrEqual(20); if (k) expect(x - s.supports[k - 1]).toBeGreaterThanOrEqual(MIN_GAP * 20 - 1e-9); });
    expect(s.at).toBe(20); expect(s.support).toBe(2); expect(s.front).toBe(20 + s.base);
  });

  it('axles trail behind the front one, and the beam keeps its proportions when it stretches', () => {
    const s = beam({ vehicle: 'truck', axle: 145, base: 8.6 });
    expect(axles(s, 10).map(a => [Number(a.x.toFixed(3)), Math.round(a.p)])).toEqual([[10, 35], [5.7, 145], [1.4, 145]]);
    expect(axles({ ...s, back: true }, 1).map(a => a.x)).toEqual([1, 5.3, 9.6]);
    expect(stretch(s, 48)).toMatchObject({ length: 48, supports: [0, 24, 48], at: 10, front: 22 });
  });
});
