import { describe, expect, it } from 'vitest';
import validation from '../../../../../../research/case-studies/billah-1991/VALIDATION.json';
import { B, benchmark, COLLAPSE_WIND, criticalRatio, criticalWind, deform, editorModel, figure3Hz, MODES, paper, reference, replayTorsion, shedding, simulate, totalDamping } from '../case';
import { quarterRotation, torsion, wire, type Engine } from '../modes';

async function engine(): Promise<Engine> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Engine;
}

describe('Tacoma Narrows, self-excited torsional flutter (Billah and Scanlan 1991)', () => {
  it('builds the native test’s bridge: dead load, prestrain of every cable and hanger, the case’s supports', () => {
    const input = wire(1);
    expect(Object.keys(input.nodes)).toHaveLength(benchmark.nodes.length);
    expect(Object.keys(input.elements)).toHaveLength(benchmark.elements.length);
    expect(input.loads).toHaveLength(benchmark.deadLoad.length + benchmark.prestrain.dtUniform.length);
    const weight = benchmark.deadLoad.reduce((s, [, fz]) => s - fz, 0);
    const span = benchmark.geometry.span + 2 * benchmark.geometry.side;
    expect(weight / span / 9.81).toBeCloseTo(benchmark.mass.total, 9);
    expect(Object.values(input.sections).find((s) => s.id === benchmark.sections.girder.id)!.j).toBe(benchmark.sections.girder.j);
    expect(Object.values(wire(1000).sections).find((s) => s.id === benchmark.sections.girder.id)!.j).toBeCloseTo(1000 * benchmark.sections.girder.j, 15);
  });

  it('finds in the browser engine the 1-NT mode the native test found', async () => {
    const start = benchmark.nodes.flatMap(([, x, y]) => [0, 0, Math.abs(x) <= benchmark.geometry.span / 2 ? Math.sign(y) * Math.sin((2 * Math.PI * x) / benchmark.geometry.span) : 0]);
    const t = torsion(await engine(), 1, start, { tolerance: 1e-9, maxIterations: 40 });
    const native = replayTorsion();
    expect(Math.abs(t.hz - native.hz) / native.hz).toBeLessThan(1e-5);
    expect(t.hz).toBeCloseTo(validation.observations.torsion1NT.hz, 5);
    expect(quarterRotation(t.shape)).toBeCloseTo(1, 12);
    const top = Math.max(...native.shape.map(Math.abs));
    t.shape.forEach((v, k) => expect(Math.abs(v - native.shape[k])).toBeLessThan(2e-3 * top));
  }, 120_000);

  it('raises the torsional frequency with the deck’s torsional constant, from a warm start', async () => {
    const t = torsion(await engine(), 2e4, replayTorsion().shape, { tolerance: 1e-6 });
    expect(t.hz).toBeGreaterThan(replayTorsion().hz * 1.2);
    expect(t.iterations).toBeLessThan(30);
  }, 120_000);

  it('reads Fig. 4 and Eq. (6) as reference.py does', () => {
    for (const row of reference.aeroelastic.table1) {
      expect(criticalRatio(row.zeta)).toBeCloseTo(row.ratio, 6);
      expect(totalDamping(row.zeta, row.ratio * 0.2 * B, 0.2)).toBeCloseTo(0, 7);
    }
    expect(totalDamping(0.005, 0, 0.2)).toBe(0.005);
    expect(totalDamping(0.005, 7 * 0.2 * B, 0.2)).toBeNull();
    expect(criticalWind(0.005, 0.2)! / 0.44704).toBeCloseTo((reference.aeroelastic.table1[1].mph * B) / (39 * 0.3048), 3);
    expect(shedding(COLLAPSE_WIND)).toBeCloseTo(reference.strouhal.sheddingHz, 6);
  });

  it('integrates the modal equation: the amplitude grows as exp(-zeta_total omega t) above the critical wind and decays below it', () => {
    const hz = replayTorsion().hz;
    const above = simulate(0.005, 5 * hz * B, hz, 0.5, 240, 0.02, 0.04)!;
    expect(above.damping).toBeLessThan(0);
    const omega = 2 * Math.PI * hz;
    const tail = above.alpha.slice(-Math.ceil(1 / hz / 0.04));
    const peak = tail.reduce((k, v, i) => (Math.abs(v) > Math.abs(tail[k]) ? i : k), 0);
    const time = above.t[above.t.length - tail.length + peak];
    const ratio = Math.abs(tail[peak]) / (0.5 * Math.exp(-above.damping * omega * time));
    expect(ratio).toBeGreaterThan(0.99);
    expect(ratio).toBeLessThan(1.01);
    const below = simulate(0.005, 2 * hz * B, hz)!;
    expect(below.damping).toBeGreaterThan(0);
    expect(Math.max(...below.alpha.slice(-30).map(Math.abs))).toBeLessThan(0.5);
  });

  it('carries the native modes and the paper’s Fig. 3 frequencies for every vertical mode', () => {
    expect(MODES.map((m) => m.name)).toEqual(['1-NT', '0-NV', '1-NV', '2-NV', '3-NV', '4-NV']);
    for (const m of MODES) {
      expect(m.shape).toHaveLength(3 * benchmark.nodes.length);
      expect(figure3Hz(m.name)).not.toBeNull();
    }
    expect(figure3Hz('1-NT')).toBeCloseTo(paper.torsionalFrequencyHz.value, 2);
    const d = deform(replayTorsion().shape, 0.1);
    expect(d.inPlane).toHaveLength(2 * benchmark.nodes.length);
  });

  it('exports the bridge to Professional with its dead load and prestrain in one case', () => {
    const m = editorModel(1, { model: 'm', load: 'Dead', material: 'Steel', sections: {} });
    expect(m.m).toBe('pro');
    expect(m.sw.analyses).toEqual([]);
    expect(m.e).toHaveLength(benchmark.elements.length);
    expect(m.l).toHaveLength(benchmark.deadLoad.length + benchmark.prestrain.dtUniform.length);
    expect(m.l.every((l) => l.data.caseId === 1)).toBe(true);
    const strains = m.l.filter((l) => l.type === 'thermal').map((l) => (l.data as { strain: number }).strain);
    expect(Math.min(...strains)).toBeLessThan(-1e-3);
  });
});
