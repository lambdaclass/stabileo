import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/turner-1956/reference-results/closed-form.json';
import validation from '../../../../../../research/benchmarks/turner-1956/VALIDATION.json';
import { benchmark, beamTheoryTip, editorModel, exactTip, grid, input, precomputed, tipOf, type Mesh, type Result } from '../case';

describe('Turner 1956 case', () => {
  it('uses the elasticity solution of the reference script', () => {
    expect(exactTip).toBeCloseTo(closed.tipDeflection, 14);
    expect(beamTheoryTip).toBeCloseTo(closed.beamTheory, 14);
    expect(exactTip / beamTheoryTip).toBeGreaterThan(1);
  });

  it('builds the native test mesh: two triangles per cell, the exact displacements on the clamped edge, and the end shear summing to the load', () => {
    const mesh: Mesh = [16, 4];
    const model = input(mesh);
    expect(model.nodes.size).toBe(17 * 5);
    expect(model.plates!.size).toBe(2 * 16 * 4);
    const clamped = [...model.supports.values()].filter((s) => s.rx);
    expect(clamped).toHaveLength(5);
    expect(clamped.every((s) => s.dx !== undefined && s.dy !== undefined && s.rz && s.rrx && s.rry && !s.rrz)).toBe(true);
    const total = model.loads.reduce((sum, l) => sum + (l as { data: { fy: number } }).data.fy, 0);
    expect(total).toBeCloseTo(benchmark.beam.load, 10);
    expect(grid(mesh).tip).toBe(2 * 17 + 16);
  });

  it('ships the four meshes of the evidence, each below the exact tip and converging', () => {
    const frames = precomputed.frames as Result[];
    expect(frames.map((f) => [f.nx, f.ny])).toEqual(benchmark.meshes);
    const tips = frames.map(tipOf);
    const observed = validation.observations.meshes.map((m) => m.tip);
    tips.forEach((t, i) => expect(t).toBeCloseTo(observed[i], 12));
    tips.forEach((t, i) => { expect(t).toBeLessThan(exactTip); if (i) expect(t).toBeGreaterThan(tips[i - 1]); });
  });

  it('opens in PRO as loaded shell triangles clamped at one end', () => {
    const m = editorModel([8, 2], 'Cantilever', 'Load');
    expect(m.m).toBe('pro');
    expect(m.pl).toHaveLength(32);
    expect(m.s).toHaveLength(3);
    expect(m.l).toHaveLength(3);
    expect(m.l.reduce((s, l) => s + l.data.fy, 0)).toBeCloseTo(benchmark.beam.load, 10);
  });

  it('hands the editor counters past its plates, so a plate drawn there does not overwrite plate 1', () => {
    const m = editorModel([8, 2], 'Cantilever', 'Load');
    expect(m.ni[8]).toBe(m.pl.length + 1);
    expect(m.ni[0]).toBe(m.n.length + 1);
  });

  it('opens in the editor fully clamped, a difference from the exact edge below the error of each mesh offered', async () => {
    const engine = await import('../../../../lib/engine/wasm-solver');
    await engine.initSolver();
    for (const mesh of benchmark.meshes as Mesh[]) {
      const tipOn = (model: ReturnType<typeof input>) => (engine.solve3D(model) as unknown as { displacements: { nodeId: number; uy: number }[] }).displacements.find((d) => d.nodeId === grid(mesh).tip + 1)!.uy;
      const clamped = input(mesh);
      for (const s of clamped.supports.values()) { delete s.dx; delete s.dy; }
      const exactEdge = tipOn(input(mesh));
      expect(Math.abs(tipOn(clamped) - exactEdge), `${mesh}`).toBeLessThan(0.1 * Math.abs(exactEdge - exactTip));
    }
  });
});
