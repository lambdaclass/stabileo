import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { continuousReactions } from '../../batch';
import { CODES, STEEL, loadSections, type Section } from '../kit/catalog';
import { WORKING, pickSection } from '../beam/pick';
import { bays, solveBeam } from '../beam/solve';
import { MIN_GAP, defaultState, reach, settle, stretch, type BeamState } from '../beam/state';
import { sweep, type Goal } from '../beam/sweep';

let section: Section;
beforeAll(async () => {
  await engine.initSolver();
  section = (await loadSections('ec3', 'beam'))[10];
});
const near = (a: number, b: number, relative = 1e-9, absolute = 1e-9) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + absolute);
const beam = (over: Partial<BeamState>): BeamState => settle({ ...defaultState(true, 'ec3'), dead: 10, live: 0, ...over });
const solve = (s: BeamState) => solveBeam(engine, s, section);
const rigidity = () => STEEL.ec3.beam.e * 1000 * section.i;
const finish = <T,>(steps: Generator<void, T>) => { let step = steps.next(); while (!step.done) step = steps.next(); return step.value; };

describe('closed forms', () => {
  it('two supports: qL²/8, qL/2 and 5qL⁴/384EI', () => {
    const r = solve(beam({ length: 8, supports: [0, 8] }));
    near(r.peak.v, 10 * 64 / 8); near(r.peak.x, 4, 0, 1e-9);
    r.reactions.forEach(p => near(p.r, 40));
    near(Math.abs(r.shearPeak.v), 40);
    near(-r.sag.v, 5 * 10 * 8 ** 4 / (384 * rigidity()), 1e-6);
    near(r.stress, 80 / section.w / 1000);
  });

  it('three supports: qL²/8 over the middle one, 9qL²/128 at 3L/8, and 5qL/4 on it', () => {
    const r = solve(beam({ length: 12, supports: [0, 6, 12] }));
    near(r.hogging.v, -10 * 36 / 8); near(r.hogging.x, 6);
    near(r.sagging.v, 9 * 10 * 36 / 128, 1e-6);
    near(r.sagging.x, 0.375 * 6, 1e-6);
    near(r.reactions[1].r, 1.25 * 60); near(r.reactions[0].r, 0.375 * 60);
  });

  it('three supports in any place: the moment over the middle one is q(a³ + b³)/8L', () => {
    for (const a of [1.3, 2.7, 4.4, 5, 7.9]) near(solve(beam({ length: 10, supports: [0, a, 10] })).moment.find(([x]) => Math.abs(x - a) < 1e-9)![1], -10 * (a ** 3 + (10 - a) ** 3) / 80, 1e-8);
  });

  it('two fixed ends: qL²/12 at them, qL²/24 between, qL⁴/384EI', () => {
    const r = solve(beam({ length: 6, supports: [0, 6], left: 'fixed', right: 'fixed' }));
    near(r.hogging.v, -10 * 36 / 12); near(r.sagging.v, 10 * 36 / 24, 1e-8);
    near(-r.sag.v, 10 * 6 ** 4 / (384 * rigidity()), 1e-6);
  });

  it('overhangs: qa²/2 over the support, and a tip that rises or falls with the span', () => {
    const r = solve(beam({ length: 10, supports: [2, 8] }));
    near(r.moment.find(([x]) => Math.abs(x - 2) < 1e-9)![1], -20); near(r.sagging.v, 10 * 36 / 8 - 20, 1e-9);
    r.reactions.forEach(p => near(p.r, 50));
    near(r.deflection[0][1], 10 * 2 * (6 ** 3 - 6 * 2 ** 2 * 6 - 3 * 2 ** 3) / (24 * rigidity()), 1e-6, 1e-12);
  });

  it('a point load at any place: Pab/L under it, and the moment where it lands', () => {
    const r = solve(beam({ length: 9, supports: [0, 9], dead: 0, points: [{ x: 3, p: 30 }] }));
    near(r.peak.v, 30 * 3 * 6 / 9); near(r.peak.x, 3);
    near(r.reactions[0].r, 20); near(r.reactions[1].r, 10);
  });
});

describe('against slope-deflection', () => {
  it('gives the same reactions for uneven spans, with load on some of them and either end fixed', () => {
    for (const [spans, on] of [[[3, 5, 4], [1, 0, 1]], [[6, 2.5], [0, 1]], [[4, 4, 4, 4, 4], [1, 0, 1, 0, 1]]] as const) for (const [left, right] of [['simple', 'simple'], ['fixed', 'simple'], ['fixed', 'fixed']] as const) {
      const supports = spans.reduce<number[]>((x, l) => [...x, x[x.length - 1] + l], [0]);
      const r = solve(beam({ length: supports[supports.length - 1], supports, left, right, dead: 3, live: 12, on: [true, ...on.map(Boolean), true] }));
      const expected = continuousReactions([...spans], on.map(v => 3 + 12 * v), left === 'fixed', right === 'fixed');
      expect(expected).toHaveLength(supports.length);
      r.reactions.forEach((p, k) => near(p.r, expected[k], 1e-7, 1e-7));
    }
  });
});

describe('any beam', () => {
  let seed = 20261228;
  const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const any = () => {
    const length = 4 + 20 * random(), n = 2 + Math.floor(4 * random());
    return settle({
      ...defaultState(false, 'ec3'), length, supports: Array.from({ length: n }, () => length * random()), dead: 20 * random(), live: 20 * random(),
      left: random() < 0.3 ? 'fixed' : 'simple', right: random() < 0.3 ? 'fixed' : 'simple',
      on: Array.from({ length: n + 1 }, () => random() < 0.6), points: Array.from({ length: Math.floor(3 * random()) }, () => ({ x: length * random(), p: 50 * random() })),
    });
  };

  it('balances its loads, has no moment at a free or simple end, and is still over its supports', () => {
    for (let k = 0; k < 60; k++) {
      const s = any(), r = solve(s), scale = r.total * s.length;
      near(r.reactions.reduce((t, p) => t + p.r, 0), r.total, 1e-8, 1e-8);
      const turning = bays(s).reduce((t, b) => t + b.q * (b.to ** 2 - b.from ** 2) / 2, 0) + s.points.reduce((t, p) => t + p.p * p.x, 0);
      near(r.reactions.reduce((t, p) => t + p.r * p.x + p.m, 0), turning, 1e-7, 1e-7 * scale);
      if (s.left === 'simple') near(r.moment[0][1], 0, 0, 1e-7 * scale);
      if (s.right === 'simple') near(r.moment[r.moment.length - 1][1], 0, 0, 1e-7 * scale);
      for (const x of s.supports) near(r.deflection.filter(p => Math.abs(p[0] - x) < 1e-9)[0][1], 0, 0, 1e-9);
      for (let j = 1; j < r.moment.length; j++) expect(r.moment[j][0]).toBeGreaterThanOrEqual(r.moment[j - 1][0] - 1e-9);
      expect(Math.abs(r.peak.v)).toBeCloseTo(Math.max(...r.moment.map(p => Math.abs(p[1]))), 6);
    }
  });

  it('the shear is the slope of the moment', () => {
    for (let k = 0; k < 20; k++) {
      const s = any(), r = solve(s), scale = r.total;
      for (let j = 1; j < r.moment.length; j++) {
        const dx = r.moment[j][0] - r.moment[j - 1][0];
        if (dx < 1e-6) continue;
        const x = (r.moment[j][0] + r.moment[j - 1][0]) / 2, i = r.shear.findIndex(p => p[0] > x), [a, b] = [r.shear[i - 1], r.shear[i]];
        near((r.moment[j][1] - r.moment[j - 1][1]) / dx, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]), 1e-5, 1e-5 * scale);
      }
    }
  });
});

describe('moving a support', () => {
  it('puts the supports of a uniformly loaded beam with two of them at 0.2071 L, where both moments match', () => {
    let s = beam({ length: 10, supports: [1, 9] });
    for (let round = 0; round < 24; round++) for (const k of [0, 1]) s = { ...s, supports: s.supports.map((x, j) => (j === k ? finish(sweep(engine, s, section, k, 'moment'))!.best.x : x)) };
    expect(Math.abs(solve(s).peak.v)).toBeLessThan(10 * 100 * 0.0224);
  });

  it('the middle of three supports belongs at midspan for an even load, and closer to a heavy load', () => {
    const even = finish(sweep(engine, beam({ length: 10, supports: [0, 3, 10] }), section, 1, 'moment'))!;
    near(even.best.x, 5, 1e-3); near(even.best.v, 10 * 25 / 8, 1e-3);
    const uneven = finish(sweep(engine, beam({ length: 10, supports: [0, 3, 10], points: [{ x: 7.5, p: 80 }] }), section, 1, 'moment'))!;
    expect(uneven.best.x).toBeGreaterThan(5.2);
  });

  it('no position on a fine grid beats the one it proposes, for moment or for deflection', () => {
    for (const goal of ['moment', 'deflection'] as Goal[]) for (const over of [{ supports: [0, 4, 12] }, { supports: [1, 6, 12], points: [{ x: 3, p: 40 }] }, { supports: [0, 4, 8, 12], on: [true, true, false, true, true], live: 15 }]) {
      const s = beam({ length: 12, ...over }), k = 1, found = finish(sweep(engine, s, section, k, goal))!;
      const [from, to] = reach(s, k);
      const values = Array.from({ length: 301 }, (_, j) => { const r = solve({ ...s, supports: s.supports.map((x, i) => (i === k ? from + (to - from) * j / 300 : x)) }); return Math.abs(goal === 'moment' ? r.peak.v : r.sag.v); });
      expect(found.best.v).toBeLessThanOrEqual(Math.min(...values) * 1.004);
      near(Math.abs(goal === 'moment' ? solve({ ...s, supports: s.supports.map((x, i) => (i === k ? found.best.x : x)) }).peak.v : solve({ ...s, supports: s.supports.map((x, i) => (i === k ? found.best.x : x)) }).sag.v), found.best.v, 1e-9);
    }
  });
});

describe('state', () => {
  it('puts in order supports that came out of place, together or off the beam', () => {
    for (const supports of [[9, 1, 5], [5, 5, 5], [0, 40, 41, 42], [12, 12], [0, 0, 0, 0, 0, 0]]) {
      const s = settle({ ...defaultState(false, 'ec3'), length: 12, supports });
      s.supports.forEach((x, k) => {
        expect(x).toBeGreaterThanOrEqual(-1e-9); expect(x).toBeLessThanOrEqual(12 + 1e-9);
        if (k) expect(x - s.supports[k - 1]).toBeGreaterThanOrEqual(MIN_GAP * 12 - 1e-9);
      });
      expect(s.on).toHaveLength(supports.length + 1);
      expect(Number.isFinite(solve(s).peak.v)).toBe(true);
    }
  });

  it('stretching keeps the proportions, so moments grow with L² and deflections with L⁴', () => {
    const s = beam({ length: 10, supports: [0, 3.5, 10] }), a = solve(s), b = solve(stretch(s, 20));
    near(b.peak.v, 4 * a.peak.v, 1e-8); near(b.sag.v, 16 * a.sag.v, 1e-6);
  });
});

describe('profile', () => {
  it.each(CODES)('%s: the one it picks holds and does not sag past its limit when solved with its own inertia, and the one before it does not', async (code) => {
    const sections = [...await loadSections(code, 'beam')].sort((a, b) => a.mass - b.mass), fy = STEEL[code].beam.fy;
    for (const over of [{ length: 10 }, { length: 6, dead: 30 }, { length: 14, supports: [0, 7, 14], live: 12 }, { length: 12, supports: [2, 10], points: [{ x: 6, p: 60 }] }]) {
      const s = beam({ code, ...over }), pick = pickSection(s, solveBeam(engine, s, sections[0]), sections[0], sections)!;
      const holds = (c: Section) => { const r = solveBeam(engine, s, c); return r.stress <= WORKING * fy * (1 + 1e-9) && r.sagUse <= 1 + 1e-9; };
      expect(holds(pick), pick.name).toBe(true);
      const k = sections.indexOf(pick);
      expect(k).toBeGreaterThan(0);
      for (const lighter of sections.slice(0, k)) expect(holds(lighter), lighter.name).toBe(false);
    }
  });

  it('says that none holds instead of offering the largest', async () => {
    const sections = await loadSections('ec3', 'beam'), s = beam({ length: 40, supports: [0, 40], dead: 100 });
    expect(pickSection(s, solveBeam(engine, s, sections[0]), sections[0], sections)).toBeNull();
  });
});
