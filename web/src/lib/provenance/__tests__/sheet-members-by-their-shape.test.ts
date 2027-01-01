import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };

function told(shape: string | undefined, o: { beam?: boolean; material?: object; area?: number } = {}): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, o.beam ? { x: 5, y: 0, z: 0 } : { x: 0, y: 0, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...(o.material ?? C25) }]],
    sections: [[1, { id: 1, name: 's', a: o.area ?? 0.16, iy: 2e-3, iz: 2e-3, b: 0.4, h: 0.4, ...(shape && { shape }) }]],
    loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === 'sheet-members-by-their-shape');
}

describe('who is told that the sheets read the shape of a section', () => {
  it.each(['CHS', 'RHS', 'L', 'T', 'I', 'invL'])('a project with a %s column of concrete', (shape) => expect(told(shape)).toBe(true));
  it.each(['invL', 'RHS', 'CHS', 'I'])('a project with a %s beam of concrete', (shape) => expect(told(shape, { beam: true })).toBe(true));
  it.each(['rect', undefined])('not one of rectangles (%s)', (shape) => expect(told(shape)).toBe(false));
  it.each(['generic', undefined])('but one whose area says it does not fill its box (%s)', (shape) => expect(told(shape, { area: 0.11 })).toBe(true));
  it('nor one whose T is a beam', () => expect(told('T', { beam: true })).toBe(false));
  it('nor a steel tube', () => expect(told('CHS', { material: S235 })).toBe(false));
});
