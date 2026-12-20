import { describe, expect, it } from 'vitest';
import { initSolver, solve3D } from '../../../engine/wasm-solver';
import { buildSolverInput3D, type ModelData } from '../../../engine/solver-service';
import { BENCHMARKS } from '../benchmarks';

const names = { dead: 'D', contents: 'F', columnSection: 'C' };

describe.each(Object.keys(BENCHMARKS))('%s', (id) => {
  it('gives its published displacement', async () => {
    await initSolver();
    const b = BENCHMARKS[id]!, f = b.build(false, names);
    const map = <T extends { id: number }>(xs: readonly T[]) => new Map(xs.map((x) => [x.id, x]));
    b.answers.forEach((answer, k) => {
      const model = {
        nodes: map(f.nodes), elements: map(f.elements), supports: map(f.supports), loads: f.loads.filter((l) => (l.data as { caseId: number }).caseId === k + 1),
        loadCases: f.loadCases, materials: map(f.materials), sections: map(f.sections), quads: map(f.quads), plates: map(f.plates), connectors: new Map(),
      } as unknown as ModelData;
      const result = solve3D(buildSolverInput3D(model, false)!) as unknown as { displacements: Array<{ nodeId: number; ux: number; uy: number; uz: number }> };
      const at = f.nodes.reduce((p, n) => (Math.hypot(n.x - answer.at[0], n.y - answer.at[1], n.z - answer.at[2]) < Math.hypot(p.x - answer.at[0], p.y - answer.at[1], p.z - answer.at[2]) ? n : p));
      const d = result.displacements.find((x) => x.nodeId === at.id)!;
      const got = d.ux * answer.along[0] + d.uy * answer.along[1] + d.uz * answer.along[2];
      expect(got / answer.value).toBeGreaterThan(0.97);
      expect(got / answer.value).toBeLessThan(1.03);
    });
  }, 300_000);
});
