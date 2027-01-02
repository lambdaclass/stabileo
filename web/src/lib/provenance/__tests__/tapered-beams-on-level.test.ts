import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const told = (element: object, placement: object | undefined = { reference: 'slabTop' }, rise = 0) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 3 }], [2, { x: 8, y: 0, z: 3 + rise }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, variableSection: { sectionJ: 2 }, ...element }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
  materials: [[1, { id: 1, name: 'H-25', e: 23500, nu: 0.2, rho: 25, fc: 25 }]],
  sections: [[1, { id: 1, name: '30×50', b: 0.3, h: 0.5, a: 0.15, iy: 1e-3, iz: 1e-3 }], [2, { id: 2, name: '30×90', b: 0.3, h: 0.9, a: 0.27, iy: 1e-3, iz: 1e-3 }], [3, { id: 3, name: '30×50 b', b: 0.3, h: 0.5, a: 0.15, iy: 1e-3, iz: 1e-3 }]],
  loads: [], designData: { placement },
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === 'tapered-beams-on-level');
const at = (z: number) => ({ x: 0, y: 0, z });

describe('who is told that a tapered beam stands by its own section at each end', () => {
  it.each([
    ['its nodes on the top of the slab', { reference: 'slabTop' }],
    ['its nodes on the middle of the slab', { reference: 'slabAxis' }],
    ['the edges flush', { edges: true }],
  ])('a project with %s', (_what, placement) => expect(told({}, placement)).toBe(true));
  it('a beam the project had already moved', () => expect(told({ offset: { frame: 'global', i: at(-0.25), j: at(-0.25) } })).toBe(true));
  it.each([
    ['members on their axes', { reference: 'axes' }],
    ['only the columns placed', { columns: { '0,0': 'px' } }],
    ['no placement', undefined],
  ])('not a project with %s', (_what, placement) => expect(told({}, placement ?? {})).toBe(false));
  it.each([
    ['of one section', { variableSection: undefined }],
    ['whose two sections are of one size', { variableSection: { sectionJ: 3 } }],
    ['placed by itself', { place: { level: 'flush' } }],
    ['resting on another', { seat: { toward: [0, 0, 1] } }],
    ['with an offset in its own axes', { offset: { frame: 'local', i: at(-0.1) } }],
    ['that carries axial force alone', { type: 'truss' }],
  ])('not a beam %s', (_what, element) => expect(told(element)).toBe(false));
  it('not an inclined member', () => expect(told({}, { reference: 'slabTop' }, 1)).toBe(false));
});
