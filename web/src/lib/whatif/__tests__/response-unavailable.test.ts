import { describe, it, expect, vi } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';

vi.mock('../../engine/diagrams-3d', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../engine/diagrams-3d')>();
  const { unavailableDiagramExtrema } = await import('../../engine/member-diagram');
  return {
    ...real,
    transverseResultantMax3D: () => { throw unavailableDiagramExtrema(); },
    computeGlobalMax3D: () => { throw unavailableDiagramExtrema(); },
  };
});

describe('"What if?" on a member whose diagram has no determinable extremum', () => {
  it('reads the forces as unavailable, as the diagrams do, and keeps the displacement and reaction', async () => {
    const { response3D } = await import('../response');
    const result = {
      displacements: [{ nodeId: 1, ux: 0.003, uy: 0.004, uz: 0, rx: 0, ry: 0, rz: 0 }],
      reactions: [{ nodeId: 2, fx: 3, fy: 4, fz: 0, mx: 0, my: 0, mz: 0 }],
      elementForces: [{ elementId: 7, length: 4 }],
    } as unknown as AnalysisResults3D;
    const r = response3D(result, { members: [7], nodes: [1], supports: [2] });
    expect([r.moment, r.shear, r.axial].every(Number.isNaN)).toBe(true);
    expect(r.delta).toBeCloseTo(0.005, 12);
    expect(r.reaction).toBeCloseTo(5, 12);
  });
});
