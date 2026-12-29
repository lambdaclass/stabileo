import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/cross-1932/reference-results/reference.json';
import {
  benchmark, buildCross, gauss, buildPilkey, convergedAt, crossDefaults, crossEnds, CYCLES, defaults, distribute, editorModel, externals, geometry, largestDifference,
  paper, replay, replayRun, restraint, run, SCHEMES, solveState, stateEnds, swayCorrection, tableEntry, toCw, type Ends, type Wasm,
} from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const worst = (a: Ends, b: Record<string, number[]>) => Math.max(...Object.keys(b).filter((k) => k in a).flatMap((k) => [Math.abs(a[k][0] - b[k][0]), Math.abs(a[k][1] - b[k][1])]));

describe('Cross (1932), moment distribution against the engine', () => {
  it('builds the frames exactly as model.py wrote them for the native test', () => {
    for (const [b, data] of [[buildCross(crossDefaults()), benchmark.cross], [buildPilkey(0), benchmark.pilkey]] as const) {
      expect(b.nodes).toEqual(data.nodes);
      expect(b.elements).toEqual(data.elements);
      expect(b.loads).toEqual(data.loads);
      expect(b.joints).toEqual(data.joints);
      for (const m of data.members) {
        const ours = b.members.find((x) => x.name === m.name)!;
        expect(ours.i).toBeCloseTo(m.i, 15);
        expect(b.chains[m.name].nodes).toEqual((data.chains as Record<string, { nodes: number[] }>)[m.name].nodes);
      }
    }
  });

  it('distributes the moments exactly as the Python reference does, and reproduces Table 1 within its two-decimal arithmetic', async () => {
    const w = await engine();
    const b = buildCross(crossDefaults());
    const locked = solveState(w, b, { theta: {}, delta: [] });
    const fem = toCw(locked, b);
    const rows = distribute(b, fem, externals(b, locked), 'simultaneous', CYCLES);
    rows.forEach((r, k) => {
      expect(worst(crossEnds(r.held), reference.cross.simultaneous[k].held)).toBeLessThan(1e-9);
      expect(Math.abs(r.unbalance - reference.cross.simultaneous[k].unbalance)).toBeLessThan(1e-8);
    });
    for (const [name, order] of [['left', 'forward'], ['right', 'backward'], ['largest', 'largest']] as const) {
      const seq = distribute(b, fem, externals(b, locked), order, CYCLES);
      seq.forEach((r, k) => expect(worst(crossEnds(r.held), reference.cross.sequential[name][k].held)).toBeLessThan(1e-9));
    }
    paper.table1.values.forEach((column, c) => {
      paper.table1.rows.forEach((key, k) => expect(Math.abs(tableEntry(b, crossEnds(rows[c + 1].balanced!), key) - column[k])).toBeLessThan(0.06));
    });
  });

  it('solves in the browser engine the frames the native test solved, cycle by cycle', async () => {
    const w = await engine();
    const live = run(w, defaults());
    const recorded = replayRun();
    live.states.forEach((s, k) => expect(largestDifference(s, recorded.states[k])).toBeLessThan(6e-5));
    expect(largestDifference(live.exact, recorded.exact)).toBeLessThan(6e-5);
    expect(worst(stateEnds(live.exact, live.built), reference.cross.exact)).toBeLessThan(1e-9);
    live.rows.forEach((r, k) => expect(worst(stateEnds(live.states[k], live.built), Object.fromEntries(Object.entries(crossEnds(r.held)).map(([n, v]) => [n, v])))).toBeLessThan(1e-8));
    expect(convergedAt(live)).toBeGreaterThan(5);
    expect(convergedAt(live)).toBeLessThanOrEqual(CYCLES);
    expect(live.convergence.largest[4]).toBeLessThan(live.convergence.simultaneous[4]);
  });

  it('corrects Pilkey’s bent for sway: the distribution with the floor cases mixed meets the engine’s free bent', async () => {
    const w = await engine();
    const live = run(w, { ...defaults(), frame: 'pilkey' });
    const p = live.pilkey!;
    expect(worst(stateEnds(p.held, live.built), reference.pilkey.heldExact)).toBeLessThan(1e-9);
    expect(worst(stateEnds(p.free, live.built), reference.pilkey.swayExact)).toBeLessThan(1e-2);
    expect(largestDifference(p.corrected[CYCLES], p.free)).toBeLessThan(0.5);
    expect(largestDifference(p.held, { moments: replay.pilkey.held.moments, shape: [] } as never)).toBeLessThan(6e-5);
    const c = swayCorrection(live.built, toCw(live.locked, live.built), 'simultaneous', 30);
    expect(worst(crossEnds(c.final), reference.pilkey.correction.final)).toBeLessThan(1e-8);
    expect(restraint(live.built, toCw(p.held, live.built)).map((v) => Math.abs(v))).toEqual(reference.pilkey.restraint.map((v) => expect.closeTo(Math.abs(v), 5)));
    for (const s of SCHEMES) expect(run(w, { ...defaults(), frame: 'pilkey', scheme: s }).pilkey!.corrected[CYCLES]).toBeTruthy();
  });

  it('solves the floor equations of any size and refuses a singular one', () => {
    const x = gauss([[2, 1, 0], [1, 3, 1], [0, 1, 4]], [3, 5, 5]);
    x.forEach((v) => expect(v).toBeCloseTo(1, 12));
    expect(() => gauss([[1, 2], [2, 4]], [1, 2])).toThrow('singular');
  });

  it('draws the moment diagram on the tension side and exports the frame to the editor', () => {
    const r = replayRun();
    const g = geometry(r.built, r.exact, 100, 0.01);
    expect(g.xy.length / 2).toBe(g.values.length);
    expect(g.displacement.length).toBe(g.xy.length);
    const cd = r.built.chains.CD.nodes;
    const mid = r.exact.moments.CD[2];
    expect(mid).toBeGreaterThan(0);
    const k = r.built.members.slice(0, 2).reduce((s, m) => s + 2 * r.built.chains[m.name].nodes.length, 0) + 2 * 2 + 1;
    expect(g.xy[2 * k + 1]).toBeLessThan(r.built.nodes[cd[2] - 1][2]);
    const model = editorModel(r.built, { model: 'm', load: 'l', material: 'mt', section: 's' });
    expect(model.e).toHaveLength(7);
    expect(model.l).toHaveLength(6);
    expect(model.s).toHaveLength(7);
  });
});
