import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { CODES, STEEL, loadSections, type Section } from '../kit/catalog';
import { WORKING, pickSection } from '../beam/pick';
import { solveBeam } from '../beam/solve';
import { handbook } from '../span/formula';
import { reachOf } from '../span/reach';
import { LENGTH, beamOf, defaultState, settle, stretch, type SpanId, type SpanState } from '../span/state';

const IDS: SpanId[] = ['simply-supported-beam', 'cantilever-beam'];
let sections: Section[];
beforeAll(async () => { await engine.initSolver(); sections = [...await loadSections('ec3', 'beam')].sort((a, b) => a.mass - b.mass); });
const near = (a: number, b: number, relative: number, absolute = 1e-9) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b) + absolute);
const finish = <T,>(steps: Generator<void, T>) => { let step = steps.next(); while (!step.done) step = steps.next(); return step.value; };
const span = (id: SpanId, over: Partial<SpanState> = {}): SpanState => settle({ ...defaultState(id, 'ec3'), points: [], ...over });

describe('the handbook formulas', () => {
  it.each(IDS)('%s: agree with the engine for an even load and for a point load anywhere', (id) => {
    const section = sections[12], ei = STEEL.ec3.beam.e * 1000 * section.i;
    for (const length of [1, 2.5, 7.5]) for (const at of [null, 0, 0.13, 0.5, 0.71, 1]) {
      const s = span(id, at === null ? { length, load: 7 } : { length, load: 0, points: [{ x: at * length, p: 31 }] });
      const r = solveBeam(engine, beamOf(id, s), section), lines = handbook(id, s, ei)!;
      const [m, v, d] = lines.map(l => l.value);
      near(Math.abs(r.peak.v), m, 1e-7, 1e-7); near(Math.abs(r.shearPeak.v), v, 1e-7, 1e-7); near(Math.abs(r.sag.v), d, 2e-3, 1e-9);
    }
  });

  it('add up every load of a cantilever', () => {
    const section = sections[12], s = span('cantilever-beam', { length: 3.2, load: 4, points: [{ x: 3.2, p: 6 }, { x: 1.1, p: 9 }, { x: 0, p: 50 }] });
    const r = solveBeam(engine, beamOf('cantilever-beam', s), section), [m, v, d] = handbook('cantilever-beam', s, STEEL.ec3.beam.e * 1000 * section.i)!;
    near(Math.abs(r.peak.v), m.value, 1e-7); near(Math.abs(r.shearPeak.v), v.value, 1e-7); near(Math.abs(r.sag.v), d.value, 2e-3);
    expect(m.text).toBe('q·L² ÷ 2 + Σ P·a');
  });

  it('are kept for one load on two supports', () => {
    expect(handbook('simply-supported-beam', span('simply-supported-beam', { load: 5, points: [{ x: 1, p: 2 }] }), 1000)).toBeNull();
    expect(handbook('simply-supported-beam', span('simply-supported-beam', { load: 0 }), 1000)).toBeNull();
    expect(handbook('cantilever-beam', span('cantilever-beam', { load: 5, points: [{ x: 1, p: 0 }] }), 1000)).toHaveLength(3);
  });
});

describe('the wall of a cantilever', () => {
  it('takes all the load and its moment', () => {
    const s = span('cantilever-beam', { length: 3, load: 4, points: [{ x: 3, p: 6 }, { x: 1, p: 2 }] }), r = solveBeam(engine, beamOf('cantilever-beam', s), sections[5]);
    expect(r.reactions).toHaveLength(1);
    near(r.reactions[0].r, 12 + 8, 1e-9); near(Math.abs(r.reactions[0].m), 18 + 18 + 2, 1e-9);
    near(r.sagLimit, 3 / 150, 1e-12);
  });
});

describe('how far a profile reaches', () => {
  it.each(IDS)('%s: at the length it gives the beam is at its limit, and past it the beam does not hold', (id) => {
    for (const over of [{ load: 12 }, { load: 0, points: [{ x: LENGTH[id][0] * 0.8, p: 25 }], length: LENGTH[id][0] }, { load: 3, points: [{ x: 0.5, p: 9 }], length: 1 }]) {
      const s = span(id, over), section = sections[8], reach = finish(reachOf(engine, id, s, section));
      expect(reach.longest).toBeGreaterThan(LENGTH[id][0]); expect(reach.longest).toBeLessThan(LENGTH[id][1]);
      const use = (length: number) => { const r = solveBeam(engine, beamOf(id, stretch(s, length)), section); return Math.max(r.stress / (WORKING * STEEL.ec3.beam.fy), r.sagUse); };
      near(use(reach.longest!), 1, 2e-3);
      expect(use(reach.longest! * 1.02)).toBeGreaterThan(1);
      reach.points.forEach((p, k) => { if (k) expect(Math.max(p.bending, p.sag)).toBeGreaterThan(Math.max(reach.points[k - 1].bending, reach.points[k - 1].sag)); });
    }
  });

  it('says so when it holds at every length, at none, or carries nothing', () => {
    const id = 'simply-supported-beam', heavy = sections[sections.length - 1];
    expect(finish(reachOf(engine, id, span(id, { load: 0.5 }), heavy)).longest).toBe(LENGTH[id][1]);
    expect(finish(reachOf(engine, id, span(id, { load: 0, points: [{ x: 3, p: 500 }] }), sections[0])).longest).toBe(0);
    expect(finish(reachOf(engine, id, span(id, { load: 0 }), heavy)).longest).toBeNull();
  });

  it.each(CODES)('%s: the profile it picks reaches at least as far as the beam, and the lighter one does not', async (code) => {
    const all = [...await loadSections(code, 'beam')].sort((a, b) => a.mass - b.mass);
    for (const id of IDS) {
      const s = { ...defaultState(id, code) }, beam = beamOf(id, s), pick = pickSection(beam, solveBeam(engine, beam, all[0]), all[0], all)!;
      expect(finish(reachOf(engine, id, s, pick)).longest).toBeGreaterThanOrEqual(s.length - 1e-3);
      const k = all.indexOf(pick);
      expect(k).toBeGreaterThan(0);
      expect(finish(reachOf(engine, id, s, all[k - 1])).longest).toBeLessThan(s.length);
    }
  });
});
