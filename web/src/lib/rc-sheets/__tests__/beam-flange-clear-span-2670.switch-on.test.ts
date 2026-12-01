import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { beamDemands } from '../demands';
import type { FlangeSide } from '../../codes/cirsoc201/effective-flange';

const TEE: FlangeSide[] = [{ hf: 0.12, clear: 4 }, { hf: 0.12, clear: 4 }];
const ELL: FlangeSide[] = [{ hf: 0.12, clear: 4 }];

const beam = (sides: FlangeSide[], faces: boolean, half?: number) => {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 6, y: 0, z: 3 }]]);
  const elementForces = [{
    elementId: 1, length: 6, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: 60, myEnd: 60, mzStart: 0, mzEnd: 0,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  }];
  return beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }]]),
    supportNodes: new Set([1, 2]), shells: { nodes }, faces,
    flangeSides: () => sides,
    ...(half === undefined ? {} : { faceOffset: () => half }),
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

const issue2670 = process.env.RUN_KNOWN_WRONG === '2670' ? it : it.skip;

issue2670('known wrong result: #2670 sizes a T flange from the clear span between the support faces when the faces are not taken', () => {
  expect(beam(TEE, false, 0.2).flange).toMatchObject({ bf: 1.65, kind: 'T' });
});

it('sizes a T flange from the clear span between the support faces when the faces are taken', () => {
  expect(beam(TEE, true, 0.2).flange).toMatchObject({ bf: 1.65, kind: 'T' });
});

issue2670('known wrong result: #2670 sizes an L flange from the clear span between the support faces when the faces are not taken', () => {
  expect(beam(ELL, false, 0.2).flange?.bf).toBeCloseTo(0.25 + 5.6 / 12, 6);
});

it('sizes an L flange from the clear span between the support faces when the faces are taken', () => {
  expect(beam(ELL, true, 0.2).flange?.bf).toBeCloseTo(0.25 + 5.6 / 12, 6);
});

issue2670('known wrong result: #2670 caps each face at a third of the span, as the faces themselves are', () => {
  expect(beam(TEE, false, 3).flange?.bf).toBeCloseTo(0.25 + 2 * (6 - 2 * (6 / 3)) / 8, 6);
});

it('keeps the axis span for a beam whose supports have no width', () => {
  expect(beam(TEE, false, 0).flange).toMatchObject({ bf: 1.75 });
  expect(beam(TEE, false).flange).toMatchObject({ bf: 1.75 });
});
