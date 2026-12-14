import { describe, expect, it } from 'vitest';
import pendulum from '../../../../../../research/case-studies/burland-2003/reference-results/pendulum.json';
import { analyse, benchmark, closedForm, defaults, editorModel, equilibrium, geometry, layout, loadFactor, presetOf, replay, replayAnalysis, wire } from '../case';

const close = (a: number[], b: number[], tol: number) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(tol));

describe('Leaning Tower of Pisa (Burland, Jamiolkowski and Viggiani 2003)', () => {
  it('builds the native test’s model: ten springs that give k_alpha exactly, a pinned base, the weight at the centre of gravity', () => {
    const p = defaults();
    const { input, layout: l } = wire(p);
    expect(Object.keys(input.nodes)).toHaveLength(13 + 7);
    const springs = Object.values(input.supports).filter((s) => s.type === 'spring') as { nodeId: number; ky: number }[];
    expect(springs).toHaveLength(10);
    const ka = springs.reduce((s, sp) => s + sp.ky * input.nodes[sp.nodeId].x ** 2, 0);
    expect(ka / p.ka).toBeCloseTo(1, 9);
    expect(input.loads).toEqual([{ type: 'nodal', data: { nodeId: l.cgNode, fx: 0, fz: -p.weight, my: 0 } }]);
    expect(Math.hypot(input.nodes[l.cgNode].x, input.nodes[l.cgNode].z)).toBeCloseTo(p.cg, 9);
    const lowered = wire({ ...p, lowering: 0.05 }).input.loads;
    expect(lowered[1].data.nodeId).toBe(l.springNodes[benchmark.extraction.strip]);
    expect(input.nodes[lowered[1].data.nodeId].x).toBeLessThan(0);
  });

  it('solves in the browser engine what the native test solved for the replay', async () => {
    for (const k of [0, 11, replay.steps.length - 1]) {
      const step = replay.steps[k];
      const s = await equilibrium({ ...defaults(), weight: step.weight });
      expect(s).not.toBeNull();
      expect(Math.abs(s!.tiltDeg - step.tiltDeg)).toBeLessThan(1e-6);
      close(s!.ux, step.ux, 1e-6);
      close(s!.uz, step.uz, 1e-6);
      close(s!.moment, step.moment, 1e-2);
    }
  });

  it('agrees with the closed-form pendulum and with the paper’s factors of safety', async () => {
    for (const c of pendulum.cases.filter((c) => c.leanDeg === 0.5 && c.weight === benchmark.tower.weight && c.centreOfGravity === benchmark.tower.centreOfGravity)) {
      const p = { ...defaults(), ka: benchmark.stiffness[c.stiffness as keyof typeof benchmark.stiffness], leanDeg: c.leanDeg };
      expect(Math.abs((await loadFactor(p)) / c.lambda - 1)).toBeLessThan(1e-4);
      if (c.lambda > 1) {
        const s = await equilibrium(p);
        expect(Math.abs(s!.tiltDeg - c.tiltDeg!) / (c.tiltDeg! - c.leanDeg)).toBeLessThan(1e-3);
        expect(Math.abs(closedForm(p)! - c.tiltDeg!)).toBeLessThan(1e-9);
        expect(Math.abs(closedForm({ ...p, lowering: c.lowering! })! - c.loweredTiltDeg!)).toBeLessThan(1e-9);
        const lowered = await equilibrium({ ...p, lowering: c.lowering! });
        const change = c.loweredTiltDeg! - c.tiltDeg!;
        expect(Math.abs(lowered!.tiltDeg - s!.tiltDeg - change) / Math.abs(change)).toBeLessThan(3e-3);
      } else {
        expect(await equilibrium(p)).toBeNull();
      }
    }
    expect(await loadFactor({ ...defaults(), leanDeg: 0 })).toBeCloseTo(1.116, 3);
  });

  it('reports no equilibrium on the Winkler springs, and an unbounded rise towards the critical weight', async () => {
    const soft = await analyse({ ...defaults(), ka: benchmark.stiffness.winkler });
    expect(soft.factor).toBeLessThan(1);
    expect(soft.state).toBeNull();
    const r = await analyse(defaults());
    expect(r.curve.length).toBeGreaterThan(10);
    for (let i = 1; i < r.curve.length; i++) expect(r.curve[i][1]).toBeGreaterThan(r.curve[i - 1][1]);
    expect(r.curve.at(-1)![0]).toBeLessThan(r.factor * benchmark.tower.weight / 1000);
    const north = await analyse({ ...defaults(), leanDeg: 0, lowering: 0.1 });
    expect(north.state!.tiltDeg).toBeLessThan(0);
    expect(north.curve.every(([, tilt]) => tilt < 0 && Math.abs(tilt) <= 9)).toBe(true);
  });

  it('draws the replay, matches presets and opens in Basic 2D with the same springs', () => {
    const a = replayAnalysis();
    const g = geometry(a.params, a.state);
    const l = layout(a.params.cg, a.params.leanDeg);
    expect(g.cells.length / 2).toBe(l.chain.length + 10);
    expect(g.displacement).toHaveLength(g.xy.length);
    expect(presetOf(benchmark.stiffness.counterweight)).toBe('counterweight');
    expect(presetOf(1234)).toBeNull();
    const m = editorModel(defaults(), { model: 'm', load: 'w', material: 'r', section: 's' });
    expect(m.m).toBe('2d');
    expect(m.s.filter((s) => s[2] === 'spring')).toHaveLength(10);
    expect(m.l[0].data.fy).toBe(-benchmark.tower.weight);
    expect(m.sw).toMatchObject({ resultsSchemaVersion: 1, analyses: [] });
  });
});
