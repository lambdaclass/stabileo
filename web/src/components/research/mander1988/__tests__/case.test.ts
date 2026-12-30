import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/mander-1988/reference-results/reference.json';
import {
  benchmark, column, compressiveMeridian, concreteStress, confinement, columnInput, curve, defaults, eq29, fibreRatios, fig4Curves, paper, replay, replayRun,
  SectionSolver, SHAPES, steelStress, strengthRatio, VARIANTS, type Shape, type Wasm,
} from '../case';
import { MANDER } from '../../../../lib/concrete/mander';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);

describe('Mander, Priestley and Park (1988), the confinement model in the page', () => {
  it('works with the constants of the paper and the surface fitted to its Fig. 4', () => {
    const { ecCoefficient, epsCo, peakStrainFactor, eq29: { a, b, c, d } } = paper.equations;
    expect(MANDER).toMatchObject({ ecCoefficient, epsCo, peakStrainFactor, eq29: { a, b, c, d }, spalling: benchmark.spallingStrain, surface: { b0: benchmark.surface.b0, b1: benchmark.surface.b1 } });
  });

  it('takes the compressive meridian from Eq. 29 and reproduces Eq. 29 for equal pressures', () => {
    const m = compressiveMeridian();
    expect(m.a0).toBeCloseTo(benchmark.surface.a0, 11);
    expect(m.a1).toBeCloseTo(benchmark.surface.a1, 11);
    expect(m.a2).toBeCloseTo(benchmark.surface.a2, 11);
    for (let k = 0; k <= 30; k++) expect(Math.abs(strengthRatio(k / 100, k / 100) - eq29(k / 100))).toBeLessThan(1e-12);
  });

  it('gives the worked example of p. 1812 and stays within the reading of every curve of Fig. 4', () => {
    const ex = paper.fig4Example;
    expect(Math.abs(strengthRatio(ex.smaller / ex.fco, ex.larger / ex.fco) - ex.ratio)).toBeLessThan(0.005);
    let worst = 0;
    for (const [l1, pts] of Object.entries(paper.fig4.families)) for (const [l2, read] of pts) worst = Math.max(worst, Math.abs(strengthRatio(Number(l1), l2) - read));
    expect(worst).toBeLessThan(paper.fig4.readingUncertainty);
    expect(Math.abs(worst - benchmark.fig4.familiesDifference)).toBeLessThan(1e-9);
    const curves = fig4Curves([0, 0.1]);
    expect(curves[1].points[0]).toEqual([0.1, strengthRatio(0.1, 0.1)]);
  });

  it.each(SHAPES)('computes the %s column exactly as model.py wrote it for the native test', (shape: Shape) => {
    const data = benchmark.cases[shape];
    const col = column(defaults(shape));
    expect(columnInput(defaults(shape))).toEqual(data.input);
    for (const [k, v] of Object.entries(data.confinement)) {
      const ours = (col.conf as unknown as Record<string, number | number[]>)[k];
      if (Array.isArray(v)) (v as number[]).forEach((x, i) => expect(rel((ours as number[])[i], x)).toBeLessThan(1e-10));
      else expect(rel(ours as number, v as number)).toBeLessThan(1e-10);
    }
    expect(col.section.fibers.length).toBe(data.fibers.length);
    col.section.fibers.forEach((f, i) => f.forEach((x, j) => expect(Math.abs(x - data.fibers[i][j])).toBeLessThan(1e-12)));
    for (const v of VARIANTS) {
      const want = data.materials[v] as unknown as Record<string, number | string>[];
      col.mats[v].forEach((m, i) => {
        for (const [key, x] of Object.entries(want[i])) {
          if (typeof x === 'number') expect(rel(m[key] as number, x)).toBeLessThan(1e-10);
          else expect(m[key]).toBe(x);
        }
      });
    }
    expect(rel(col.rotationalSpring, data.rotationalSpring)).toBeLessThan(1e-10);
    expect(rel(col.axialSpring, data.axialSpring)).toBeLessThan(1e-10);
  });

  it('evaluates the curves as reference.py does', () => {
    for (const shape of SHAPES) {
      const col = column(defaults(shape));
      const samples = reference.cases[shape].curve;
      samples.strains.forEach((e, k) => {
        expect(Math.abs(concreteStress(col.mats.confined[0], -e) - samples.core[k])).toBeLessThan(1e-8);
        expect(Math.abs(concreteStress(col.mats.confined[1], -e) - samples.cover[k])).toBeLessThan(1e-8);
      });
    }
    expect(steelStress(0.001)).toBeCloseTo(200, 9);
    expect(steelStress(-0.01)).toBeCloseTo(-(420 + 0.01 * 200000 * (0.01 - 0.0021)), 9);
  });

  it('changes ke, the pressures and the strength with the spacing of the transverse steel', () => {
    const tight = confinement(columnInput({ ...defaults('circular'), spacing: 50 }));
    const loose = confinement(columnInput({ ...defaults('circular'), spacing: 150 }));
    expect(tight.ke).toBeGreaterThan(loose.ke);
    expect(tight.fcc).toBeGreaterThan(loose.fcc);
    expect(tight.epsCU).toBeGreaterThan(loose.epsCU);
    const hoops = confinement(columnInput({ ...defaults('circular'), transverse: 'hoops' }));
    expect(hoops.ke).toBeLessThan(confinement(columnInput(defaults('circular'))).ke);
    const rect = confinement(columnInput(defaults('rectangular')));
    expect(rect.pressures[0]).toBeLessThan(rect.pressures[1]);
  });
});

describe('Mander (1988), the columns in the browser engine', () => {
  it.each(SHAPES)('solves the %s column at the reference curvatures as the native test did', async (shape: Shape) => {
    const w = await engine();
    const col = column(defaults(shape));
    const recorded = replay.columns[shape];
    for (const v of ['confined'] as const) {
      const solver = new SectionSolver(w, col, v);
      let x = solver.startGuess();
      let prev = 0;
      const peak = reference.cases[shape][v].peakMoment;
      reference.cases[shape][v].points.forEach((pt, k) => {
        const r = solver.atCurvature(pt.phi, [x[0], x[1] + (pt.phi - prev) * solver.rotationalShare()]);
        x = r.x;
        prev = pt.phi;
        expect(Math.abs(r.s.moment - pt.moment) / peak).toBeLessThan(1e-6);
        expect(Math.abs(r.s.moment - recorded[v].points[k][1])).toBeLessThan(2e-3);
      });
    }
  });

  it('finds first hoop fracture and the curve live, as the reference marched to it', async () => {
    const w = await engine();
    const col = column(defaults('circular'));
    const t0 = performance.now();
    const c = await curve(w, col, 'confined');
    const elapsed = performance.now() - t0;
    expect(c).not.toBeNull();
    expect(c!.end).toBe('limit');
    expect(c!.points).toHaveLength(40);
    const ref = reference.cases.circular.confined;
    expect(rel(c!.points[39].phi, ref.phiU)).toBeLessThan(1e-6);
    c!.points.forEach((s, k) => expect(Math.abs(s.moment - ref.points[k].moment) / ref.peakMoment).toBeLessThan(1e-5));
    expect(rel(c!.phiY!, ref.phiY)).toBeLessThan(1e-6);
    expect(elapsed).toBeLessThan(20000);
    const ratios = fibreRatios(col, 'confined', c!.points[39]);
    const concrete = ratios.filter((_, i) => col.section.fibers[i][3] !== 2);
    const steel = ratios.filter((_, i) => col.section.fibers[i][3] === 2);
    expect(Math.min(...concrete)).toBeGreaterThanOrEqual(-1 - 1e-12);
    expect(Math.max(...concrete)).toBe(0);
    expect(Math.max(...steel)).toBeGreaterThan(1);
    expect(Math.min(...steel)).toBeLessThan(-1);
  });

  it('replays the native run with its first yield', () => {
    const run = replayRun('circular');
    expect(run.curves.confined.points).toHaveLength(40);
    expect(rel(run.curves.confined.phiY!, reference.cases.circular.confined.phiY)).toBeLessThan(1e-6);
  });
});
