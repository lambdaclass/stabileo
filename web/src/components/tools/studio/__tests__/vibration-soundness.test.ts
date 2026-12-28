import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { CODES, STEEL, loadSections, type Section } from '../kit/catalog';
import { solveBeam } from '../beam/solve';
import { GRAVITY, handbook, massOf, pickQuiet, vibrate } from '../vibration/solve';
import { ENDS, PLACES, beamOf, defaultState, type Place, type VibrationState } from '../vibration/state';

let sections: Section[];
beforeAll(async () => { await engine.initSolver(); sections = [...await loadSections('ec3', 'beam')].sort((a, b) => a.mass - b.mass); });
const near = (a: number, b: number, relative: number) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b));
const beam = (over: Partial<VibrationState> = {}): VibrationState => ({ ...defaultState('ec3'), ...over });

describe('frequencies', () => {
  it.each(ENDS)('%s: the engine gives the three of the ideal beam', (ends) => {
    for (const length of [2, 7, 25]) for (const carried of [0, 12]) for (const section of [sections[3], sections[14]]) {
      const s = beam({ ends, length, carried }), r = vibrate(engine, s, section);
      r.modes.forEach((m, k) => near(m.frequency, handbook(s, section)[k], 2e-3));
    }
  });

  it('one support fixed lies between none and both, and each mode is faster than the one before', () => {
    const first = (ends: VibrationState['ends']) => vibrate(engine, beam({ ends }), sections[10]).modes.map(m => m.frequency);
    for (const ends of ENDS) { const f = first(ends); expect(f[1]).toBeGreaterThan(2 * f[0]); expect(f[2]).toBeGreaterThan(f[1]); }
    expect(first('oneFixed')[0]).toBeGreaterThan(first('simple')[0]); expect(first('bothFixed')[0]).toBeGreaterThan(first('oneFixed')[0]); expect(first('cantilever')[0]).toBeLessThan(first('simple')[0]);
  });

  it('counts the beam itself in what moves', () => {
    expect(massOf({ ...beam(), carried: GRAVITY }, { mass: 30 })).toBeCloseTo(1030, 9);
    expect(vibrate(engine, beam({ carried: 0 }), sections[10]).mass).toBe(sections[10].mass);
  });

  it('follows 18 over the root of the sag in mm, the rule of thumb of designers', () => {
    const s = beam({ carried: 20 }), section = sections[15], r = solveBeam(engine, { ...beamOf(s), dead: massOf(s, section) * GRAVITY / 1000 }, section);
    near(vibrate(engine, s, section).modes[0].frequency, 17.75 / Math.sqrt(Math.abs(r.sag.v) * 1000), 5e-3);
  });
});

describe('shapes', () => {
  it.each(ENDS)('%s: each mode has one more still point than the last, is still at its supports and reaches 1', (ends) => {
    vibrate(engine, beam({ ends }), sections[10]).modes.forEach(({ shape }, k) => {
      const inner = shape.slice(1, ends === 'cantilever' ? undefined : -1).map(p => p[1]);
      expect(inner.filter((v, j) => j > 0 && Math.sign(v) !== Math.sign(inner[j - 1]) && Math.abs(v) > 1e-6 && Math.abs(inner[j - 1]) > 1e-6 || j > 1 && Math.abs(inner[j - 1]) <= 1e-6 && Math.sign(v) !== Math.sign(inner[j - 2]))).toHaveLength(k);
      expect(Math.max(...shape.map(p => Math.abs(p[1])))).toBeCloseTo(1, 4);
      expect(Math.abs(shape[0][1])).toBeLessThan(1e-9);
      if (ends !== 'cantilever') expect(Math.abs(shape[shape.length - 1][1])).toBeLessThan(1e-9);
    });
  });
});

describe('the profile it picks', () => {
  it.each(CODES)('%s: holds and is quiet enough for the place when the engine solves it, and no lighter one is', async (code) => {
    const all = [...await loadSections(code, 'beam')].sort((a, b) => a.mass - b.mass);
    for (const place of Object.keys(PLACES) as Place[]) for (const over of [{}, { length: 4, carried: 25 }, { ends: 'cantilever' as const, length: 2.5 }]) {
      const s = beam({ code, place, ...over }), pick = pickQuiet(engine, s, all)!;
      const holds = (c: Section) => { const r = vibrate(engine, s, c); return r.modes[0].frequency >= PLACES[place] && r.bending <= 1 + 1e-9 && r.sag <= 1 + 1e-9; };
      expect(holds(pick), pick.name).toBe(true);
      const k = all.indexOf(pick);
      expect(k).toBeGreaterThan(0);
      for (const lighter of all.slice(Math.max(0, k - 6), k)) expect(holds(lighter), lighter.name).toBe(false);
    }
  });

  it('never picks one that the engine finds short, however close the formula comes to the limit', () => {
    for (const ends of ENDS) for (const place of Object.keys(PLACES) as Place[]) for (const over of [1.00011, 1.0005, 1.0015]) {
      const section = sections[12], needed = PLACES[place], at = (length: number) => beam({ ends, length, carried: 2, place });
      let low = 0.5, high = 60;
      for (let k = 0; k < 60; k++) { const mid = (low + high) / 2; if (handbook(at(mid), section)[0] > needed * over) low = mid; else high = mid; }
      const pick = pickQuiet(engine, at(low), sections);
      if (pick) expect(vibrate(engine, at(low), pick).modes[0].frequency, `${ends} ${pick.name}`).toBeGreaterThanOrEqual(needed);
    }
  });

  it('says that none does instead of offering the largest', () => {
    expect(pickQuiet(engine, beam({ length: 25, carried: 50, place: 'gym' }), sections)).toBeNull();
    expect(STEEL.ec3.beam.fy).toBe(235);
  });
});
