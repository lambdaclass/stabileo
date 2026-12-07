import { describe, expect, it } from 'vitest';
import { bandOf, deformationScale, fieldRange, fieldValues } from '../fields';
import type { SoilMesh, SoilStageResult } from '../engine-types';

const mesh: SoilMesh = { order: 2, size: 1, nodes: [[0, 0], [10, 0], [0, 10], [10, 10]], triangles: [[0, 1, 2], [1, 3, 2]], regions: [0, 0], plates: [], anchors: [], fixed: [] };
const flat = (v: number) => Array(6).fill(v) as number[];
const stage = {
  id: 's', kind: 'plastic', ran: true, completed: true, reached: 1, message: null, steps: 1, iterations: 1, unbalance: 0, safety: null, active: [true, false],
  displacements: [[0, 0], [0.003, -0.004], [0, -0.01], [1, 1]],
  fields: { sxx: flat(-10), syy: [-30, -30, -20, -99, -99, -99], szz: flat(-10), sxy: flat(2), pore: flat(5), excess: flat(0), mobilized: flat(0.4), plasticStrain: flat(0.002) },
  plasticPoints: [], plates: [], anchors: [], reactions: [], watch: [],
} as unknown as SoilStageResult;

describe('the fields of a ground analysis', () => {
  it('are read corner by corner, with stresses positive in compression', () => {
    expect([...fieldValues(mesh, stage, 'vertical')!.slice(0, 3)]).toEqual([30, 30, 20]);
    expect(fieldValues(mesh, stage, 'mean')![0]).toBeCloseTo(50 / 3, 12);
    expect([...fieldValues(mesh, stage, 'u')!.slice(0, 3)]).toEqual([0, 5, 10]);
    expect(fieldValues(mesh, stage, 'plastic')![0]).toBeCloseTo(0.2, 12);
    expect(fieldValues(mesh, stage, 'none')).toBeNull();
  });

  it('range over the triangles that are there, and never over nothing', () => {
    expect(fieldRange(fieldValues(mesh, stage, 'vertical')!, stage.active)).toEqual({ min: 20, max: 30 });
    expect(fieldRange(fieldValues(mesh, stage, 'pore')!, stage.active)).toEqual({ min: 4.5, max: 5.5 });
    expect(fieldRange(new Float64Array(6), [false, false])).toEqual({ min: 0, max: 1 });
  });

  it('are drawn in bands cut where the value crosses each level', () => {
    const band = bandOf([[0, 0, 0], [10, 0, 10], [0, 10, 0]], 2, 5);
    expect(band).toEqual([[2, 0], [5, 0], [5, 5], [2, 8]]);
    expect(bandOf([[0, 0, 0], [10, 0, 10], [0, 10, 0]], 20, 30)).toEqual([]);
  });

  it('are deformed at a round scale that shows the largest movement', () => {
    const moved = { ...stage, displacements: [[0, 0], [0.003, -0.004], [0, -0.01], [0, 0]] } as unknown as SoilStageResult;
    expect(deformationScale(mesh, moved)).toBe(50);
    expect(deformationScale(mesh, { ...stage, displacements: mesh.nodes.map(() => [0, 0]) } as unknown as SoilStageResult)).toBe(1);
  });
});
