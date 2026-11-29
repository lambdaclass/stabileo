import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { beamDemands, columnDemands } from '../demands';

const forces = (id: number, L: number) => ({
  elementId: id, length: L, nStart: -50, nEnd: -50, vyStart: 40, vyEnd: -40, vzStart: 10, vzEnd: -10, mxStart: 0, mxEnd: 0,
  myStart: -5, myEnd: 7, mzStart: -60, mzEnd: 80,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
});

const beam = (rollAngle: number, rotation: number) => {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 5, y: 0, z: 3 }]]);
  return beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, rollAngle }]]), sections: new Map([[1, { id: 1, b: 0.2, h: 0.5, rotation }]]),
    supportNodes: new Set([1, 2]), shells: { nodes }, groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [forces(1, 5)] } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

const column = (rollAngle: number, rotation: number) => {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }]]);
  return columnDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, rollAngle }]]), sections: new Map([[1, { id: 1, b: 0.3, h: 0.5, rotation }]]),
    supportNodes: new Set([1]), shells: { nodes }, groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [forces(1, 3)] } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

const beamReading = (d: ReturnType<typeof beam>) => ({ b: d.b, h: d.h, start: d.start, span: d.span, end: d.end, vu: d.vu, combos: d.combos });

it.skip('known wrong result: #2670 reads a beam turned by its section rotation as the same beam turned by its roll', () => {
  expect(beamReading(beam(0, 90))).toEqual(beamReading(beam(90, 0)));
  expect(beamReading(beam(30, 60))).toEqual(beamReading(beam(90, 0)));
});

it.skip('known wrong result: #2670 cuts a column turned by its section rotation in the axes the solve gives it', () => {
  expect(column(0, 90).cases[0]!.base).toEqual(column(90, 0).cases[0]!.base);
  expect(column(0, 90).plan).toEqual(column(90, 0).plan);
});

it('still reads an upright beam about its strong axis', () => {
  const d = beam(0, 0);
  expect({ b: d.b, h: d.h }).toEqual({ b: 0.2, h: 0.5 });
  expect(beamReading(beam(0, 0))).not.toEqual(beamReading(beam(90, 0)));
});
