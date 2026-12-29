import { beforeAll, describe, expect, it } from 'vitest';
import * as engine from '../../../../lib/engine/wasm-solver';
import { CODES, STEEL, loadSections, type Section } from '../kit/catalog';
import { buckled, columnModel, euler, pickColumn, strengthCurve, strengths, SLENDER } from '../column/solve';
import { ENDS, defaultState, designForce, settle, withForce, type ColumnState } from '../column/state';

let tubes: Section[];
beforeAll(async () => { await engine.initSolver(); tubes = [...await loadSections('ec3', 'square')].sort((a, b) => a.mass - b.mass); });
const near = (a: number, b: number, relative: number) => expect(Math.abs(a - b), `${a} against ${b}`).toBeLessThanOrEqual(relative * Math.abs(b));
const column = (over: Partial<ColumnState> = {}): ColumnState => settle({ ...defaultState('ec3'), ...over });

describe('how it buckles', () => {
  it('the four classic columns buckle as hinged ones of 1, 0.699, 0.5 and 2 times their height', () => {
    for (const [ends, length] of [['pinned', 1], ['fixedPinned', 0.6992], ['fixed', 0.5], ['flagpole', 2]] as const) near(buckled(engine, ends, 0).length, length, 1e-3);
  });

  it('a brace at mid-height halves the length of a hinged column; at the top of a flagpole it makes a fixed and hinged one', () => {
    near(buckled(engine, 'pinned', 0.5).length, 0.5, 1e-3);
    near(buckled(engine, 'flagpole', 1).length, 0.6992, 1e-3);
  });

  /** Both spans turn alike over the brace: 1/a − k·cot(ka) + 1/b − k·cot(kb) = 0, with a + b = 1. */
  it('agrees with the exact equation of a hinged column braced anywhere', () => {
    for (const a of [0.2, 0.35, 0.45, 0.7]) {
      const b = 1 - a, equation = (k: number) => Math.sin(k * a) * Math.sin(k * b) / (a * b) - k * Math.sin(k);
      let low = Math.PI / Math.max(a, b), high = 2 * Math.PI;
      expect(equation(low)).toBeGreaterThan(0); expect(equation(high)).toBeLessThan(0);
      for (let j = 0; j < 80; j++) { const m = (low + high) / 2; if (equation(m) > 0) low = m; else high = m; }
      near(Math.PI / buckled(engine, 'pinned', a).length, low, 1e-3);
    }
  });

  it('no brace makes it weaker, and the shape is still where it is held', () => {
    for (const ends of ENDS) {
      const free = buckled(engine, ends, 0).length;
      for (const brace of [0.1, 0.3, 0.5, 0.8, ...(ends === 'flagpole' ? [1] : [])]) {
        const b = buckled(engine, ends, brace);
        expect(b.length, `${ends} ${brace}`).toBeLessThanOrEqual(free * (1 + 1e-6));
        expect(Math.abs(b.shape.find(([h]) => Math.abs(h - brace) < 1e-9)![1])).toBeLessThan(1e-9);
        expect(Math.abs(b.shape[0][1])).toBe(0);
        expect(Math.max(...b.shape.map(p => Math.abs(p[1])))).toBeCloseTo(1, 4);
      }
    }
  });

  it('depends on neither its height nor its tube', () => {
    const s = column({ height: 9, ends: 'fixedPinned', brace: 0.4 }), tube = tubes[9], ei = STEEL.ec3.square.e * 1000 * tube.i;
    const model = columnModel(s, tube, [], 12), top = model.nodes.size;
    const { modes } = engine.solveBuckling({ ...model, loads: [{ type: 'nodal', data: { nodeId: top, fx: 0, fz: -1, my: 0 } }] }, 1);
    near(Math.PI * Math.sqrt(ei / modes[0].loadFactor) / 9, buckled(engine, 'fixedPinned', 0.4).length, 1e-6);
    near(modes[0].loadFactor, euler(s, tube, 9 * buckled(engine, 'fixedPinned', 0.4).length), 1e-6);
  });
});

describe('strength', () => {
  /** EN 1993-1-1 §6.3.1, curve c, with γM1 = 1. */
  it('Eurocode 3 by hand', () => {
    for (const tube of [tubes[2], tubes[tubes.length - 2]]) for (const length of [1, 3, 6]) {
      const { fy, e } = STEEL.ec3.square, bar = length / tube.r / (Math.PI * Math.sqrt(e / fy)), phi = 0.5 * (1 + 0.49 * (bar - 0.2) + bar * bar);
      const chi = Math.min(1, 1 / (phi + Math.sqrt(phi * phi - bar * bar)));
      near(strengths(engine, column(), [{ section: tube, length }])[0], chi * tube.a * fy * 1000, 1e-6);
    }
  });

  /** AISC 360 §E3. CIRSOC keeps it with 0.85 for a round tube, and 0.80 for a welded square one (CIRSOC 302). */
  it.each([['aisc360', 'square', 0.9], ['aisc360', 'round', 0.9], ['cirsoc301', 'square', 0.8], ['cirsoc301', 'round', 0.85]] as const)('%s by hand, %s', async (code, form, phi) => {
    const { fy, e } = STEEL[code][form], all = await loadSections(code, form);
    for (const tube of [all[3], all[Math.min(20, all.length - 1)]]) for (const length of [1, 3, 6]) {
      const slender = length / tube.r, fe = Math.PI ** 2 * e / slender ** 2, fcr = fy / fe <= 2.25 ? 0.658 ** (fy / fe) * fy : 0.877 * fe;
      near(strengths(engine, column({ code, form }), [{ section: tube, length }])[0], phi * fcr * tube.a * 1000, 2e-3);
    }
  });

  it('falls with the height, under the ideal column and under the strength of the steel', () => {
    for (const code of CODES) {
      const curve = strengthCurve(engine, column({ code }), tubes[8], 1);
      curve.code.forEach(([, n], k) => {
        if (k) expect(n).toBeLessThan(curve.code[k - 1][1] + 1e-9);
        expect(n).toBeLessThan(curve.ideal[k][1]); expect(n).toBeLessThanOrEqual(tubes[8].a * STEEL[code].square.fy * 1000 * (1 + 1e-9));
      });
    }
  });
});

describe('the tube it picks', () => {
  it.each(CODES)('%s: carries the factored force and no lighter one does', async (code) => {
    for (const form of ['round', 'square'] as const) {
      const all = [...await loadSections(code, form)].sort((a, b) => a.mass - b.mass);
      for (const over of [{}, { height: 8, ends: 'flagpole' as const }, { height: 3, dead: 400, live: 300 }, { height: 6, brace: 0.5 }]) {
        const s = column({ code, form, ...over }), pick = pickColumn(engine, s, all)!, length = buckled(engine, s.ends, s.brace).length * s.height;
        const holds = (c: Section) => length / c.r <= SLENDER && strengths(engine, s, [{ section: c, length }])[0] >= designForce(s).n;
        expect(holds(pick), pick.name).toBe(true);
        for (const lighter of all.slice(0, all.indexOf(pick))) expect(holds(lighter), lighter.name).toBe(false);
      }
    }
  });

  it('a brace at mid-height never asks for a heavier tube', () => {
    for (const height of [3, 6, 10]) for (const ends of ENDS) {
      const s = column({ height, ends });
      expect(pickColumn(engine, { ...s, brace: 0.5 }, tubes)?.mass ?? Infinity).toBeLessThanOrEqual(pickColumn(engine, s, tubes)?.mass ?? Infinity);
    }
  });
});

describe('its force', () => {
  it('is the larger combination, and dragging it keeps the share of each load', () => {
    expect(designForce({ dead: 100, live: 50, code: 'aisc360' })).toEqual({ n: 200, factors: [1.2, 1.6] });
    expect(designForce({ dead: 100, live: 0, code: 'aisc360' })).toEqual({ n: 140, factors: [1.4, 0] });
    const s = column({ dead: 100, live: 200 }), moved = { ...s, ...withForce(s, 870) };
    near(designForce(moved).n, 870, 5e-3); near(moved.live / moved.dead, 2, 0.02);
    expect(withForce(column({ dead: 0, live: 0 }), 150)).toEqual({ dead: 0, live: 100 });
  });
});
