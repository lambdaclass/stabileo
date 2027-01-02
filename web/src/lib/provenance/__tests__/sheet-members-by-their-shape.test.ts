import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const C25 = { name: 'C25', e: 28000, rho: 25, fc: 25, fy: 25 }, S235 = { name: 'S235', e: 200000, rho: 78.5, fy: 235 };

function told(shape: string | undefined, o: { beam?: boolean; material?: object; area?: number; member?: object; section?: object; model?: object } = {}): boolean {
  const snapshot = {
    analysisMode: 'pro',
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, o.beam ? { x: 5, y: 0, z: 0 } : { x: 0, y: 0, z: 3 }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...o.member }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, nu: 0.2, ...(o.material ?? C25) }]],
    sections: [[1, { id: 1, name: 's', a: o.area ?? 0.16, iy: 2e-3, iz: 2e-3, b: 0.4, h: 0.4, ...(shape && { shape }), ...o.section }]],
    loads: [], ...o.model,
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, 'pro').changes.some((change) => change.id === 'sheet-members-by-their-shape');
}

describe('who is told that the sheets read the shape of a section', () => {
  it.each(['CHS', 'RHS', 'L', 'T', 'I', 'invL'])('a project with a %s column of concrete', (shape) => expect(told(shape)).toBe(true));
  it.each(['invL', 'RHS', 'CHS', 'I'])('a project with a %s beam of concrete', (shape) => expect(told(shape, { beam: true })).toBe(true));
  it.each(['rect', undefined])('not one of rectangles (%s)', (shape) => expect(told(shape)).toBe(false));
  it.each(['generic', undefined])('but one whose area says it does not fill its box (%s)', (shape) => expect(told(shape, { area: 0.11 })).toBe(true));
  const TEE = { b: 0.8, h: 0.6, tw: 0.25, tf: 0.12 }, tee = (member: object = {}, section: object = {}) => told('T', { beam: true, area: 0.216, member, section: { ...TEE, ...section } });
  it('nor one whose T is a beam with its flange on top', () => {
    for (const rollAngle of [undefined, 0, 30, -30, 360]) expect(tee({ rollAngle }), `${rollAngle}`).toBe(false);
    expect(tee({ localYx: 0, localYy: 1, localYz: 0 })).toBe(false);
  });
  it('but one whose T hangs upside down or lies on its side, however it was turned', () => {
    for (const rollAngle of [90, 120, 180, -90, 270]) expect(tee({ rollAngle }), `${rollAngle}`).toBe(true);
    expect(tee({}, { rotation: 180 })).toBe(true);
    expect(tee({ rollAngle: 180 }, { rotation: 180 })).toBe(false);
    expect(tee({ localYx: 0, localYy: -1, localYz: 0 })).toBe(true);
  });
  it('and one whose T has a web wider than its flange', () => expect(tee({}, { tw: 0.9 })).toBe(true));
  it('and one with a slab or a footing on a column of no width and depth', () => {
    const section = { b: undefined, h: undefined };
    expect(told('generic', { section })).toBe(false);
    expect(told('generic', { section, model: { quads: [[1, { id: 1, nodes: [2, 3, 4, 5], thickness: 0.2, materialId: 1 }]] } })).toBe(true);
    expect(told('generic', { section, model: { footings: [[1, { id: 1, nodeId: 1 }]] } })).toBe(true);
    expect(told('generic', { section, beam: true, model: { footings: [[1, { id: 1, nodeId: 1 }]] } })).toBe(false);
  });
  it('nor a steel tube', () => expect(told('CHS', { material: S235 })).toBe(false));
});
