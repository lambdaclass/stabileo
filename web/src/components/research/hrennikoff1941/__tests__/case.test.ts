import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/hrennikoff-1941/reference-results/closed-form.json';
import validation from '../../../../../../research/benchmarks/hrennikoff-1941/VALIDATION.json';
import { benchmark, editorModel, exactTip, framework, input, precomputed, tipOf, type Mesh, type Result } from '../case';

describe('Hrennikoff 1941 case', () => {
  it('uses the elasticity solution of the reference script, with nu = 1/3', () => {
    expect(benchmark.beam.nu).toBeCloseTo(1 / 3, 15);
    expect(exactTip).toBeCloseTo(closed.tipDeflection, 14);
  });

  it('sizes the framework from the energy equivalence and stores the plate area', () => {
    const mesh: Mesh = [20, 4];
    const { bars, a } = framework(mesh);
    expect(bars).toHaveLength(21 * 4 + 5 * 20 + 2 * 20 * 4);
    const t = benchmark.beam.thickness;
    const sides = bars.filter((b) => Math.abs(b[2] - 0.75 * a * t) < 1e-15);
    const halves = bars.filter((b) => Math.abs(b[2] - 0.375 * a * t) < 1e-15);
    const diagonals = bars.filter((b) => Math.abs(b[2] - ((3 * Math.SQRT2) / 8) * a * t) < 1e-15);
    expect(sides.length + halves.length + diagonals.length).toBe(bars.length);
    expect(halves).toHaveLength(2 * 20 + 2 * 4);
    const model = input(mesh);
    expect([...model.elements.values()].every((e) => e.type === 'truss')).toBe(true);
    expect(model.loads.reduce((s, l) => s + (l as { data: { fz: number } }).data.fz, 0)).toBeCloseTo(benchmark.beam.load, 10);
  });

  it('ships the four frameworks of the evidence, each below the exact tip and converging', () => {
    const frames = precomputed.frames as Result[];
    expect(frames.map((f) => [f.nx, f.ny])).toEqual(benchmark.meshes);
    const tips = frames.map(tipOf);
    tips.forEach((t, i) => expect(t).toBeCloseTo(validation.observations.meshes[i].tip, 12));
    tips.forEach((t, i) => { expect(t).toBeLessThan(exactTip); if (i) expect(t).toBeGreaterThan(tips[i - 1]); });
  });

  it('opens in the editor as a loaded 2D truss', () => {
    const m = editorModel([5, 1], 'Framework', 'Load');
    expect(m.m).toBe('2d');
    expect(m.dp).toBe('xy');
    expect(m.e.every((e) => e[1] === 1)).toBe(true);
    expect(m.l.reduce((s, l) => s + l.data.fy, 0)).toBeCloseTo(benchmark.beam.load, 10);
  });
});
