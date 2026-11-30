import { expect, it } from 'vitest';
import { generateKinematicReport } from '../kinematic-report';
import type { SolverInput } from '../types';

function beam(supports: Array<[number, number, string]>): SolverInput {
  return {
    nodes: new Map([[1, { id: 1, x: 0, y: 0 }], [2, { id: 2, x: 4, y: 0 }]]),
    materials: new Map([[1, { id: 1, e: 200_000, nu: 0.3 }]]),
    sections: new Map([[1, { id: 1, a: 0.01, iz: 1e-4 }]]),
    elements: new Map([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, hingeStart: false, hingeEnd: false }]]),
    supports: new Map(supports.map(([id, nodeId, type]) => [id, { id, nodeId, type }])),
    loads: [],
  } as unknown as SolverInput;
}

const sourcedAt = (input: SolverInput) => {
  const row = generateKinematicReport(input)!.elementAnalysis.find(e => e.elemId === 1)!;
  return Object.fromEntries(row.dofBreakdown.lines.map(l => [l.dof, l.sources.map(s => s.fromNodeId).sort()]));
};

it.skip.each([
  ['rollerX then rollerZ', [[1, 1, 'rollerX'], [2, 1, 'rollerZ'], [3, 2, 'rollerX']]],
  ['rollerZ then rollerX', [[1, 1, 'rollerZ'], [2, 1, 'rollerX'], [3, 2, 'rollerX']]],
] as const)('known wrong result: #1927 — two rollers at one node restrain both translations in the bar-by-bar analysis (%s)', (_, supports) => {
  const input = beam(supports as unknown as Array<[number, number, string]>);
  const pinned = beam([[1, 1, 'pinned'], [3, 2, 'rollerX']]);
  const row = generateKinematicReport(input)!.elementAnalysis.find(e => e.elemId === 1)!;
  expect(sourcedAt(input)).toEqual(sourcedAt(pinned));
  expect(row.status).toBe(generateKinematicReport(pinned)!.elementAnalysis.find(e => e.elemId === 1)!.status);
  expect(row.dofBreakdown.totalConstraints).toBe(generateKinematicReport(pinned)!.elementAnalysis.find(e => e.elemId === 1)!.dofBreakdown.totalConstraints);
});

it('a single pinned support keeps its own restraints', () => {
  expect(sourcedAt(beam([[1, 1, 'pinned'], [3, 2, 'rollerX']]))).toMatchObject({ ux: [1], uz: [1, 2] });
});
